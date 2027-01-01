import crypto from "node:crypto";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  DEFAULT_OHOS_DEVICE_TYPES,
  validateDeviceTypes,
  type CapacitorOhosConfig,
  type OhosDeviceType,
  type OhosPlatformConfig,
  type OhosServerConfig,
  type OhosSigningConfig,
} from "@ohos-capacitor/types";

export interface ResolvedOhosConfig {
  rootDir: string;
  configPath?: string;
  appId: string;
  appName: string;
  webDir: string;
  webDirAbs: string;
  ohosPath: string;
  ohosDir: string;
  bundleName: string;
  deviceTypes: OhosDeviceType[];
  targetSdkVersion: string;
  compileSdkVersion: string;
  compatibleSdkVersion: string;
  runtimeOS: "HarmonyOS" | "OpenHarmony";
  scheme: string;
  hostname: string;
  webContentsDebuggingEnabled: boolean;
  keyboardAvoidMode: "resize" | "overlays";
  server: OhosServerConfig;
  plugins: Record<string, Record<string, unknown>>;
  signingConfigs: Record<string, OhosSigningConfig>;
  pluginAliases: Record<string, string>;
  raw: CapacitorOhosConfig;
}

const CONFIG_CANDIDATES = [
  "capacitor.config.ts",
  "capacitor.config.mts",
  "capacitor.config.mjs",
  "capacitor.config.js",
  "capacitor.config.cjs",
  "capacitor.config.json",
] as const;

const BUNDLE_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;
const SENSITIVE_KEY_RE =
  /(?:password|passwd|secret|token|apikey|api_key|privatekey|private_key|passphrase|credential|clientsecret|client_secret|authheader|authorization)/i;

