import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { OhosPermissionSpec, OhosPluginClassEntry, OhosPluginManifest } from "@ohos-capacitor/types";
import type { ResolvedOhosConfig } from "./config.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Layer 1 built-in drop-in alias table mapping upstream `@capacitor/*` packages
 * to pure ArkTS `@ohos-capacitor/*` equivalents.
 */
export const DEFAULT_CAPACITOR_OHOS_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  "@capacitor/app": "@ohos-capacitor/app",
  "@capacitor/device": "@ohos-capacitor/device",
  "@capacitor/preferences": "@ohos-capacitor/preferences",
  "@capacitor/filesystem": "@ohos-capacitor/filesystem",
  "@capacitor/network": "@ohos-capacitor/network",
  "@capacitor/keyboard": "@ohos-capacitor/keyboard",
  "@capacitor/status-bar": "@ohos-capacitor/status-bar",
  "@capacitor/splash-screen": "@ohos-capacitor/splash-screen",
  "@capacitor/clipboard": "@ohos-capacitor/clipboard",
  "@capacitor/haptics": "@ohos-capacitor/haptics",
  "@capacitor/browser": "@ohos-capacitor/browser",
  "@capacitor/share": "@ohos-capacitor/share",
  "@capacitor/geolocation": "@ohos-capacitor/geolocation",
  "@capacitor/camera": "@ohos-capacitor/camera",
  "@capacitor/dialog": "@ohos-capacitor/dialog",
  "@capacitor/toast": "@ohos-capacitor/toast",
  "@capacitor/action-sheet": "@ohos-capacitor/action-sheet",
  "@capacitor/screen-orientation": "@ohos-capacitor/screen-orientation",
  "@capacitor/privacy-screen": "@ohos-capacitor/privacy-screen",
  "@capacitor-community/privacy-screen": "@ohos-capacitor/privacy-screen",
  "@capacitor/app-launcher": "@ohos-capacitor/app-launcher",
  "@capacitor/local-notifications": "@ohos-capacitor/local-notifications",
  "@capacitor/push-notifications": "@ohos-capacitor/push-notifications",
  "@capacitor/barcode-scanner": "@ohos-capacitor/barcode-scanner",
  "@capacitor/file-transfer": "@ohos-capacitor/file-transfer",
});

export interface DiscoveredOhosPlugin {
  source: "alias" | "manifest" | "local";
  npmPackageName: string;
  replacedPackage?: string;
  ohpmPackageName: string;
  harDirAbs?: string;
  localFileAbs?: string;
  plugins: OhosPluginClassEntry[];
  permissions: OhosPermissionSpec[];
}

export interface AutolinkResult {
  runtimeHarDir?: string;
  plugins: DiscoveredOhosPlugin[];
  warnings: string[];
}

const VALID_CLASS_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const VALID_PKG_RE = /^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i;

function isValidNpmPackageName(pkgName: string): boolean {
  if (!VALID_PKG_RE.test(pkgName)) return false;
  const segments = pkgName.split("/");
  return segments.every((s) => s.length > 0 && s !== "." && s !== ".." && !s.includes(".."));
}

function readJsonFileSafe(filePath: string): Record<string, unknown> | null {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function assertInsidePackage(pkgRoot: string, targetPath: string, pkgName: string): string {
  const resolvedRoot = path.resolve(pkgRoot);
  const resolvedTarget = path.resolve(resolvedRoot, targetPath);
  const rel = path.relative(resolvedRoot, resolvedTarget);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(
      `Security error: plugin "${pkgName}" declares capacitor.ohos.src="${targetPath}" escaping package root.`,
    );
  }
  return resolvedTarget;
}

