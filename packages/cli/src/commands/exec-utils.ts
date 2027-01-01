import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import type { OhosToolchainReport } from "../toolchain.js";

export interface ExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

/**
 * Builds an environment with DevEco Studio's bundled JDK, Node, ohpm, hvigor, and hdc
 * prepended to PATH so builds work even if global PATH is unconfigured.
 */
export function buildToolchainEnv(toolchain: OhosToolchainReport): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  const devEco = toolchain.selectedDevEco;
  if (!devEco) {
    return env;
  }
  const extraPaths: string[] = [];
  const candidates = [
    path.join(devEco.root, "jbr", "bin"),
    path.join(devEco.root, "tools", "node"),
    path.join(devEco.root, "tool", "node", "bin"),
    path.join(devEco.root, "tools", "hvigor", "bin"),
    path.join(devEco.root, "tools", "ohpm", "bin"),
    path.join(devEco.root, "bin"),
    path.join(devEco.root, "sdk", "default", "openharmony", "toolchains"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      extraPaths.push(c);
    }
  }
  const pathKey = process.platform === "win32" ? "Path" : "PATH";
  const existingPath = env[pathKey] ?? env["PATH"] ?? "";
  if (extraPaths.length > 0) {
    env[pathKey] = `${extraPaths.join(path.delimiter)}${existingPath ? path.delimiter + existingPath : ""}`;
    env["PATH"] = env[pathKey];
  }
  const sdkHome = path.join(devEco.root, "sdk");
  if (fs.existsSync(sdkHome) && !env["DEVECO_SDK_HOME"]) {
    env["DEVECO_SDK_HOME"] = sdkHome;
  }
  const jbrHome = path.join(devEco.root, "jbr");
  if (fs.existsSync(jbrHome) && !env["JAVA_HOME"]) {
    env["JAVA_HOME"] = jbrHome;
  }
  return env;
}

export function quoteWinCmdArg(arg: string): string {
  if (/[\r\n\0"]/.test(arg)) {
    throw new Error("Windows batch command argument cannot contain double-quote or control characters.");
  }
  if (arg.length === 0) {
    return '""';
  }
  if (!/[\s&|<>^()%!]/.test(arg)) {
    return arg;
  }
  // Double backslashes immediately preceding `%` (which breaks out of quotes via `"^%"`)
  // and trailing backslashes before the closing `"`, so Windows CRT + cmd.exe /d /v:off /s /c
  // pass the exact literal string with zero `%VAR%` expansion or quote escape corruption.
  const escaped = arg
    .replace(/(\\+)%/g, "$1$1%")
    .replace(/(\\+)$/, "$1$1")
    .replace(/%/g, '"^%"');
  return `"${escaped}"`;
}

/**
 * Executes a binary safely without shell injection.
 * On Windows, `.bat`/`.cmd` batch scripts require `cmd.exe /d /v:off /s /c`,
 * with explicit CRT + cmd argument quoting and delayed expansion disabled.
 */
export function runProcess(
  bin: string,
  args: readonly string[],
  options: {
    cwd: string;
    env?: NodeJS.ProcessEnv;
    inheritStdio?: boolean;
  },
): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const isWinBatch = process.platform === "win32" && /\.(?:bat|cmd)$/i.test(bin);
    let command = bin;
    let spawnArgs: string[] = [...args];

    if (isWinBatch) {
      command = process.env["COMSPEC"] ?? "cmd.exe";
      const cmdLine = [quoteWinCmdArg(bin), ...args.map(quoteWinCmdArg)].join(" ");
      spawnArgs = ["/d", "/v:off", "/s", "/c", `"${cmdLine}"`];
    }

    const child = spawn(command, spawnArgs, {
      cwd: options.cwd,
      env: options.env ?? process.env,
      stdio: options.inheritStdio ? "inherit" : ["ignore", "pipe", "pipe"],
      windowsVerbatimArguments: isWinBatch,
    });

    let stdout = "";
    let stderr = "";
    if (!options.inheritStdio) {
      child.stdout?.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
      });
      child.stderr?.on("data", (chunk: Buffer) => {
        stderr += chunk.toString("utf8");
      });
    }

    child.on("error", reject);
    child.on("close", (code) => {
      resolve({ exitCode: code ?? 1, stdout, stderr });
    });
  });
}

export async function runPackageHookIfPresent(
  projectRoot: string,
  hookName: string,
): Promise<boolean> {
  if (process.env["OHOS_CAP_HOOK_ACTIVE"] === "1") {
    return false;
  }
  const pkgPath = path.join(projectRoot, "package.json");
  if (!fs.existsSync(pkgPath)) {
    return false;
  }
  let scriptBody = "";
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as Record<string, unknown>;
    const scripts = pkg["scripts"];
    if (!scripts || typeof scripts !== "object" || !(hookName in (scripts as Record<string, unknown>))) {
      return false;
    }
    const raw = (scripts as Record<string, unknown>)[hookName];
    if (typeof raw !== "string" || !raw.trim()) {
      return false;
    }
    scriptBody = raw;
  } catch {
    return false;
  }
  // Skip self-referential hooks wired by `ohos-cap migrate` for upstream `npx cap sync/copy/update`
  if (/\bohos-cap\b/.test(scriptBody)) {
    return false;
  }
  const npmBin = process.platform === "win32" ? "npm.cmd" : "npm";
  const res = await runProcess(npmBin, ["run", hookName], {
    cwd: projectRoot,
    env: { ...process.env, OHOS_CAP_HOOK_ACTIVE: "1" },
    inheritStdio: true,
  });
  if (res.exitCode !== 0) {
    throw new Error(`Hook "${hookName}" failed with exit code ${res.exitCode}.`);
  }
  return true;
}
