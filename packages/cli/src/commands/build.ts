import fs from "node:fs";
import path from "node:path";
import { loadCapacitorConfig, type ResolvedOhosConfig } from "../config.js";
import { readJson5File, writeJson5File } from "../json5-utils.js";
import { detectOhosToolchain } from "../toolchain.js";
import { buildToolchainEnv, runProcess } from "./exec-utils.js";
import {
  cmdSign,
  isPasswordPlaceholder,
  resolveSigningMaterialPasswords,
  type SigningConfigEntry,
} from "./sign.js";

export interface BuildCommandOptions {
  mode?: "debug" | "release";
  product?: string;
  app?: boolean;
  daemon?: boolean;
  dryRun?: boolean;
  /** Explicitly permit unsigned .app output when build-profile.json5 uses placeholder passwords */
  allowUnsigned?: boolean;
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

class BuildSigningError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BuildSigningError";
  }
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

  // Check signing config for release builds and detect placeholder-password configs
  const buildProfilePath = path.join(cfg.ohosDir, "build-profile.json5");
  let deferredSignConfigName: string | undefined;
  let originalBuildProfileText: string | undefined;
  if (fs.existsSync(buildProfilePath)) {
    try {
      const rawText = fs.readFileSync(buildProfilePath, "utf8");
      const profile = readJson5File<Record<string, unknown>>(buildProfilePath);
      const appObj = profile["app"] as Record<string, unknown> | undefined;
      const signingConfigs = Array.isArray(appObj?.["signingConfigs"])
        ? (appObj!["signingConfigs"] as SigningConfigEntry[])
        : [];
      const products = Array.isArray(appObj?.["products"])
        ? (appObj!["products"] as Array<Record<string, unknown>>)
        : [];
      if (mode === "release" && signingConfigs.length === 0) {
        warnings.push(
          "No signingConfigs configured in ohos/build-profile.json5; hvigorw will produce an unsigned release artifact.",
        );
      }
      const activeProd = products.find((p) => p["name"] === product);
      const linkedSignName = typeof activeProd?.["signingConfig"] === "string" ? activeProd["signingConfig"] : undefined;
      const activeSign = linkedSignName
        ? signingConfigs.find((c) => c?.name === linkedSignName)
        : undefined;
      if (
        activeSign?.material &&
        (isPasswordPlaceholder(activeSign.material.keyPassword) ||
          isPasswordPlaceholder(activeSign.material.storePassword))
      ) {
        if (task === "assembleApp") {
          if (!options.allowUnsigned) {
            throw new BuildSigningError(
              `signingConfig "${activeSign.name}" uses placeholder passwords, so hvigorw assembleApp cannot sign the .app directly (DevEco encrypted signing ciphertext is required for signed .app). Configure signing via DevEco Studio, or re-run with --allow-unsigned to explicitly produce an unsigned .app.`,
            );
          }
          warnings.push(
            `signingConfig "${activeSign.name}" uses placeholder passwords and --allow-unsigned was specified; hvigorw will produce an unsigned .app.`,
          );
          deferredSignConfigName = activeSign.name;
          originalBuildProfileText = rawText;
        } else {
          const resolved = resolveSigningMaterialPasswords(cfg.ohosDir, activeSign.material, process.env);
          if (!resolved.keyPassword || !resolved.storePassword) {
            throw new BuildSigningError(
              `signingConfig "${activeSign.name}" uses password placeholders, but credentials could not be resolved from OHOS_SIGN_* env or ohos/.signing/${activeSign.material.keyAlias}.credentials.json.`,
            );
          }
          deferredSignConfigName = activeSign.name;
          originalBuildProfileText = rawText;
        }
      }
    } catch (err) {
      if (err instanceof BuildSigningError) {
        throw err;
      }
      // ignore JSON5 parse warning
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
    if (deferredSignConfigName && originalBuildProfileText !== undefined) {
      // Build unsigned artifact with hvigorw (so plaintext passwords never touch build-profile.json5),
      // then sign HAPs via hap-sign-tool.jar using credentials resolved from ohos/.signing/ or env.
      const tempProfile = readJson5File<Record<string, unknown>>(buildProfilePath);
      const tempApp = (tempProfile["app"] ?? {}) as Record<string, unknown>;
      const tempProds = Array.isArray(tempApp["products"])
        ? (tempApp["products"] as Array<Record<string, unknown>>)
        : [];
      for (const p of tempProds) {
        if (p["name"] === product) {
          delete p["signingConfig"];
        }
      }
      let restored = false;
      const restoreProfile = (): void => {
        if (restored) return;
        restored = true;
        try {
          fs.writeFileSync(buildProfilePath, originalBuildProfileText!, "utf8");
        } catch {
          // best-effort restore
        }
      };
      const onSignal = (): void => {
        restoreProfile();
        process.exit(130);
      };
      process.once("SIGINT", onSignal);
      process.once("SIGTERM", onSignal);
      process.once("exit", restoreProfile);
      writeJson5File(buildProfilePath, tempProfile);
      try {
        const res = await runProcess(hvigorBin, args, {
          cwd: cfg.ohosDir,
          env,
          inheritStdio: true,
        });
        if (res.exitCode !== 0) {
          throw new Error(`hvigorw ${task} failed with exit code ${res.exitCode}.`);
        }
      } finally {
        process.off("SIGINT", onSignal);
        process.off("SIGTERM", onSignal);
        process.off("exit", restoreProfile);
        restoreProfile();
      }
    } else {
      const res = await runProcess(hvigorBin, args, {
        cwd: cfg.ohosDir,
        env,
        inheritStdio: true,
      });
      if (res.exitCode !== 0) {
        throw new Error(`hvigorw ${task} failed with exit code ${res.exitCode}.`);
      }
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
  let artifacts = findArtifacts(searchBase, artifactExt);

  if (!options.dryRun && deferredSignConfigName && task === "assembleHap") {
    const unsignedHaps = artifacts.filter((a) => a.filePath.toLowerCase().endsWith("-unsigned.hap"));
    for (const uh of unsignedHaps) {
      const outSigned = uh.filePath.replace(/-unsigned\.hap$/i, "-signed.hap");
      await cmdSign(projectRoot, {
        hapPath: uh.filePath,
        outHapPath: outSigned,
        name: deferredSignConfigName,
      });
    }
    artifacts = findArtifacts(searchBase, artifactExt);
  }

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
