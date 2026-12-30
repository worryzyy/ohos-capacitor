import { loadCapacitorConfig, type ResolvedOhosConfig } from "../config.js";
import { cmdCopy, type CopyCommandResult } from "./copy.js";
import { runPackageHookIfPresent } from "./exec-utils.js";
import { cmdUpdate, type UpdateCommandResult } from "./update.js";

export interface SyncCommandOptions {
  skipOhpm?: boolean;
  skipHooks?: boolean;
  allowMissingWebDir?: boolean;
  deepLinkSchemes?: string[];
  extraSearchRoots?: string[];
}

export interface SyncCommandResult {
  config: ResolvedOhosConfig;
  copy: CopyCommandResult;
  update: UpdateCommandResult;
}

export async function cmdSync(
  projectRoot: string,
  options: SyncCommandOptions = {},
): Promise<SyncCommandResult> {
  const cfg = await loadCapacitorConfig(projectRoot);
  if (!options.skipHooks) {
    await runPackageHookIfPresent(cfg.rootDir, "capacitor:sync:before");
  }

  const copy = await cmdCopy(projectRoot, {
    allowMissingWebDir: options.allowMissingWebDir,
    skipHooks: options.skipHooks,
  });
  const update = await cmdUpdate(projectRoot, {
    skipOhpm: options.skipOhpm,
    skipHooks: options.skipHooks,
    deepLinkSchemes: options.deepLinkSchemes,
    extraSearchRoots: options.extraSearchRoots,
  });

  if (!options.skipHooks) {
    await runPackageHookIfPresent(cfg.rootDir, "capacitor:sync:after");
  }

  return { config: cfg, copy, update };
}
