import fs from "node:fs";
import path from "node:path";
import { discoverOhosPlugins, type AutolinkResult } from "../autolink.js";
import { syncEntryOhPackageJson5, writePluginRegistryFile } from "../codegen.js";
import { loadCapacitorConfig, type ResolvedOhosConfig } from "../config.js";
import {
  mergeEntryModuleManifest,
  verifyCrossModuleDeviceTypes,
  type DeviceTypeCheckResult,
  type ManifestMergeResult,
} from "../manifest.js";
import { detectOhosToolchain } from "../toolchain.js";
import { buildToolchainEnv, runPackageHookIfPresent, runProcess } from "./exec-utils.js";

export interface UpdateCommandOptions {
  skipOhpm?: boolean;
  skipHooks?: boolean;
  deepLinkSchemes?: string[];
  extraSearchRoots?: string[];
}

export interface UpdateCommandResult {
  config: ResolvedOhosConfig;
  autolink: AutolinkResult;
  registryPath: string;
  ohPackagePath: string;
  linkedPackages: string[];
  removedPackages: string[];
  manifest: ManifestMergeResult;
  deviceTypeCheck: DeviceTypeCheckResult;
  ohpmRan: boolean;
}

export async function cmdUpdate(
  projectRoot: string,
  options: UpdateCommandOptions = {},
): Promise<UpdateCommandResult> {
  const cfg = await loadCapacitorConfig(projectRoot);
  if (!fs.existsSync(cfg.ohosDir)) {
    throw new Error(
      `OpenHarmony project not found at "${cfg.ohosDir}". Run \`ohos-cap add\` first.`,
    );
  }

  if (!options.skipHooks) {
    await runPackageHookIfPresent(cfg.rootDir, "capacitor:update:before");
  }

  const autolink = discoverOhosPlugins(cfg, options.extraSearchRoots);

  // Validate all HAR module deviceTypes BEFORE mutating entry files so a failure leaves no partial writes
  const preCheck = verifyCrossModuleDeviceTypes(cfg, autolink.runtimeHarDir, autolink.plugins);
  const harIssues = preCheck.issues.filter((i) => i.moduleName !== "entry");
  if (harIssues.length > 0) {
    const details = harIssues
      .map((i) => {
        const parts: string[] = [];
        if (i.missingDeviceTypes.length > 0) parts.push(`missing [${i.missingDeviceTypes.join(", ")}]`);
        if (i.invalidErrors.length > 0) parts.push(i.invalidErrors.join("; "));
        return `  - ${i.moduleName} (${i.moduleJsonPath}): ${parts.join(" | ")} (declared: [${i.declaredDeviceTypes.join(", ")}])`;
      })
      .join("\n");
    throw new Error(
      `One-Multi deviceTypes mismatch across modules (expected [${preCheck.expectedDeviceTypes.join(", ")}]):\n${details}`,
    );
  }

  const registryPath = writePluginRegistryFile(cfg.ohosDir, autolink.plugins);
  const ohPkgRes = syncEntryOhPackageJson5(cfg.ohosDir, autolink.runtimeHarDir, autolink.plugins);
  const manifest = mergeEntryModuleManifest(cfg, autolink.plugins, {
    deepLinkSchemes: options.deepLinkSchemes,
  });
  const deviceTypeCheck = verifyCrossModuleDeviceTypes(cfg, autolink.runtimeHarDir, autolink.plugins);
  if (!deviceTypeCheck.ok) {
    const details = deviceTypeCheck.issues
      .map(
        (i) =>
          `  - ${i.moduleName} (${i.moduleJsonPath}): missing [${i.missingDeviceTypes.join(", ")}] ${i.invalidErrors.join("; ")}`,
      )
      .join("\n");
    throw new Error(
      `One-Multi deviceTypes mismatch across modules (expected [${deviceTypeCheck.expectedDeviceTypes.join(", ")}]):\n${details}`,
    );
  }

  let ohpmRan = false;
  if (!options.skipOhpm) {
    const toolchain = detectOhosToolchain();
    if (!toolchain.ohpmBin) {
      throw new Error(
        "ohpm binary not found. Install DevEco Studio or run `ohos-cap update --no-ohpm`.",
      );
    }
    const env = buildToolchainEnv(toolchain);
    const installRes = await runProcess(toolchain.ohpmBin, ["install", "--all"], {
      cwd: cfg.ohosDir,
      env,
      inheritStdio: true,
    });
    if (installRes.exitCode !== 0) {
      throw new Error(`ohpm install --all failed with exit code ${installRes.exitCode}.`);
    }
    ohpmRan = true;
  }

  if (!options.skipHooks) {
    await runPackageHookIfPresent(cfg.rootDir, "capacitor:update:after");
  }

  return {
    config: cfg,
    autolink,
    registryPath,
    ohPackagePath: ohPkgRes.filePath,
    linkedPackages: ohPkgRes.linkedPackages,
    removedPackages: ohPkgRes.removedPackages,
    manifest,
    deviceTypeCheck,
    ohpmRan,
  };
}