function parseOhosManifest(
  pkgJson: Record<string, unknown>,
  pkgDir: string,
  npmPackageName: string,
): { manifest: OhosPluginManifest; harDirAbs: string } | null {
  const cap = pkgJson["capacitor"];
  if (!cap || typeof cap !== "object" || Array.isArray(cap)) {
    return null;
  }
  const ohosRaw = (cap as Record<string, unknown>)["ohos"];
  if (!ohosRaw || typeof ohosRaw !== "object" || Array.isArray(ohosRaw)) {
    return null;
  }
  const raw = ohosRaw as Record<string, unknown>;
  const packageName = typeof raw["packageName"] === "string" ? raw["packageName"].trim() : npmPackageName;
  if (!VALID_PKG_RE.test(packageName)) {
    throw new Error(`Invalid capacitor.ohos.packageName "${packageName}" in ${npmPackageName}`);
  }
  const srcRel = typeof raw["src"] === "string" && raw["src"].trim().length > 0 ? raw["src"].trim() : "ohos";
  const harDirAbs = assertInsidePackage(pkgDir, srcRel, npmPackageName);
  if (!fs.existsSync(path.join(harDirAbs, "oh-package.json5"))) {
    return null;
  }

  const rawPlugins = raw["plugins"];
  const plugins: OhosPluginClassEntry[] = [];
  if (Array.isArray(rawPlugins)) {
    for (const entry of rawPlugins) {
      if (!entry || typeof entry !== "object") continue;
      const e = entry as Record<string, unknown>;
      const name = typeof e["name"] === "string" ? e["name"].trim() : "";
      const className = typeof e["className"] === "string" ? e["className"].trim() : "";
      if (!name || !VALID_CLASS_RE.test(className)) {
        throw new Error(
          `Invalid plugin entry in ${npmPackageName}: name="${name}", className="${className}"`,
        );
      }
      plugins.push({ name, className });
    }
  }
  if (plugins.length === 0) {
    return null;
  }

  const permissions: OhosPermissionSpec[] = [];
  if (Array.isArray(raw["permissions"])) {
    for (const p of raw["permissions"]) {
      if (typeof p === "string" && p.trim().length > 0) {
        permissions.push({ name: p.trim() });
      } else if (p && typeof p === "object" && typeof (p as Record<string, unknown>)["name"] === "string") {
        permissions.push(p as OhosPermissionSpec);
      }
    }
  }

  const replaces = Array.isArray(raw["replaces"])
    ? raw["replaces"].filter((r): r is string => typeof r === "string")
    : undefined;

  return {
    harDirAbs,
    manifest: {
      src: srcRel,
      packageName,
      plugins,
      replaces,
      permissions,
      minApiVersion: typeof raw["minApiVersion"] === "number" ? raw["minApiVersion"] : undefined,
    },
  };
}

function findPackageDir(packageName: string, searchRoots: readonly string[]): string | null {
  if (!isValidNpmPackageName(packageName)) {
    throw new Error(`Security error: invalid npm package name "${packageName}".`);
  }
  const parts = packageName.split("/");
  for (const root of searchRoots) {
    // 1. Standard node_modules lookup with lexical + containment check
    const nmRoot = path.join(root, "node_modules");
    const nmCandidate = path.resolve(nmRoot, ...parts);
    const relNm = path.relative(nmRoot, nmCandidate);
    if (!relNm.startsWith("..") && !path.isAbsolute(relNm) && fs.existsSync(path.join(nmCandidate, "package.json"))) {
      return fs.realpathSync(nmCandidate);
    }
    // 2. Monorepo plugins/<shortName> or packages/<shortName> lookup
    const shortName = parts[parts.length - 1] ?? packageName;
    if (!/^[a-z0-9._-]+$/i.test(shortName)) continue;
    for (const subdir of ["plugins", "packages"]) {
      const subRoot = path.join(root, subdir);
      const monoCandidate = path.resolve(subRoot, shortName);
      const relSub = path.relative(subRoot, monoCandidate);
      if (relSub.startsWith("..") || path.isAbsolute(relSub)) continue;
      const pkg = readJsonFileSafe(path.join(monoCandidate, "package.json"));
      if (pkg && pkg["name"] === packageName) {
        return fs.realpathSync(monoCandidate);
      }
    }
  }
  return null;
}

