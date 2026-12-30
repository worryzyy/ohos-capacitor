import fs from "node:fs";
import path from "node:path";
import { loadCapacitorConfig, type ResolvedOhosConfig } from "../config.js";
import { readJson5File } from "../json5-utils.js";
import { detectOhosToolchain } from "../toolchain.js";
import { buildToolchainEnv, runProcess } from "./exec-utils.js";

export interface BuildCommandOptions {
  mode?: "debug" | "release";
  product?: string;
  app?: boolean;
  daemon?: boolean;
  dryRun?: boolean;
}

export interface BuiltArtifact {
  filePath: string;
  sizeBytes: number;
}

export interface BuildCommandResult {
  config: ResolvedOhosConfig;
  task: "assembleHap" | "assembleApp";
  mode: "debug" | "release";
  product: string;
  command: string;
  args: string[];
  artifacts: BuiltArtifact[];
  warnings: string[];
}

function findArtifacts(searchDir: string, ext: ".hap" | ".app"): BuiltArtifact[] {
  const results: BuiltArtifact[] = [];
  if (!fs.existsSync(searchDir)) {
    return results;
  }
  const walk = (dir: string): void => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        walk(full);
      } else if (e.isFile() && e.name.toLowerCase().endsWith(ext)) {
        results.push({ filePath: full, sizeBytes: fs.statSync(full).size });
      }
    }
  };
  walk(searchDir);
  return results.sort((a, b) => a.filePath.localeCompare(b.filePath));
}

export async function cmdBuild(
  projectRoot: string,
  options: BuildCommandOptions = {},
): Promise<BuildCommandResult> {
  const cfg = await loadCapacitorConfig(projectRoot);
  if (!fs.existsSync(cfg.ohosDir)) {
    throw new Error(
      `OpenHarmony project not found at "${cfg.ohosDir}". Run \`ohos-cap add\` first.`,
    );
  }

  const mode = options.mode === "release" ? "release" : "debug";
  const product = options.product?.trim() || "default";
  if (!/^[A-Za-z0-9._-]+$/.test(product) || product === "." || product === ".." || product.includes("..")) {
    throw new Error(`Invalid build product name "${product}".`);
  }
  const task: "assembleHap" | "assembleApp" = options.app ? "assembleApp" : "assembleHap";
  const warnings: string[] = [];

  // Check signing config for release builds
  const buildProfilePath = path.join(cfg.ohosDir, "build-profile.json5");
  if (mode === "release" && fs.existsSync(buildProfilePath)) {
    try {
      const profile = readJson5File<Record<string, unknown>>(buildProfilePath);
      const appObj = profile["app"] as Record<string, unknown> | undefined;
      const signingConfigs = appObj?.["signingConfigs"];
      if (!Array.isArray(signingConfigs) || signingConfigs.length === 0) {
        warnings.push(
          "No signingConfigs configured in ohos/build-profile.json5; hvigorw will produce an unsigned release artifact.",
        );
      }
    } catch {
      // ignore parse warning
    }
  }

  const toolchain = detectOhosToolchain();
  const hvigorBin = toolchain.hvigorBin ?? (options.dryRun ? "hvigorw" : null);
  if (!hvigorBin) {
    throw new Error(
      "hvigorw binary not found. Install DevEco Studio or set DEVECO_STUDIO_HOME.",
    );
  }

  const args: string[] = [
    task,
    "--mode",
    task === "assembleApp" ? "project" : "module",
    "-p",
    `product=${product}`,
    "-p",
    `buildMode=${mode}`,
  ];
  if (!options.daemon) {
    args.push("--no-daemon");
  }

  if (!options.dryRun) {
    const env = buildToolchainEnv(toolchain);
    const res = await runProcess(hvigorBin, args, {
      cwd: cfg.ohosDir,
      env,
      inheritStdio: true,
    });
    if (res.exitCode !== 0) {
      throw new Error(`hvigorw ${task} failed with exit code ${res.exitCode}.`);
    }
  }

  const artifactExt = task === "assembleApp" ? ".app" : ".hap";
  const searchBase =
    task === "assembleApp"
      ? path.resolve(cfg.ohosDir, "build", "outputs")
      : path.resolve(cfg.ohosDir, "entry", "build", product, "outputs");
  const relSearch = path.relative(path.resolve(cfg.ohosDir), searchBase);
  if (relSearch.startsWith("..") || path.isAbsolute(relSearch)) {
    throw new Error(`Security error: artifact search directory escapes "${cfg.ohosDir}".`);
  }
  const artifacts = findArtifacts(searchBase, artifactExt);

  return {
    config: cfg,
    task,
    mode,
    product,
    command: hvigorBin,
    args,
    artifacts,
    warnings,
  };
}