function assertSubpathInside(baseDir: string, candidateAbs: string, label: string): void {
  const rel = path.relative(baseDir, candidateAbs);
  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Invalid ${label}: "${candidateAbs}" must be a subdirectory inside "${baseDir}".`);
  }
  // If candidate exists on disk, also enforce canonical realpath containment (blocks symlink escapes)
  if (fs.existsSync(baseDir) && fs.existsSync(candidateAbs)) {
    const realBase = fs.realpathSync(baseDir);
    const realCandidate = fs.realpathSync(candidateAbs);
    const realRel = path.relative(realBase, realCandidate);
    if (realRel === "" || realRel.startsWith("..") || path.isAbsolute(realRel)) {
      throw new Error(
        `Security error: ${label} "${candidateAbs}" resolves outside project root "${realBase}".`,
      );
    }
  }
}

function assertDisjointPaths(pathA: string, pathB: string, labelA: string, labelB: string): void {
  const normA = fs.existsSync(pathA) ? fs.realpathSync(pathA) : path.resolve(pathA);
  const normB = fs.existsSync(pathB) ? fs.realpathSync(pathB) : path.resolve(pathB);
  const relAB = path.relative(normA, normB);
  const relBA = path.relative(normB, normA);
  if (
    relAB === "" ||
    (!relAB.startsWith("..") && !path.isAbsolute(relAB)) ||
    (!relBA.startsWith("..") && !path.isAbsolute(relBA))
  ) {
    throw new Error(`Invalid configuration: ${labelA} and ${labelB} must not overlap.`);
  }
}

function stripTypeOnlyImports(tsSource: string): string {
  // Strictly single-line / bounded regex so semicolon-less `import type` never eats the next statement
  return tsSource.replace(/^\s*import\s+type\s+[^\r\n;]+;?[ \t]*$/gm, "");
}

async function importTsOrJsConfig(filePath: string): Promise<unknown> {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".json") {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
  }
  if (ext === ".js" || ext === ".mjs" || ext === ".cjs") {
    const url = `${pathToFileURL(filePath).href}?t=${Date.now()}`;
    const mod = (await import(url)) as Record<string, unknown>;
    return mod["default"] ?? mod;
  }

  // .ts / .mts config: strip TypeScript types and execute in project directory so relative imports work
  const rawTs = fs.readFileSync(filePath, "utf8");
  const sanitizedTs = stripTypeOnlyImports(rawTs);
  const modAny = Module as unknown as {
    stripTypeScriptTypes?: (code: string, opts?: { mode?: string }) => string;
  };
  let jsCode: string;
  if (typeof modAny.stripTypeScriptTypes === "function") {
    jsCode = modAny.stripTypeScriptTypes(sanitizedTs, { mode: "strip" });
  } else {
    jsCode = sanitizedTs
      .replace(/:\s*Capacitor[A-Za-z0-9_<>|&\s]*(?=\s*=)/g, "")
      .replace(/\s+as\s+[A-Za-z0-9_.<>|&]+/g, "");
  }

  const tmpName = `.ohos-cap-cfg.${process.pid}.${crypto.randomBytes(6).toString("hex")}.mjs`;
  const tmpFile = path.join(path.dirname(filePath), tmpName);
  try {
    fs.writeFileSync(tmpFile, jsCode, "utf8");
    const mod = (await import(`${pathToFileURL(tmpFile).href}?t=${Date.now()}`)) as Record<
      string,
      unknown
    >;
    return mod["default"] ?? mod;
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
}

function readPackageJsonFallback(rootDir: string): Partial<CapacitorOhosConfig> {
  const pkgPath = path.join(rootDir, "package.json");
  if (!fs.existsSync(pkgPath)) {
    return {};
  }
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as Record<string, unknown>;
    const rawName = typeof pkg["name"] === "string" ? pkg["name"] : "app";
    const cleanSlug =
      rawName.replace(/^@[^/]+\//, "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "app";
    return {
      appId: `com.example.${cleanSlug}`,
      appName: rawName,
      webDir: "dist",
    };
  } catch {
    return {};
  }
}

export function resolveConfigObject(
  rootDir: string,
  rawInput: Partial<CapacitorOhosConfig>,
  configPath?: string,
): ResolvedOhosConfig {
  const resolvedRoot = path.resolve(rootDir);
  const fallback = readPackageJsonFallback(resolvedRoot);
  const appId =
    typeof rawInput.appId === "string" && rawInput.appId.trim().length > 0
      ? rawInput.appId.trim()
      : (fallback.appId ?? "com.example.app");
  const appName =
    typeof rawInput.appName === "string" && rawInput.appName.trim().length > 0
      ? rawInput.appName.trim()
      : (fallback.appName ?? "OhosCapacitorApp");
  const webDir =
    typeof rawInput.webDir === "string" && rawInput.webDir.trim().length > 0
      ? rawInput.webDir.trim()
      : (fallback.webDir ?? "dist");

  const ohos: OhosPlatformConfig = rawInput.ohos ?? {};
  const server: OhosServerConfig = rawInput.server ?? {};
  const ohosPath =
    typeof ohos.path === "string" && ohos.path.trim().length > 0 ? ohos.path.trim() : "ohos";
  const ohosDir = path.resolve(resolvedRoot, ohosPath);
  assertSubpathInside(resolvedRoot, ohosDir, "ohos.path");

  const webDirAbs = path.resolve(resolvedRoot, webDir);
  assertSubpathInside(resolvedRoot, webDirAbs, "webDir");
  assertDisjointPaths(webDirAbs, ohosDir, "webDir", "ohos.path");

  const bundleName =
    typeof ohos.bundleName === "string" && ohos.bundleName.trim().length > 0
      ? ohos.bundleName.trim()
      : appId;
  if (!BUNDLE_NAME_RE.test(bundleName)) {
    throw new Error(
      `Invalid bundleName/appId "${bundleName}". Expected reverse-domain identifier like "com.example.app".`,
    );
  }

  const deviceTypes: OhosDeviceType[] =
    Array.isArray(ohos.deviceTypes) && ohos.deviceTypes.length > 0
      ? [...ohos.deviceTypes]
      : [...DEFAULT_OHOS_DEVICE_TYPES];
  const dtCheck = validateDeviceTypes(deviceTypes);
  if (!dtCheck.ok) {
    throw new Error(`Invalid ohos.deviceTypes: ${dtCheck.errors.join("; ")}`);
  }

  const targetSdkVersion = ohos.targetSdkVersion ?? ohos.compileSdkVersion ?? "6.0.0(20)";
  const scheme = (ohos.scheme ?? server.ohosScheme ?? "capacitor").toLowerCase();
  const hostname = (server.hostname ?? "localhost").toLowerCase();
  const keyboardAvoidMode = ohos.keyboardAvoidMode === "overlays" ? "overlays" : "resize";
  const rawRuntimeOS = (ohos as Record<string, unknown>)["runtimeOS"];
  const runtimeOS: "HarmonyOS" | "OpenHarmony" =
    rawRuntimeOS === "OpenHarmony" ? "OpenHarmony" : "HarmonyOS";

  const normalizedRaw: CapacitorOhosConfig = {
    appId,
    appName,
    webDir,
    server,
    plugins: rawInput.plugins ?? {},
    ohos,
  };

  return {
    rootDir: resolvedRoot,
    configPath,
    appId,
    appName,
    webDir,
    webDirAbs,
    ohosPath,
    ohosDir,
    bundleName,
    deviceTypes,
    targetSdkVersion,
    compileSdkVersion: targetSdkVersion,
    compatibleSdkVersion: ohos.compatibleSdkVersion ?? "5.0.0(12)",
    runtimeOS,
    scheme,
    hostname,
    webContentsDebuggingEnabled: ohos.webContentsDebuggingEnabled ?? false,
    keyboardAvoidMode,
    server,
    plugins: rawInput.plugins ?? {},
    signingConfigs: ohos.signingConfigs ?? {},
    pluginAliases: ohos.pluginAliases ?? {},
    raw: normalizedRaw,
  };
}

export async function loadCapacitorConfig(projectRoot: string): Promise<ResolvedOhosConfig> {
  const resolvedRoot = path.resolve(projectRoot);
  for (const name of CONFIG_CANDIDATES) {
    const candidate = path.join(resolvedRoot, name);
    if (fs.existsSync(candidate)) {
      const loaded = await importTsOrJsConfig(candidate);
      if (!loaded || typeof loaded !== "object" || Array.isArray(loaded)) {
        throw new Error(`Capacitor config "${candidate}" must export a plain config object.`);
      }
      return resolveConfigObject(resolvedRoot, loaded as Partial<CapacitorOhosConfig>, candidate);
    }
  }
  return resolveConfigObject(resolvedRoot, {}, undefined);
}

function redactSensitiveObject(value: unknown, depth: number = 0): unknown {
  if (depth > 16 || value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveObject(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        continue;
      }
      out[k] = redactSensitiveObject(v, depth + 1);
    }
    return out;
  }
  return value;
}

function sanitizeServerUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    // Strip embedded credentials (userinfo)
    parsed.username = "";
    parsed.password = "";
    // Strip sensitive query parameters (e.g. ?token=...&api_key=...)
    for (const key of [...parsed.searchParams.keys()]) {
      if (SENSITIVE_KEY_RE.test(key)) {
        parsed.searchParams.delete(key);
      }
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

/**
 * Produces a strictly sanitized config payload safe to bundle inside
 * `ohos/entry/src/main/resources/rawfile/capacitor.config.json`.
 *
 * Security rules:
 * - NEVER include signing secrets (`signingConfigs`, passwords, certificates)
 * - Recursively redact sensitive keys inside `plugins`
 * - Strip URL userinfo & sensitive query parameters from `server.url`
 */
export function sanitizeConfigForRawfile(cfg: ResolvedOhosConfig): Record<string, unknown> {
  const safeServer: Record<string, unknown> = {
    hostname: cfg.hostname,
    ohosScheme: cfg.scheme,
  };
  if (typeof cfg.server.url === "string" && cfg.server.url.length > 0) {
    safeServer["url"] = sanitizeServerUrl(cfg.server.url);
  }
  if (Array.isArray(cfg.server.allowNavigation) && cfg.server.allowNavigation.length > 0) {
    safeServer["allowNavigation"] = cfg.server.allowNavigation;
  }
  if (typeof cfg.server.errorPath === "string" && cfg.server.errorPath.length > 0) {
    safeServer["errorPath"] = cfg.server.errorPath;
  }
  if (typeof cfg.server.cleartext === "boolean") {
    safeServer["cleartext"] = cfg.server.cleartext;
  }

  return {
    appId: cfg.bundleName,
    appName: cfg.appName,
    webDir: cfg.webDir,
    server: safeServer,
    plugins: redactSensitiveObject(cfg.plugins) as Record<string, unknown>,
    ohos: {
      scheme: cfg.scheme,
      webContentsDebuggingEnabled: cfg.webContentsDebuggingEnabled,
      keyboardAvoidMode: cfg.keyboardAvoidMode,
    },
  };
}
