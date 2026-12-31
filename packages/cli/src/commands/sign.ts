import fs from "node:fs";
import path from "node:path";
import { loadCapacitorConfig, type ResolvedOhosConfig } from "../config.js";
import { readJson5File, writeJson5File } from "../json5-utils.js";

export interface SigningMaterial {
  certpath: string;
  keyAlias: string;
  keyPassword: string;
  profile: string;
  signAlg: string;
  storeFile: string;
  storePassword: string;
}

export interface SigningConfigEntry {
  name: string;
  type: "HarmonyOS" | "OpenHarmony";
  material: SigningMaterial;
}

export interface SignCommandOptions {
  /** Only inspect & validate existing signingConfigs without modifying files */
  check?: boolean;
  /** Remove signingConfigs from ohos/build-profile.json5 (useful before committing) */
  clear?: boolean;
  /** Read signing material from OHOS_SIGN_* environment variables */
  fromEnv?: boolean;
  /** Environment map override (primarily for deterministic testing) */
  env?: NodeJS.ProcessEnv;
  /** Signing config name (default: "default") */
  name?: string;
  /** Target product name in build-profile.json5 (default: "default") */
  product?: string;
  /** Signing platform type (default: "HarmonyOS") */
  type?: "HarmonyOS" | "OpenHarmony";
  certpath?: string;
  profile?: string;
  storeFile?: string;
  keyAlias?: string;
  keyPassword?: string;
  storePassword?: string;
  signAlg?: string;
  /** Skip checking whether certificate/profile/keystore files exist on disk */
  skipFileCheck?: boolean;
}

export interface SignCommandResult {
  config: ResolvedOhosConfig;
  buildProfilePath: string;
  mode: "check" | "clear" | "configure";
  valid: boolean;
  signingConfigCount: number;
  configuredName?: string;
  issues: string[];
}

function validateFileRef(
  label: string,
  filePath: string,
  expectedExt: string,
  baseDir: string,
  skipFileCheck: boolean,
  issues: string[],
): string {
  const trimmed = filePath.trim();
  if (!trimmed) {
    issues.push(`Missing required signing field: ${label}`);
    return "";
  }
  const resolved = path.isAbsolute(trimmed) ? path.normalize(trimmed) : path.resolve(baseDir, trimmed);
  if (!resolved.toLowerCase().endsWith(expectedExt)) {
    issues.push(`Invalid ${label} "${trimmed}": expected a ${expectedExt} file.`);
  }
  if (!skipFileCheck && !fs.existsSync(resolved)) {
    issues.push(`Signing file for ${label} does not exist: ${resolved}`);
  }
  return resolved.replace(/\\/g, "/");
}

function readSigningFromEnv(env: NodeJS.ProcessEnv): Partial<SignCommandOptions> {
  const rawType = env["OHOS_SIGN_TYPE"]?.trim();
  return {
    name: env["OHOS_SIGN_NAME"]?.trim() || undefined,
    type: rawType === "OpenHarmony" ? "OpenHarmony" : rawType === "HarmonyOS" ? "HarmonyOS" : undefined,
    certpath: env["OHOS_SIGN_CERTPATH"]?.trim(),
    profile: env["OHOS_SIGN_PROFILE"]?.trim(),
    storeFile: env["OHOS_SIGN_STOREFILE"]?.trim(),
    keyAlias: env["OHOS_SIGN_KEYALIAS"]?.trim(),
    keyPassword: env["OHOS_SIGN_KEYPASSWORD"],
    storePassword: env["OHOS_SIGN_STOREPASSWORD"],
    signAlg: env["OHOS_SIGN_ALG"]?.trim() || undefined,
  };
}

/**
 * Inspect, configure, or clear OpenHarmony / HarmonyOS Stage Model signingConfigs
 * inside `ohos/build-profile.json5`.
 *
 * Supports CI secret-free injection via `OHOS_SIGN_*` environment variables (`fromEnv: true`).
 */
