import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { buildTemplateReplacements, renderUniversalTemplate } from "@ohos-capacitor/templates";
import { discoverOhosPlugins } from "../autolink.js";
import { toPosixRelativeFileDep } from "../codegen.js";
import { loadCapacitorConfig, type ResolvedOhosConfig } from "../config.js";
import { cmdSync, type SyncCommandResult } from "./sync.js";

export interface AddCommandOptions {
  force?: boolean;
  skipSync?: boolean;
  skipOhpm?: boolean;
  extraSearchRoots?: string[];
}

export interface AddCommandResult {
  config: ResolvedOhosConfig;
  ohosDir: string;
  filesWritten: string[];
  syncResult?: SyncCommandResult;
}

export async function cmdAdd(
  projectRoot: string,
  options: AddCommandOptions = {},
): Promise<AddCommandResult> {
  const cfg = await loadCapacitorConfig(projectRoot);
  const alreadyExists = fs.existsSync(cfg.ohosDir);
  if (alreadyExists && !options.force) {
    throw new Error(
      `OpenHarmony platform directory already exists at "${cfg.ohosDir}". Pass --force to overwrite.`,
    );
  }

  // Validate discovery & template variables BEFORE touching any existing ohos directory
  const discovery = discoverOhosPlugins(cfg, options.extraSearchRoots);
  const entryDir = path.join(cfg.ohosDir, "entry");
  const runtimeDep = discovery.runtimeHarDir
    ? toPosixRelativeFileDep(entryDir, discovery.runtimeHarDir)
    : "file:../../node_modules/@ohos-capacitor/runtime";

  const templateVars = {
    bundleName: cfg.bundleName,
    appName: cfg.appName,
    targetSdkVersion: cfg.targetSdkVersion,
    compatibleSdkVersion: cfg.compatibleSdkVersion,
    runtimeOS: cfg.runtimeOS,
    deviceTypes: cfg.deviceTypes,
    runtimeDependency: runtimeDep,
    scheme: cfg.scheme,
    hostname: cfg.hostname,
    webContentsDebuggingEnabled: cfg.webContentsDebuggingEnabled,
    keyboardAvoidMode: cfg.keyboardAvoidMode,
  };
  buildTemplateReplacements(templateVars);

  // Render to sibling staging directory first so `--force` never leaves the project empty on failure
  const stageDir = path.join(
    path.dirname(cfg.ohosDir),
    `.ohos-cap-stage-${process.pid}-${crypto.randomBytes(4).toString("hex")}`,
  );
  let filesWritten: string[];
  try {
    ({ filesWritten } = renderUniversalTemplate(stageDir, templateVars));
    if (alreadyExists) {
      fs.rmSync(cfg.ohosDir, { recursive: true, force: true });
    }
    fs.renameSync(stageDir, cfg.ohosDir);
  } catch (err) {
    fs.rmSync(stageDir, { recursive: true, force: true });
    throw err;
  }

  let syncResult: SyncCommandResult | undefined;
  if (!options.skipSync) {
    syncResult = await cmdSync(projectRoot, {
      skipOhpm: options.skipOhpm,
      allowMissingWebDir: true,
      extraSearchRoots: options.extraSearchRoots,
    });
  }

  return {
    config: cfg,
    ohosDir: cfg.ohosDir,
    filesWritten,
    syncResult,
  };
}
