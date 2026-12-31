import fs from "node:fs";
import path from "node:path";
import { writeSanitizedRawfileConfig } from "../codegen.js";
import { loadCapacitorConfig, type ResolvedOhosConfig } from "../config.js";
import { detectOhosToolchain } from "../toolchain.js";
import { cmdBuild } from "./build.js";
import { buildToolchainEnv, runProcess } from "./exec-utils.js";

export interface RunCommandOptions {
  target?: string;
  noBuild?: boolean;
  liveReloadUrl?: string;
  logs?: boolean;
  abilityName?: string;
}

export interface RunCommandResult {
  config: ResolvedOhosConfig;
  target: string;
  hapPath: string;
  liveReloadPort?: number;
  launchedAbility: string;
}

export function parseHdcTargets(stdout: string): string[] {
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line !== "[Empty]");
}

export function selectBestHap(artifacts: readonly { filePath: string }[]): string | undefined {
  const signed = artifacts.find((a) => {
    const name = path.basename(a.filePath).toLowerCase();
    return name.includes("signed") && !name.includes("unsigned");
  });
  return (signed ?? artifacts[0])?.filePath;
}

export async function cmdRun(
  projectRoot: string,
  options: RunCommandOptions = {},
): Promise<RunCommandResult> {
  const cfg = await loadCapacitorConfig(projectRoot);
  const toolchain = detectOhosToolchain();
  const hdcBin = toolchain.hdcBin;
  if (!hdcBin) {
    throw new Error("hdc binary not found. Install DevEco Studio / OpenHarmony SDK toolchains.");
  }
  const env = buildToolchainEnv(toolchain);

  // 1. Discover connected hdc target
  const targetsRes = await runProcess(hdcBin, ["list", "targets"], {
    cwd: cfg.rootDir,
    env,
  });
  if (targetsRes.exitCode !== 0) {
    throw new Error(`hdc list targets failed: ${targetsRes.stderr || targetsRes.stdout}`);
  }
  const targets = parseHdcTargets(targetsRes.stdout);
  const target = options.target
    ? targets.find((t) => t === options.target) ?? options.target
    : targets[0];
  if (!target) {
    throw new Error(
      "No connected OpenHarmony device or emulator found via `hdc list targets`. Connect a device or start an emulator in DevEco Studio.",
    );
  }
  if (/[\r\n\0]/.test(target)) {
    throw new Error(`Invalid hdc target identifier: "${target}".`);
  }

  const abilityName = options.abilityName ?? "EntryAbility";
  if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(abilityName)) {
    throw new Error(`Invalid OpenHarmony ability name: "${abilityName}".`);
  }
  if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(cfg.bundleName)) {
    throw new Error(`Invalid OpenHarmony bundleName: "${cfg.bundleName}".`);
  }

  // 2. Optional live-reload reverse port forwarding (`hdc rport`) + transient server.url injection
  let liveReloadPort: number | undefined;
  let restoreRawfileConfig: (() => void) | undefined;

  if (options.liveReloadUrl) {
    const parsedUrl = new URL(options.liveReloadUrl);
    const port = parsedUrl.port
      ? Number(parsedUrl.port)
      : parsedUrl.protocol === "https:"
        ? 443
        : 80;
    liveReloadPort = port;

    const rportRes = await runProcess(
      hdcBin,
      ["-t", target, "rport", `tcp:${port}`, `tcp:${port}`],
      { cwd: cfg.rootDir, env },
    );
    if (rportRes.exitCode !== 0) {
      throw new Error(`hdc rport tcp:${port} failed: ${rportRes.stderr || rportRes.stdout}`);
    }

    const rawCfgPath = path.join(
      cfg.ohosDir,
      "entry",
      "src",
      "main",
      "resources",
      "rawfile",
      "capacitor.config.json",
    );
    const prevContent = fs.existsSync(rawCfgPath) ? fs.readFileSync(rawCfgPath, "utf8") : undefined;
    const liveCfg: ResolvedOhosConfig = {
      ...cfg,
      server: {
        ...cfg.server,
        url: options.liveReloadUrl,
        cleartext: parsedUrl.protocol === "http:",
      },
    };
    writeSanitizedRawfileConfig(liveCfg);
    restoreRawfileConfig = () => {
      if (prevContent !== undefined) {
        fs.writeFileSync(rawCfgPath, prevContent, "utf8");
      } else {
        fs.rmSync(rawCfgPath, { force: true });
      }
    };
  }

  try {
    // 3. Build debug HAP (unless --no-build)
    let hapPath: string | undefined;
    if (!options.noBuild) {
      const buildRes = await cmdBuild(projectRoot, { mode: "debug" });
      hapPath = selectBestHap(buildRes.artifacts);
    } else {
      const buildRes = await cmdBuild(projectRoot, { mode: "debug", dryRun: true });
      hapPath = selectBestHap(buildRes.artifacts);
    }

    if (!hapPath) {
      throw new Error(
        "No built .hap artifact found under ohos/entry/build/default/outputs. Run `ohos-cap build` first.",
      );
    }

    // 4. Install HAP
    const isUnsigned = path.basename(hapPath).toLowerCase().includes("unsigned");
    const isLikelyPhysicalDevice = !target.startsWith("127.0.0.1:") && !target.startsWith("localhost:");
    if (isUnsigned && isLikelyPhysicalDevice) {
      console.warn(
        `Warning: Installing unsigned HAP (${path.basename(hapPath)}) to physical device ${target}. ` +
          `If HarmonyOS rejects with 9568322, run \`ohos-cap sign --auto --target ${target}\` or \`ohos-cap sign --discover --target ${target}\`.`,
      );
    }
    const installRes = await runProcess(hdcBin, ["-t", target, "install", "-r", hapPath], {
      cwd: cfg.ohosDir,
      env,
      inheritStdio: true,
    });
    if (installRes.exitCode !== 0) {
      throw new Error(
        `hdc install failed with exit code ${installRes.exitCode}.` +
          (isUnsigned && isLikelyPhysicalDevice
            ? ` Physical HarmonyOS devices require a signed HAP: run \`ohos-cap sign --discover --target ${target}\` or \`ohos-cap sign --import-from <signed-build-profile.json5>\`.`
            : ""),
      );
    }

    // 5. Launch EntryAbility
    const launchRes = await runProcess(
      hdcBin,
      ["-t", target, "shell", "aa", "start", "-a", abilityName, "-b", cfg.bundleName],
      { cwd: cfg.ohosDir, env, inheritStdio: true },
    );
    if (launchRes.exitCode !== 0) {
      throw new Error(`hdc shell aa start failed with exit code ${launchRes.exitCode}.`);
    }

    // 6. Optional hilog streaming
    if (options.logs) {
      await runProcess(hdcBin, ["-t", target, "hilog", "-T", "OhosCapacitor"], {
        cwd: cfg.ohosDir,
        env,
        inheritStdio: true,
      });
    }

    return {
      config: cfg,
      target,
      hapPath,
      liveReloadPort,
      launchedAbility: abilityName,
    };
  } finally {
    restoreRawfileConfig?.();
    if (liveReloadPort !== undefined) {
      try {
        await runProcess(
          hdcBin,
          ["-t", target, "fport", "rm", `tcp:${liveReloadPort}`, `tcp:${liveReloadPort}`],
          { cwd: cfg.rootDir, env },
        );
      } catch {
        // best-effort rport cleanup
      }
    }
  }
}