function resolveRuntimeHarDir(cfg: ResolvedOhosConfig, searchRoots: readonly string[]): string | undefined {
  const envDir = process.env["OHOS_CAPACITOR_RUNTIME_DIR"];
  if (envDir && fs.existsSync(path.join(envDir, "oh-package.json5"))) {
    return path.resolve(envDir);
  }
  for (const root of searchRoots) {
    const candidates = [
      path.join(root, "node_modules", "@ohos-capacitor", "runtime"),
      path.join(root, "packages", "ohos-runtime"),
    ];
    for (const c of candidates) {
      if (fs.existsSync(path.join(c, "oh-package.json5"))) {
        return fs.realpathSync(c);
      }
    }
  }
  // Fallback: resolve CLI's own dependency on @ohos-capacitor/runtime (works in pnpm strict mode & npm)
  try {
    const req = createRequire(import.meta.url);
    const runtimePkgPath = req.resolve("@ohos-capacitor/runtime/package.json");
    const runtimeDir = path.dirname(runtimePkgPath);
    if (fs.existsSync(path.join(runtimeDir, "oh-package.json5"))) {
      return fs.realpathSync(runtimeDir);
    }
  } catch {
    // Ignore when not installed as a dependency
  }
  // Fallback relative to this CLI package inside monorepo
  const repoCandidate = path.resolve(__dirname, "..", "..", "ohos-runtime");
  if (fs.existsSync(path.join(repoCandidate, "oh-package.json5"))) {
    return fs.realpathSync(repoCandidate);
  }
  return undefined;
}

function scanLocalArkTsPlugins(ohosDir: string): DiscoveredOhosPlugin[] {
  const localDir = path.join(ohosDir, "entry", "src", "main", "ets", "plugins");
  if (!fs.existsSync(localDir)) {
    return [];
  }
  const discovered: DiscoveredOhosPlugin[] = [];
  const walk = (dir: string): void => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith("Plugin.ets")) {
        const src = fs.readFileSync(full, "utf8");
        const re = /export\s+class\s+([A-Za-z_][A-Za-z0-9_]*)\s+(?:extends\s+CapacitorPlugin|implements\s+BridgePluginHandler)/g;
        const classes: OhosPluginClassEntry[] = [];
        let m: RegExpExecArray | null;
        while ((m = re.exec(src)) !== null) {
          const className = m[1]!;
          const publicName = className.endsWith("Plugin")
            ? className.slice(0, -"Plugin".length) || className
            : className;
          classes.push({ name: publicName, className });
        }
        if (classes.length > 0) {
          discovered.push({
            source: "local",
            npmPackageName: "local",
            ohpmPackageName: "local",
            localFileAbs: full,
            plugins: classes,
            permissions: [],
          });
        }
      }
    }
  };
  walk(localDir);
  return discovered;
}

function buildSearchRoots(rootDir: string, extraSearchRoots: readonly string[]): string[] {
  const roots = new Set<string>();
  const addAncestors = (start: string): void => {
    let cur = path.resolve(start);
    for (let depth = 0; depth < 6; depth++) {
      roots.add(cur);
      const parent = path.dirname(cur);
      if (parent === cur) break;
      cur = parent;
    }
  };
  addAncestors(rootDir);
  for (const extra of extraSearchRoots) {
    roots.add(path.resolve(extra));
  }
  // Include CLI repo root when installed via workspace
  const cliRepoRoot = path.resolve(__dirname, "..", "..", "..");
  if (fs.existsSync(path.join(cliRepoRoot, "plugins"))) {
    roots.add(cliRepoRoot);
  }
  return [...roots];
}

/**
 * 4-Layer OpenHarmony Capacitor Plugin Discovery Engine:
 * - Layer 1: Drop-in alias map (`@capacitor/*` -> `@ohos-capacitor/*` + user `ohos.pluginAliases`)
 * - Layer 2: Explicit `capacitor.ohos` manifest in installed npm dependencies
 * - Layer 3: Project-local ArkTS plugins under `ohos/entry/src/main/ets/plugins/*Plugin.ets`
 * - Layer 4: Core `@ohos-capacitor/runtime` HAR resolution
 */
