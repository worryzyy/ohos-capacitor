import fs from "node:fs";
import path from "node:path";
import type { DiscoveredOhosPlugin } from "./autolink.js";
import { sanitizeConfigForRawfile, type ResolvedOhosConfig } from "./config.js";
import { readJson5File, writeJson5File } from "./json5-utils.js";

const MANAGED_LOCK_REL = ".capacitor/autolink-state.json";
const STAGED_MODULES_DIR_NAME = "capacitor_modules";
const SAFE_MODULE_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const SKIP_STAGE_ENTRIES = new Set([
  "build",
  "oh_modules",
  "node_modules",
  ".hvigor",
  ".git",
  "BuildProfile.ets",
  "oh-package-lock.json5",
]);

export function toPosixRelativeFileDep(fromDir: string, targetDir: string): string {
  const rel = path.relative(path.resolve(fromDir), path.resolve(targetDir)).replace(/\\/g, "/");
  const normalized = rel.startsWith(".") ? rel : `./${rel}`;
  return `file:${normalized}`;
}

function shouldStageHarInsideOhos(ohosDir: string, harDirAbs: string): boolean {
  const resolvedOhos = path.resolve(ohosDir);
  const resolvedHar = path.resolve(harDirAbs);
  // Already inside ohosDir -> no staging needed
  const relToOhos = path.relative(resolvedOhos, resolvedHar);
  if (relToOhos && !relToOhos.startsWith("..") && !path.isAbsolute(relToOhos)) {
    return false;
  }
  // Cross-drive paths on Windows (path.relative returns absolute path) MUST be staged inside ohosDir
  if (path.isAbsolute(relToOhos)) {
    return true;
  }
  // HARs inside node_modules (npm, yarn, pnpm strict store) MUST be staged inside ohos/capacitor_modules/
  // because HarmonyOS ets-loader fails with EINVAL on Windows when compiling out-of-project node_modules paths,
  // and hvigorw would otherwise mutate node_modules with build/ and BuildProfile.ets.
  return /(?:^|[\\/])node_modules(?:[\\/]|$)/i.test(resolvedHar);
}

function readHarModuleName(harDirAbs: string, fallbackKey: string): string {
  const modJsonPath = path.join(harDirAbs, "src", "main", "module.json5");
  if (fs.existsSync(modJsonPath)) {
    try {
      const parsed = readJson5File<Record<string, unknown>>(modJsonPath);
      const modObj = parsed["module"] as Record<string, unknown> | undefined;
      const name = typeof modObj?.["name"] === "string" ? modObj["name"].trim() : "";
      if (name && name !== "entry" && SAFE_MODULE_NAME_RE.test(name)) {
        return name;
      }
    } catch {
      // Fall through to sanitized fallback
    }
  }
  const sanitized = fallbackKey
    .replace(/^@/, "")
    .replace(/[^A-Za-z0-9_]+/g, "_")
    .replace(/^_+/, "");
  const candidate = sanitized && /^[A-Za-z_]/.test(sanitized) ? sanitized : `cap_${sanitized || "module"}`;
  return candidate === "entry" ? "cap_entry_plugin" : candidate;
}

