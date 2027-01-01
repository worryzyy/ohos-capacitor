import fs from "node:fs";
import path from "node:path";
import {
  validateDeviceTypes,
  type OhosDeviceType,
  type OhosPermissionSpec,
} from "@ohos-capacitor/types";
import type { DiscoveredOhosPlugin } from "./autolink.js";
import type { ResolvedOhosConfig } from "./config.js";
import { readJson5File, writeJson5File } from "./json5-utils.js";

export interface ManifestMergeResult {
  moduleJsonPath: string;
  deviceTypes: OhosDeviceType[];
  permissionsAdded: string[];
  permissionsRemoved: string[];
  totalPermissions: number;
}

export interface DeviceTypeConsistencyIssue {
  moduleName: string;
  moduleJsonPath: string;
  declaredDeviceTypes: string[];
  missingDeviceTypes: string[];
  invalidErrors: string[];
}

export interface DeviceTypeCheckResult {
  ok: boolean;
  expectedDeviceTypes: OhosDeviceType[];
  checkedModules: string[];
  issues: DeviceTypeConsistencyIssue[];
}

const BASE_PERMISSIONS: readonly OhosPermissionSpec[] = [
  { name: "ohos.permission.INTERNET" },
];

const MANAGED_PERMS_FILE = ".ohos-cap-managed-permissions.json";

function readManagedPermissions(ohosDir: string): Set<string> {
  const p = path.join(ohosDir, MANAGED_PERMS_FILE);
  if (!fs.existsSync(p)) {
    return new Set<string>();
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(p, "utf8")) as unknown;
    if (Array.isArray(parsed)) {
      return new Set<string>(parsed.filter((x): x is string => typeof x === "string"));
    }
  } catch {
    // Ignore corrupt state file
  }
  return new Set<string>();
}

function writeManagedPermissions(ohosDir: string, managed: Set<string>): void {
  const p = path.join(ohosDir, MANAGED_PERMS_FILE);
  fs.writeFileSync(p, `${JSON.stringify([...managed].sort(), null, 2)}\n`, "utf8");
}

/**
 * Merges `deviceTypes`, plugin `requestPermissions`, and optional DeepLink URI skills
 * into `ohos/entry/src/main/module.json5` idempotently, pruning permissions previously
 * added by uninstalled plugins while preserving user-declared permissions.
 */
export function mergeEntryModuleManifest(
  cfg: ResolvedOhosConfig,
  plugins: readonly DiscoveredOhosPlugin[],
  options?: { deepLinkSchemes?: string[] },
): ManifestMergeResult {
  const dtCheck = validateDeviceTypes(cfg.deviceTypes);
  if (!dtCheck.ok) {
    throw new Error(`Cannot update module.json5 with invalid deviceTypes: ${dtCheck.errors.join("; ")}`);
  }

  const moduleJsonPath = path.join(cfg.ohosDir, "entry", "src", "main", "module.json5");
  const root = readJson5File<Record<string, unknown>>(moduleJsonPath);
  const mod = (root["module"] ?? {}) as Record<string, unknown>;
  root["module"] = mod;

  // 1. Sync deviceTypes
  mod["deviceTypes"] = [...cfg.deviceTypes];

  // 2. Deduplicate, merge, and prune CLI-managed requestPermissions
  const existingPerms = Array.isArray(mod["requestPermissions"])
    ? (mod["requestPermissions"] as OhosPermissionSpec[])
    : [];
  const byName = new Map<string, OhosPermissionSpec>();
  for (const p of existingPerms) {
    if (p && typeof p.name === "string" && p.name.length > 0) {
      byName.set(p.name, p);
    }
  }

  const prevManaged = readManagedPermissions(cfg.ohosDir);
  const requiredPerms: OhosPermissionSpec[] = [...BASE_PERMISSIONS];
  for (const plugin of plugins) {
    for (const perm of plugin.permissions) {
      requiredPerms.push(perm);
    }
  }
  const requiredNames = new Set<string>(requiredPerms.map((p) => p.name));

  // Prune permissions that were previously auto-added by ohos-cap sync but are no longer required
  const permissionsRemoved: string[] = [];
  for (const oldName of prevManaged) {
    if (!requiredNames.has(oldName) && byName.has(oldName)) {
      byName.delete(oldName);
      permissionsRemoved.push(oldName);
    }
  }

  const permissionsAdded: string[] = [];
  const nextManaged = new Set<string>();
  for (const perm of requiredPerms) {
    if (!byName.has(perm.name)) {
      byName.set(perm.name, perm);
      permissionsAdded.push(perm.name);
      nextManaged.add(perm.name);
    } else if (prevManaged.has(perm.name)) {
      // Refresh spec for already CLI-managed permission
      byName.set(perm.name, perm);
      nextManaged.add(perm.name);
    }
  }

  const mergedPerms = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  mod["requestPermissions"] = mergedPerms;
  writeManagedPermissions(cfg.ohosDir, nextManaged);

  // 3. Optional DeepLink skills on EntryAbility (RFC 3986 scheme validation + case-insensitive dedupe)
  if (options?.deepLinkSchemes && options.deepLinkSchemes.length > 0) {
    const abilities = Array.isArray(mod["abilities"])
      ? (mod["abilities"] as Array<Record<string, unknown>>)
      : [];
    const entryAbility = abilities.find((a) => a["name"] === "EntryAbility") ?? abilities[0];
    if (entryAbility) {
      const skills = Array.isArray(entryAbility["skills"])
        ? (entryAbility["skills"] as Array<Record<string, unknown>>)
        : [];
      for (const scheme of options.deepLinkSchemes) {
        const cleanScheme = scheme.trim().toLowerCase();
        if (!/^[a-z][a-z0-9+.-]*$/.test(cleanScheme)) {
          throw new Error(`Invalid deep-link URI scheme "${scheme}".`);
        }
        const already = skills.some((s) => {
          const uris = s["uris"];
          return (
            Array.isArray(uris) &&
            uris.some((u) => {
              const existing = (u as Record<string, unknown>)["scheme"];
              return typeof existing === "string" && existing.trim().toLowerCase() === cleanScheme;
            })
          );
        });
        if (!already) {
          skills.push({
            actions: ["ohos.want.action.viewData"],
            uris: [{ scheme: cleanScheme }],
          });
        }
      }
      entryAbility["skills"] = skills;
    }
  }

  writeJson5File(moduleJsonPath, root);
  return {
    moduleJsonPath,
    deviceTypes: [...cfg.deviceTypes],
    permissionsAdded,
    permissionsRemoved,
    totalPermissions: mergedPerms.length,
  };
}