export function discoverOhosPlugins(
  cfg: ResolvedOhosConfig,
  extraSearchRoots: readonly string[] = [],
): AutolinkResult {
  const warnings: string[] = [];
  const searchRoots = buildSearchRoots(cfg.rootDir, extraSearchRoots);
  const runtimeHarDir = resolveRuntimeHarDir(cfg, searchRoots);

  const mergedAliases: Record<string, string> = {
    ...DEFAULT_CAPACITOR_OHOS_ALIASES,
    ...cfg.pluginAliases,
  };

  const pkgJson = readJsonFileSafe(path.join(cfg.rootDir, "package.json")) ?? {};
  const depNames = new Set<string>();
  for (const section of ["dependencies", "devDependencies", "optionalDependencies"]) {
    const map = pkgJson[section];
    if (map && typeof map === "object" && !Array.isArray(map)) {
      for (const name of Object.keys(map as Record<string, unknown>)) {
        depNames.add(name);
      }
    }
  }

  const byKey = new Map<string, DiscoveredOhosPlugin>();
  const satisfiedReplaces = new Set<string>();

  const registerManifestPackage = (
    pkgName: string,
    source: "alias" | "manifest",
    replacedPackage?: string,
  ): boolean => {
    const pkgDir = findPackageDir(pkgName, searchRoots);
    if (!pkgDir) {
      return false;
    }
    const pJson = readJsonFileSafe(path.join(pkgDir, "package.json"));
    if (!pJson) {
      return false;
    }
    const parsed = parseOhosManifest(pJson, pkgDir, pkgName);
    if (!parsed) {
      return false;
    }
    if (parsed.manifest.replaces) {
      for (const rep of parsed.manifest.replaces) {
        satisfiedReplaces.add(rep);
      }
    }
    const key = parsed.manifest.packageName;
    if (!byKey.has(key)) {
      byKey.set(key, {
        source,
        npmPackageName: pkgName,
        replacedPackage,
        ohpmPackageName: parsed.manifest.packageName,
        harDirAbs: parsed.harDirAbs,
        plugins: parsed.manifest.plugins,
        permissions: parsed.manifest.permissions ?? [],
      });
    }
    return true;
  };

  // Layer 2 first: direct dependencies with explicit `capacitor.ohos`
  const sortedDeps = [...depNames].sort();
  for (const dep of sortedDeps) {
    if (!isValidNpmPackageName(dep)) {
      warnings.push(`Skipping dependency with invalid package name: "${dep}".`);
      continue;
    }
    registerManifestPackage(dep, "manifest");
  }

  // Layer 1: drop-in alias resolution for `@capacitor/*` dependencies
  for (const dep of sortedDeps) {
    const aliasTarget = mergedAliases[dep];
    if (!aliasTarget) continue;
    if (!isValidNpmPackageName(aliasTarget)) {
      throw new Error(`Invalid ohos.pluginAliases target "${aliasTarget}" for "${dep}".`);
    }
    // Skip if already satisfied by direct manifest or another package declaring `replaces`
    if (byKey.has(aliasTarget) || satisfiedReplaces.has(dep)) continue;
    const found = registerManifestPackage(aliasTarget, "alias", dep);
    if (!found) {
      warnings.push(
        `Detected "${dep}" which maps to "${aliasTarget}", but "${aliasTarget}" is not installed. Run \`pnpm add ${aliasTarget}\`.`,
      );
    }
  }

  // Layer 3: local ArkTS plugins inside `ohos/entry/src/main/ets/plugins`
  const localPlugins = scanLocalArkTsPlugins(cfg.ohosDir);
  for (const lp of localPlugins) {
    const key = `local:${lp.localFileAbs}`;
    byKey.set(key, lp);
  }

  const plugins = [...byKey.values()].sort((a, b) => {
    const keyA = a.source === "local" ? `zzz:${a.localFileAbs ?? ""}` : a.ohpmPackageName;
    const keyB = b.source === "local" ? `zzz:${b.localFileAbs ?? ""}` : b.ohpmPackageName;
    return keyA.localeCompare(keyB);
  });

  if (!runtimeHarDir) {
    warnings.push(
      "Could not locate @ohos-capacitor/runtime HAR directory. Install `@ohos-capacitor/runtime` or set OHOS_CAPACITOR_RUNTIME_DIR.",
    );
  }

  return { runtimeHarDir, plugins, warnings };
}
