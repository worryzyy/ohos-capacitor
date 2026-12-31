import fs from "node:fs";
import path from "node:path";
import { discoverOhosPlugins } from "../autolink.js";
import { loadCapacitorConfig, type ResolvedOhosConfig } from "../config.js";
import { cmdAdd, type AddCommandResult } from "./add.js";

export interface MigrateCommandOptions {
  /** Only register Capacitor CLI hooks in package.json; do not scaffold ohos/ */
  hooksOnly?: boolean;
  /** Preview changes without modifying package.json or scaffolding ohos/ */
  dryRun?: boolean;
  /** Skip running ohpm install when scaffolding ohos/ */
  skipOhpm?: boolean;
  /** Force overwrite existing ohos/ directory when scaffolding */
  force?: boolean;
}

export interface CapacitorHookPatch {
  hook: string;
  before: string | undefined;
  after: string;
  changed: boolean;
}

export interface MigrateCommandResult {
  config: ResolvedOhosConfig;
  packageJsonPath: string;
  hooks: CapacitorHookPatch[];
  mappedUpstreamPlugins: string[];
  scaffolded: boolean;
  addResult?: AddCommandResult;
}

const DEFAULT_HOOKS: ReadonlyArray<{ hook: string; command: string }> = [
  { hook: "capacitor:copy:after", command: "ohos-cap copy --allow-missing-webdir" },
  { hook: "capacitor:update:after", command: "ohos-cap update" },
  { hook: "capacitor:sync:after", command: "ohos-cap sync --allow-missing-webdir" },
];

function mergeHookScript(existing: string | undefined, command: string): { after: string; changed: boolean } {
  const trimmed = existing?.trim() ?? "";
  if (!trimmed) {
    return { after: command, changed: true };
  }
  if (trimmed.includes("ohos-cap ")) {
    return { after: trimmed, changed: false };
  }
  return { after: `${trimmed} && ${command}`, changed: true };
}

/**
 * Integrates an existing upstream Capacitor 8 project (iOS / Android / Web) with OpenHarmony
 * so standard `npx cap copy`, `npx cap update`, and `npx cap sync` automatically synchronize
 * `ohos/` assets, 4-layer pure ArkTS plugin autolinking, and `module.json5` permissions.
 */
export async function cmdMigrate(
  projectRoot: string,
  options: MigrateCommandOptions = {},
): Promise<MigrateCommandResult> {
  const absRoot = path.resolve(projectRoot);
  const packageJsonPath = path.join(absRoot, "package.json");
  if (!fs.existsSync(packageJsonPath)) {
    throw new Error(`package.json not found at "${packageJsonPath}".`);
  }

  const cfg = await loadCapacitorConfig(absRoot);
  const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf8")) as Record<string, unknown>;
  const scripts = (
    pkg["scripts"] && typeof pkg["scripts"] === "object" && !Array.isArray(pkg["scripts"])
      ? { ...(pkg["scripts"] as Record<string, string>) }
      : {}
  ) as Record<string, string>;

  const hooks: CapacitorHookPatch[] = [];
  let pkgChanged = false;
  for (const { hook, command } of DEFAULT_HOOKS) {
    const before = scripts[hook];
    const merged = mergeHookScript(before, command);
    hooks.push({ hook, before, after: merged.after, changed: merged.changed });
    if (merged.changed) {
      scripts[hook] = merged.after;
      pkgChanged = true;
    }
  }

  if (pkgChanged && !options.dryRun) {
    pkg["scripts"] = scripts;
    fs.writeFileSync(packageJsonPath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");
  }

  const discovery = discoverOhosPlugins(cfg);
  const mappedUpstreamPlugins = discovery.plugins
    .filter((p) => Boolean(p.replacedPackage))
    .map((p) => `${p.replacedPackage!} -> ${p.npmPackageName}`);

  let scaffolded = false;
  let addResult: AddCommandResult | undefined;
  const ohosExists = fs.existsSync(cfg.ohosDir);
  if (!options.hooksOnly && !options.dryRun && (!ohosExists || options.force)) {
    addResult = await cmdAdd(absRoot, {
      force: options.force,
      skipOhpm: options.skipOhpm,
    });
    scaffolded = true;
  }

  return {
    config: cfg,
    packageJsonPath,
    hooks,
    mappedUpstreamPlugins,
    scaffolded,
    addResult,
  };
}