/**
 * Enforces Huawei One-Multi cross-module `deviceTypes` consistency:
 * Every linked HAR (`@ohos-capacitor/runtime` + all autolinked plugin HARs) must declare
 * at least every deviceType configured on the Entry HAP.
 */
export function verifyCrossModuleDeviceTypes(
  cfg: ResolvedOhosConfig,
  runtimeHarDir: string | undefined,
  plugins: readonly DiscoveredOhosPlugin[],
): DeviceTypeCheckResult {
  const checkedModules: string[] = [];
  const issues: DeviceTypeConsistencyIssue[] = [];

  const checkModule = (label: string, moduleJsonPath: string): void => {
    checkedModules.push(label);
    if (!fs.existsSync(moduleJsonPath)) {
      issues.push({
        moduleName: label,
        moduleJsonPath,
        declaredDeviceTypes: [],
        missingDeviceTypes: [...cfg.deviceTypes],
        invalidErrors: ["module.json5 not found"],
      });
      return;
    }
    const parsed = readJson5File<Record<string, unknown>>(moduleJsonPath);
    const mod = (parsed["module"] ?? {}) as Record<string, unknown>;
    const declared = Array.isArray(mod["deviceTypes"])
      ? (mod["deviceTypes"] as unknown[]).filter((x): x is string => typeof x === "string")
      : [];
    const dtCheck = validateDeviceTypes(declared);
    const declaredSet = new Set(declared);
    const missing = cfg.deviceTypes.filter((dt) => !declaredSet.has(dt));
    if (missing.length > 0 || !dtCheck.ok) {
      issues.push({
        moduleName: label,
        moduleJsonPath,
        declaredDeviceTypes: declared,
        missingDeviceTypes: missing,
        invalidErrors: dtCheck.errors,
      });
    }
  };

  checkModule("entry", path.join(cfg.ohosDir, "entry", "src", "main", "module.json5"));
  if (runtimeHarDir) {
    checkModule(
      "@ohos-capacitor/runtime",
      path.join(runtimeHarDir, "src", "main", "module.json5"),
    );
  }
  for (const p of plugins) {
    if (p.source === "local" || !p.harDirAbs) continue;
    checkModule(p.ohpmPackageName, path.join(p.harDirAbs, "src", "main", "module.json5"));
  }

  return {
    ok: issues.length === 0,
    expectedDeviceTypes: [...cfg.deviceTypes],
    checkedModules,
    issues,
  };
}