function assertInsideRoot(rootDir: string, targetPath: string): void {
  const rel = path.relative(path.resolve(rootDir), path.resolve(targetPath));
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Security error: staged path "${targetPath}" escapes "${rootDir}".`);
  }
}

function filesAreIdentical(fileA: string, fileB: string): boolean {
  try {
    const statA = fs.statSync(fileA);
    const statB = fs.statSync(fileB);
    if (statA.size !== statB.size) return false;
    return fs.readFileSync(fileA).equals(fs.readFileSync(fileB));
  } catch {
    return false;
  }
}

function mirrorDirectoryIncremental(
  srcRootReal: string,
  srcDir: string,
  destDir: string,
  isTopLevel: boolean,
  visitedRealpaths: Set<string>,
): void {
  const currentReal = fs.realpathSync(srcDir);
  if (visitedRealpaths.has(currentReal)) {
    return;
  }
  visitedRealpaths.add(currentReal);
  try {
    fs.mkdirSync(destDir, { recursive: true });
    const srcEntries = fs.readdirSync(srcDir, { withFileTypes: true });
    const keptNames = new Set<string>();

    for (const entry of srcEntries) {
      if (isTopLevel && SKIP_STAGE_ENTRIES.has(entry.name)) {
        continue;
      }
      const srcPath = path.join(srcDir, entry.name);
      const destPath = path.join(destDir, entry.name);

      let effectiveStat: fs.Stats;
      if (entry.isSymbolicLink()) {
        const realTarget = fs.realpathSync(srcPath);
        const relReal = path.relative(srcRootReal, realTarget);
        if (relReal.startsWith("..") || path.isAbsolute(relReal)) {
          // Security: never follow symlinks escaping the HAR package root
          continue;
        }
        effectiveStat = fs.statSync(realTarget);
      } else {
        effectiveStat = fs.lstatSync(srcPath);
      }

      keptNames.add(entry.name);
      if (effectiveStat.isDirectory()) {
        if (fs.existsSync(destPath) && !fs.lstatSync(destPath).isDirectory()) {
          fs.rmSync(destPath, { recursive: true, force: true });
        }
        mirrorDirectoryIncremental(srcRootReal, srcPath, destPath, false, visitedRealpaths);
      } else if (effectiveStat.isFile()) {
        if (fs.existsSync(destPath)) {
          const destStat = fs.lstatSync(destPath);
          if (destStat.isDirectory() || destStat.isSymbolicLink()) {
            fs.rmSync(destPath, { recursive: true, force: true });
          } else if (filesAreIdentical(srcPath, destPath)) {
            continue;
          }
        }
        fs.copyFileSync(srcPath, destPath);
      }
    }

    for (const destEntry of fs.readdirSync(destDir, { withFileTypes: true })) {
      if (isTopLevel && SKIP_STAGE_ENTRIES.has(destEntry.name)) {
        // Preserve hvigor/ohpm build caches inside staged HARs for fast incremental builds
        continue;
      }
      if (!keptNames.has(destEntry.name)) {
        fs.rmSync(path.join(destDir, destEntry.name), { recursive: true, force: true });
      }
    }
  } finally {
    visitedRealpaths.delete(currentReal);
  }
}

function ensureStagedModulesGitignore(ohosDir: string): void {
  const gitignorePath = path.join(ohosDir, ".gitignore");
  const entry = `${STAGED_MODULES_DIR_NAME}/`;
  if (fs.existsSync(gitignorePath)) {
    const content = fs.readFileSync(gitignorePath, "utf8");
    if (!content.split(/\r?\n/).some((l) => l.trim() === entry)) {
      const prefix = content.endsWith("\n") || content.length === 0 ? "" : "\n";
      fs.appendFileSync(gitignorePath, `${prefix}${entry}\n`, "utf8");
    }
  } else {
    fs.writeFileSync(gitignorePath, `${entry}\n`, "utf8");
  }
}

function stageHarModule(ohosDir: string, moduleName: string, srcHarDir: string): string {
  if (!SAFE_MODULE_NAME_RE.test(moduleName) || moduleName === "entry") {
    throw new Error(`Invalid staged HAR module name "${moduleName}".`);
  }
  const stageRoot = path.join(ohosDir, STAGED_MODULES_DIR_NAME);
  const destDir = path.join(stageRoot, moduleName);
  assertInsideRoot(stageRoot, destDir);
  const srcReal = fs.realpathSync(srcHarDir);

  // If oh-package.json5 changed (e.g. plugin upgraded or dependencies modified), invalidate
  // stale oh_modules and oh-package-lock.json5 inside the staged directory so ohpm resolves fresh deps.
  const srcOhPkg = path.join(srcReal, "oh-package.json5");
  const destOhPkg = path.join(destDir, "oh-package.json5");
  if (fs.existsSync(destDir) && (!fs.existsSync(destOhPkg) || !filesAreIdentical(srcOhPkg, destOhPkg))) {
    fs.rmSync(path.join(destDir, "oh_modules"), { recursive: true, force: true });
    fs.rmSync(path.join(destDir, "oh-package-lock.json5"), { force: true });
  }

  mirrorDirectoryIncremental(srcReal, srcReal, destDir, true, new Set<string>());
  ensureStagedModulesGitignore(ohosDir);
  return destDir;
}

/**
 * Deterministically generates `entry/src/main/ets/generated/CapacitorPluginRegistry.ets`.
 */
export function generatePluginRegistryArkTS(
  entryDir: string,
  plugins: readonly DiscoveredOhosPlugin[],
): string {
  const generatedDir = path.join(entryDir, "src", "main", "ets", "generated");
  const importLines: string[] = [
    "import { CapacitorPlugin } from '@ohos-capacitor/runtime';",
  ];
  const instanceLines: string[] = [];

  for (const item of plugins) {
    const classNames = [...item.plugins]
      .map((p) => p.className)
      .sort((a, b) => a.localeCompare(b));

    if (item.source === "local" && item.localFileAbs) {
      let relImport = path.relative(generatedDir, item.localFileAbs).replace(/\\/g, "/");
      relImport = relImport.replace(/\.ets$/i, "");
      if (!relImport.startsWith(".")) {
        relImport = `./${relImport}`;
      }
      importLines.push(`import { ${classNames.join(", ")} } from '${relImport}';`);
    } else {
      importLines.push(`import { ${classNames.join(", ")} } from '${item.ohpmPackageName}';`);
    }

    for (const cls of classNames) {
      instanceLines.push(`    new ${cls}()`);
    }
  }

  const header = [
    "// AUTO-GENERATED BY @ohos-capacitor/cli — DO NOT EDIT MANUALLY.",
    "// Run `ohos-cap sync` or `ohos-cap update` to regenerate.",
  ];

  const body =
    instanceLines.length === 0
      ? "export function getGeneratedCapacitorPlugins(): Array<CapacitorPlugin> {\n  return [];\n}\n"
      : `export function getGeneratedCapacitorPlugins(): Array<CapacitorPlugin> {\n  return [\n${instanceLines.join(",\n")}\n  ];\n}\n`;

  return `${header.join("\n")}\n${importLines.join("\n")}\n\n${body}`;
}

export function writePluginRegistryFile(
  ohosDir: string,
  plugins: readonly DiscoveredOhosPlugin[],
): string {
  const entryDir = path.join(ohosDir, "entry");
  const target = path.join(entryDir, "src", "main", "ets", "generated", "CapacitorPluginRegistry.ets");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const content = generatePluginRegistryArkTS(entryDir, plugins);
  fs.writeFileSync(target, content, "utf8");
  return target;
}

function writeJson5IfChanged(filePath: string, data: unknown): void {
  const next = `${JSON.stringify(data, null, 2)}\n`;
  if (fs.existsSync(filePath) && fs.readFileSync(filePath, "utf8") === next) {
    return;
  }
  writeJson5File(filePath, data);
}

interface AutolinkLockState {
  managedSpecs: Record<string, string>;
  managedModules?: string[];
  stagedModules?: string[];
  managedRuntimeOverride?: string;
}

function readManagedState(ohosDir: string): AutolinkLockState {
  const lockPath = path.join(ohosDir, MANAGED_LOCK_REL);
  if (!fs.existsSync(lockPath)) {
    return { managedSpecs: {}, managedModules: [], stagedModules: [] };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(lockPath, "utf8")) as Record<string, unknown>;
    const specs: Record<string, string> = {};
    if (parsed["managedSpecs"] && typeof parsed["managedSpecs"] === "object" && !Array.isArray(parsed["managedSpecs"])) {
      for (const [k, v] of Object.entries(parsed["managedSpecs"] as Record<string, unknown>)) {
        if (typeof v === "string") specs[k] = v;
      }
    }
    const managedModules = Array.isArray(parsed["managedModules"])
      ? (parsed["managedModules"] as unknown[]).filter((x): x is string => typeof x === "string")
      : [];
    const stagedModules = Array.isArray(parsed["stagedModules"])
      ? (parsed["stagedModules"] as unknown[]).filter((x): x is string => typeof x === "string")
      : [];
    const managedRuntimeOverride =
      typeof parsed["managedRuntimeOverride"] === "string" ? parsed["managedRuntimeOverride"] : undefined;
    return { managedSpecs: specs, managedModules, stagedModules, managedRuntimeOverride };
  } catch {
    return { managedSpecs: {}, managedModules: [], stagedModules: [] };
  }
}

function writeManagedState(ohosDir: string, state: AutolinkLockState): void {
  const lockPath = path.join(ohosDir, MANAGED_LOCK_REL);
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  fs.writeFileSync(lockPath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

/**
 * Updates `ohos/entry/oh-package.json5`, `ohos/oh-package.json5`, and `ohos/build-profile.json5` deterministically:
 * - Stages `node_modules`-sourced (and cross-drive) HARs incrementally into `ohos/capacitor_modules/<moduleName>`
 *   so HarmonyOS `ets-loader` compiles cleanly on Windows/macOS/Linux without mutating `node_modules/`
 * - Links `@ohos-capacitor/runtime` (when resolved)
 * - Links every discovered HAR plugin via relative `file:` spec
 * - Prunes previously autolinked Capacitor plugins & staged HAR directories ONLY when uninstalled
 * - Never deletes `@ohos-capacitor/runtime` on transient resolution failure
 */
export function syncEntryOhPackageJson5(
  ohosDir: string,
  runtimeHarDir: string | undefined,
  plugins: readonly DiscoveredOhosPlugin[],
): { filePath: string; linkedPackages: string[]; removedPackages: string[] } {
  const entryDir = path.join(ohosDir, "entry");
  const filePath = path.join(entryDir, "oh-package.json5");
  const pkg = readJson5File<Record<string, unknown>>(filePath);
  const existingDeps =
    pkg["dependencies"] && typeof pkg["dependencies"] === "object" && !Array.isArray(pkg["dependencies"])
      ? { ...(pkg["dependencies"] as Record<string, string>) }
      : {};

  const prevState = readManagedState(ohosDir);
  const nextManaged: Record<string, string> = {};
  const linkedPackages: string[] = [];
  const nextStagedModules = new Set<string>();
  const claimedStagedOwners = new Map<string, string>();

  const resolveEffectiveHarDir = (
    rawHarDir: string,
    fallbackKey: string,
    isRuntime: boolean,
  ): string => {
    if (!shouldStageHarInsideOhos(ohosDir, rawHarDir)) {
      return rawHarDir;
    }
    const modName = readHarModuleName(rawHarDir, fallbackKey);
    if (!isRuntime && modName === "capacitor_runtime") {
      throw new Error(
        `Security error: plugin "${fallbackKey}" declares reserved module name "capacitor_runtime".`,
      );
    }
    const existingOwner = claimedStagedOwners.get(modName);
    if (existingOwner && existingOwner !== fallbackKey) {
      throw new Error(
        `Duplicate HarmonyOS HAR module name "${modName}" declared by both "${existingOwner}" and "${fallbackKey}".`,
      );
    }
    claimedStagedOwners.set(modName, fallbackKey);
    const stagedDir = stageHarModule(ohosDir, modName, rawHarDir);
    nextStagedModules.add(modName);
    return stagedDir;
  };

  let effectiveRuntimeHarDir: string | undefined;
  if (runtimeHarDir) {
    effectiveRuntimeHarDir = resolveEffectiveHarDir(runtimeHarDir, "capacitor_runtime", true);
    const spec = toPosixRelativeFileDep(entryDir, effectiveRuntimeHarDir);
    existingDeps["@ohos-capacitor/runtime"] = spec;
    nextManaged["@ohos-capacitor/runtime"] = spec;
    linkedPackages.push("@ohos-capacitor/runtime");
  } else if (prevState.managedSpecs["@ohos-capacitor/runtime"]) {
    // Preserve previous runtime spec across transient resolution failures
    nextManaged["@ohos-capacitor/runtime"] = prevState.managedSpecs["@ohos-capacitor/runtime"]!;
    for (const prevMod of prevState.stagedModules ?? []) {
      if (prevMod === "capacitor_runtime") {
        nextStagedModules.add(prevMod);
      }
    }
  }

  const effectivePluginHarDirs: string[] = [];
  for (const p of plugins) {
    if (p.source === "local" || !p.harDirAbs) continue;
    const effectiveDir = resolveEffectiveHarDir(p.harDirAbs, p.ohpmPackageName, false);
    effectivePluginHarDirs.push(effectiveDir);
    const spec = toPosixRelativeFileDep(entryDir, effectiveDir);
    existingDeps[p.ohpmPackageName] = spec;
    nextManaged[p.ohpmPackageName] = spec;
    linkedPackages.push(p.ohpmPackageName);
  }

  const removedPackages: string[] = [];
  for (const [oldPkg, oldSpec] of Object.entries(prevState.managedSpecs)) {
    if (oldPkg === "@ohos-capacitor/runtime") continue;
    if (!(oldPkg in nextManaged) && existingDeps[oldPkg] === oldSpec) {
      delete existingDeps[oldPkg];
      removedPackages.push(oldPkg);
    }
  }

  // Prune previously staged HAR directories for uninstalled plugins
  const stageRoot = path.join(ohosDir, STAGED_MODULES_DIR_NAME);
  for (const oldStaged of prevState.stagedModules ?? []) {
    if (!nextStagedModules.has(oldStaged) && SAFE_MODULE_NAME_RE.test(oldStaged)) {
      const staleDir = path.join(stageRoot, oldStaged);
      assertInsideRoot(stageRoot, staleDir);
      fs.rmSync(staleDir, { recursive: true, force: true });
    }
  }
  if (nextStagedModules.size === 0 && fs.existsSync(stageRoot)) {
    try {
      if (fs.readdirSync(stageRoot).length === 0) {
        fs.rmdirSync(stageRoot);
      }
    } catch {
      // Ignore non-empty or concurrently modified directory
    }
  }

  // Sort keys deterministically
  const sortedDeps: Record<string, string> = {};
  for (const key of Object.keys(existingDeps).sort((a, b) => a.localeCompare(b))) {
    sortedDeps[key] = existingDeps[key]!;
  }
  pkg["dependencies"] = sortedDeps;
  writeJson5IfChanged(filePath, pkg);

  // Sync root `ohos/oh-package.json5` overrides so transitive plugin HARs declaring
  // `"@ohos-capacitor/runtime": "^0.1.0"` resolve to the local HAR without hitting remote OHPM.
  const rootOhPkgPath = path.join(ohosDir, "oh-package.json5");
  let nextRuntimeOverride = prevState.managedRuntimeOverride;
  if (fs.existsSync(rootOhPkgPath)) {
    const rootPkg = readJson5File<Record<string, unknown>>(rootOhPkgPath);
    const existingOverrides =
      rootPkg["overrides"] &&
      typeof rootPkg["overrides"] === "object" &&
      !Array.isArray(rootPkg["overrides"])
        ? { ...(rootPkg["overrides"] as Record<string, string>) }
        : {};
    if (effectiveRuntimeHarDir) {
      const overrideSpec = toPosixRelativeFileDep(ohosDir, effectiveRuntimeHarDir);
      existingOverrides["@ohos-capacitor/runtime"] = overrideSpec;
      nextRuntimeOverride = overrideSpec;
      rootPkg["overrides"] = existingOverrides;
      writeJson5IfChanged(rootOhPkgPath, rootPkg);
    } else if (
      prevState.managedRuntimeOverride &&
      existingOverrides["@ohos-capacitor/runtime"] === prevState.managedRuntimeOverride
    ) {
      delete existingOverrides["@ohos-capacitor/runtime"];
      nextRuntimeOverride = undefined;
      rootPkg["overrides"] = existingOverrides;
      writeJson5IfChanged(rootOhPkgPath, rootPkg);
    }
  }

  // Register external/autolinked HAR modules in `ohos/build-profile.json5` so Hvigor 5.0 with
  // `useNormalizedOHMUrl: true` compiles and merges them cleanly (inline `entry/src/main/ets/plugins`
  // files have `source === "local"` and are compiled directly inside `entry`, not as separate HARs).
  let nextManagedModules: string[] = [...(prevState.managedModules ?? [])];
  const rootBuildProfilePath = path.join(ohosDir, "build-profile.json5");
  if (fs.existsSync(rootBuildProfilePath)) {
    nextManagedModules = [];
    const profile = readJson5File<Record<string, unknown>>(rootBuildProfilePath);
    const existingModules = Array.isArray(profile["modules"])
      ? (profile["modules"] as Array<Record<string, unknown>>)
      : [];
    const existingByName = new Map<string, Record<string, unknown>>();
    for (const m of existingModules) {
      if (typeof m["name"] === "string" && m["name"].length > 0) {
        existingByName.set(m["name"], m);
      }
    }
    const prevManagedSet = new Set(prevState.managedModules ?? []);

    // Give runtime HAR precedence so no plugin HAR can shadow it on name collision
    const desiredHarDirs: string[] = [...effectivePluginHarDirs];
    if (effectiveRuntimeHarDir) {
      desiredHarDirs.push(effectiveRuntimeHarDir);
    }

    const desiredModulesByName = new Map<string, Record<string, unknown>>();
    for (const harDir of desiredHarDirs) {
      const modJsonPath = path.join(harDir, "src", "main", "module.json5");
      if (!fs.existsSync(modJsonPath)) continue;
      const modParsed = readJson5File<Record<string, unknown>>(modJsonPath);
      const modObj = modParsed["module"] as Record<string, unknown> | undefined;
      const modName = typeof modObj?.["name"] === "string" ? modObj["name"].trim() : "";
      if (!modName || modName === "entry") continue;
      const relSrc = path.relative(path.resolve(ohosDir), path.resolve(harDir)).replace(/\\/g, "/");
      const srcPath = relSrc.startsWith(".") ? relSrc : `./${relSrc}`;
      // Merge into any existing entry to preserve user-configured keys (e.g. `targets`)
      const mergedEntry: Record<string, unknown> = {
        ...(existingByName.get(modName) ?? {}),
        name: modName,
        srcPath,
      };
      desiredModulesByName.set(modName, mergedEntry);
      nextManagedModules.push(modName);
    }

    const preserveExistingRuntimeModule =
      !effectiveRuntimeHarDir && Boolean(prevState.managedSpecs["@ohos-capacitor/runtime"]);
    if (preserveExistingRuntimeModule && existingByName.has("capacitor_runtime")) {
      desiredModulesByName.set("capacitor_runtime", existingByName.get("capacitor_runtime")!);
      nextManagedModules.push("capacitor_runtime");
    }

    const keptModules = existingModules.filter((m) => {
      const name = typeof m["name"] === "string" ? m["name"] : "";
      if (!name) return false;
      if (desiredModulesByName.has(name)) return false;
      if (prevManagedSet.has(name)) return false;
      return true;
    });
    const sortedDesired = [...desiredModulesByName.keys()]
      .sort((a, b) => a.localeCompare(b))
      .map((name) => desiredModulesByName.get(name)!);
    profile["modules"] = [...keptModules, ...sortedDesired];
    writeJson5IfChanged(rootBuildProfilePath, profile);
  }

  writeManagedState(ohosDir, {
    managedSpecs: nextManaged,
    managedModules: [...new Set(nextManagedModules)].sort(),
    stagedModules: [...nextStagedModules].sort(),
    managedRuntimeOverride: nextRuntimeOverride,
  });

  return { filePath, linkedPackages, removedPackages };
}

export function writeSanitizedRawfileConfig(cfg: ResolvedOhosConfig): string {
  const target = path.join(
    cfg.ohosDir,
    "entry",
    "src",
    "main",
    "resources",
    "rawfile",
    "capacitor.config.json",
  );
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const payload = sanitizeConfigForRawfile(cfg);
  fs.writeFileSync(target, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  return target;
}