export async function cmdSign(
  projectRoot: string,
  options: SignCommandOptions = {},
): Promise<SignCommandResult> {
  const cfg = await loadCapacitorConfig(projectRoot);
  const buildProfilePath = path.join(cfg.ohosDir, "build-profile.json5");
  if (!fs.existsSync(buildProfilePath)) {
    throw new Error(
      `build-profile.json5 not found at "${buildProfilePath}". Run \`ohos-cap add\` first.`,
    );
  }

  const profile = readJson5File<Record<string, unknown>>(buildProfilePath);
  const appObj = (profile["app"] ?? {}) as Record<string, unknown>;
  profile["app"] = appObj;
  const existingConfigs = Array.isArray(appObj["signingConfigs"])
    ? (appObj["signingConfigs"] as SigningConfigEntry[])
    : [];
  const products = Array.isArray(appObj["products"])
    ? (appObj["products"] as Array<Record<string, unknown>>)
    : [];

  if (options.clear) {
    appObj["signingConfigs"] = [];
    writeJson5File(buildProfilePath, profile);
    return {
      config: cfg,
      buildProfilePath,
      mode: "clear",
      valid: true,
      signingConfigCount: 0,
      issues: [],
    };
  }

  if (options.check) {
    const issues: string[] = [];
    if (existingConfigs.length === 0) {
      issues.push("No signingConfigs found in ohos/build-profile.json5.");
    }
    const configNames = new Set<string>();
    for (const entry of existingConfigs) {
      if (!entry || typeof entry !== "object") {
        issues.push("Malformed signingConfig entry (expected object).");
        continue;
      }
      const name = typeof entry.name === "string" ? entry.name.trim() : "";
      if (!name) {
        issues.push("A signingConfig entry is missing its \"name\" field.");
      } else {
        configNames.add(name);
      }
      const mat = entry.material;
      if (!mat || typeof mat !== "object") {
        issues.push(`signingConfig "${name || "<unnamed>"}" is missing "material".`);
        continue;
      }
      validateFileRef("certpath", mat.certpath ?? "", ".cer", cfg.ohosDir, Boolean(options.skipFileCheck), issues);
      validateFileRef("profile", mat.profile ?? "", ".p7b", cfg.ohosDir, Boolean(options.skipFileCheck), issues);
      validateFileRef("storeFile", mat.storeFile ?? "", ".p12", cfg.ohosDir, Boolean(options.skipFileCheck), issues);
      if (!mat.keyAlias?.trim()) issues.push(`signingConfig "${name}" is missing material.keyAlias.`);
      if (!mat.storePassword) issues.push(`signingConfig "${name}" is missing material.storePassword.`);
      if (!mat.keyPassword) issues.push(`signingConfig "${name}" is missing material.keyPassword.`);
    }

    const targetProduct = options.product?.trim() || "default";
    const prod = products.find((p) => p["name"] === targetProduct);
    if (!prod) {
      issues.push(`Product "${targetProduct}" not found in ohos/build-profile.json5.`);
    } else {
      const linked = typeof prod["signingConfig"] === "string" ? prod["signingConfig"] : "";
      if (linked && existingConfigs.length > 0 && !configNames.has(linked)) {
        issues.push(`Product "${targetProduct}" references signingConfig "${linked}", which is not defined.`);
      }
    }

    return {
      config: cfg,
      buildProfilePath,
      mode: "check",
      valid: issues.length === 0,
      signingConfigCount: existingConfigs.length,
      issues,
    };
  }

  const envMerged = options.fromEnv ? readSigningFromEnv(options.env ?? process.env) : {};
  const name = (options.name ?? envMerged.name ?? "default").trim();
  const product = (options.product ?? "default").trim();
  const type: "HarmonyOS" | "OpenHarmony" = options.type ?? envMerged.type ?? "HarmonyOS";
  const signAlg = (options.signAlg ?? envMerged.signAlg ?? "SHA256withECDSA").trim();
  const keyAlias = (options.keyAlias ?? envMerged.keyAlias ?? "").trim();
  const keyPassword = options.keyPassword ?? envMerged.keyPassword ?? "";
  const storePassword = options.storePassword ?? envMerged.storePassword ?? "";
  const rawCert = options.certpath ?? envMerged.certpath ?? "";
  const rawProfile = options.profile ?? envMerged.profile ?? "";
  const rawStore = options.storeFile ?? envMerged.storeFile ?? "";

  const issues: string[] = [];
  if (!/^[A-Za-z0-9._-]+$/.test(name)) {
    issues.push(`Invalid signingConfig name "${name}".`);
  }
  const certpath = validateFileRef("certpath", rawCert, ".cer", projectRoot, Boolean(options.skipFileCheck), issues);
  const profilePath = validateFileRef("profile", rawProfile, ".p7b", projectRoot, Boolean(options.skipFileCheck), issues);
  const storeFile = validateFileRef("storeFile", rawStore, ".p12", projectRoot, Boolean(options.skipFileCheck), issues);
  if (!keyAlias) issues.push("Missing required signing field: keyAlias (--alias or OHOS_SIGN_KEYALIAS).");
  if (!storePassword) issues.push("Missing required signing field: storePassword (--store-password or OHOS_SIGN_STOREPASSWORD).");
  if (!keyPassword) issues.push("Missing required signing field: keyPassword (--key-password or OHOS_SIGN_KEYPASSWORD).");

  if (issues.length > 0) {
    throw new Error(`Invalid signing configuration:\n  - ${issues.join("\n  - ")}`);
  }

  const entry: SigningConfigEntry = {
    name,
    type,
    material: {
      certpath,
      keyAlias,
      keyPassword,
      profile: profilePath,
      signAlg,
      storeFile,
      storePassword,
    },
  };

  const nextConfigs = existingConfigs.filter((c) => c?.name !== name);
  nextConfigs.push(entry);
  appObj["signingConfigs"] = nextConfigs;

  const prod = products.find((p) => p["name"] === product);
  if (prod) {
    prod["signingConfig"] = name;
  }

  writeJson5File(buildProfilePath, profile);

  return {
    config: cfg,
    buildProfilePath,
    mode: "configure",
    valid: true,
    signingConfigCount: nextConfigs.length,
    configuredName: name,
    issues: [],
  };
}
