import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AgcProvisioningClient } from "../agc-client.js";
import { loadCapacitorConfig, type ResolvedOhosConfig } from "../config.js";
import { readJson5File, writeJson5File } from "../json5-utils.js";
import { detectOhosToolchain } from "../toolchain.js";
import { buildToolchainEnv, runProcess } from "./exec-utils.js";
import { parseHdcTargets } from "./run.js";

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

export interface DiscoveredLocalProfile {
  profilePath: string;
  certPath?: string;
  storePath?: string;
  bundleName?: string;
  profileType?: string;
  notAfterIso?: string;
  expired: boolean;
  deviceIds: string[];
  matchesTargetUdid: boolean;
  matchesProjectBundle: boolean;
}

export interface SignCommandOptions {
  /** Only inspect & validate existing signingConfigs without modifying files */
  check?: boolean;
  /** Remove signingConfigs from ohos/build-profile.json5 (useful before committing) */
  clear?: boolean;
  /** Discover connected device UDID and scan ~/.ohos/config/*.p7b profiles */
  discover?: boolean;
  /** Automatic signing: offline OpenHarmony SDK signing or HarmonyOS AGC profile discovery */
  auto?: boolean;
  /** Generate ECC NIST-P-256 keystore (.p12) and certificate signing request (.csr) */
  genKey?: boolean;
  /** Import signingConfigs from an existing DevEco-signed build-profile.json5 */
  importFrom?: string;
  /** Sign an unsigned .hap directly via official SDK hap-sign-tool.jar */
  hapPath?: string;
  /** Output path for --hap signing (default: <name>-signed.hap) */
  outHapPath?: string;
  /** Headless cloud signing via Huawei AppGallery Connect Provisioning API */
  agc?: boolean;
  /** Path to Huawei AGC Service Account private.json (or OHOS_AGC_CREDENTIALS) */
  agcCredentials?: string;
  /** Huawei AGC API Client ID (or OHOS_AGC_CLIENT_ID) */
  agcClientId?: string;
  /** Huawei AGC API Client Secret (or OHOS_AGC_CLIENT_SECRET) */
  agcClientSecret?: string;
  /** Explicit Huawei AGC App ID (skips /api/publish/v2/appid-list lookup) */
  agcAppId?: string;
  /** Override Huawei AGC Connect API base URL (default: https://connect-api.cloud.huawei.com) */
  agcBaseUrl?: string;
  /** Profile type to request from AGC: debug | release (default: debug) */
  agcProfileType?: "debug" | "release";
  /** Explicit 64-char device UDID (auto-queried from hdc if omitted for debug) */
  udid?: string;
  /** Custom device name when registering UDID in AGC */
  deviceName?: string;
  /** Explicit path to an existing .csr file (for headless CI without hap-sign-tool.jar) */
  csrPath?: string;
  /** Target hdc device serial for UDID inspection */
  target?: string;
  /** Override local ~/.ohos/config directory (primarily for tests) */
  ohosConfigDir?: string;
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
  /** Subject DN for --gen-key CSR */
  subject?: string;
  /** Skip checking whether certificate/profile/keystore files exist on disk */
  skipFileCheck?: boolean;
}

export interface SignCommandResult {
  config: ResolvedOhosConfig;
  buildProfilePath: string;
  mode: "check" | "clear" | "configure" | "discover" | "auto" | "gen-key" | "import" | "sign-hap" | "agc";
  valid: boolean;
  signingConfigCount: number;
  configuredName?: string;
  deviceTarget?: string;
  deviceUdid?: string;
  discoveredProfiles?: DiscoveredLocalProfile[];
  generatedFiles?: string[];
  signedHapPath?: string;
  issues: string[];
  notes: string[];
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
 * Extracts the embedded JSON provisioning profile payload from a PKCS#7 `.p7b` buffer.
 * Pure read-only inspection (works offline even without Java/SDK installed).
 */
export function parseP7bProfilePayload(buf: Buffer): Record<string, unknown> | null {
  const text = buf.toString("latin1");
  const marker = '"version-name"';
  const markerIdx = text.indexOf(marker);
  if (markerIdx < 0) {
    return null;
  }
  const start = text.lastIndexOf("{", markerIdx);
  if (start < 0) {
    return null;
  }
  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i]!;
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        const jsonSlice = text.slice(start, i + 1);
        try {
          return JSON.parse(jsonSlice) as Record<string, unknown>;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export function scanLocalOhosProfiles(
  configDir: string,
  projectBundleName: string,
  targetUdid?: string,
): DiscoveredLocalProfile[] {
  if (!fs.existsSync(configDir)) {
    return [];
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const results: DiscoveredLocalProfile[] = [];
  const entries = fs.readdirSync(configDir, { withFileTypes: true });
  for (const e of entries) {
    if (!e.isFile() || !e.name.toLowerCase().endsWith(".p7b")) {
      continue;
    }
    const p7bPath = path.join(configDir, e.name);
    const stem = p7bPath.slice(0, -4);
    const cerCandidate = `${stem}.cer`;
    const p12Candidate = `${stem}.p12`;
    let payload: Record<string, unknown> | null = null;
    try {
      payload = parseP7bProfilePayload(fs.readFileSync(p7bPath));
    } catch {
      payload = null;
    }
    const bundleInfo = (payload?.["bundle-info"] ?? {}) as Record<string, unknown>;
    const debugInfo = (payload?.["debug-info"] ?? {}) as Record<string, unknown>;
    const validity = (payload?.["validity"] ?? {}) as Record<string, unknown>;
    const bundleName = typeof bundleInfo["bundle-name"] === "string" ? bundleInfo["bundle-name"] : undefined;
    const profileType = typeof payload?.["type"] === "string" ? payload["type"] : undefined;
    const notAfter = typeof validity["not-after"] === "number" ? validity["not-after"] : undefined;
    const deviceIds = Array.isArray(debugInfo["device-ids"])
      ? debugInfo["device-ids"].filter((x): x is string => typeof x === "string")
      : [];
    results.push({
      profilePath: p7bPath.replace(/\\/g, "/"),
      certPath: fs.existsSync(cerCandidate) ? cerCandidate.replace(/\\/g, "/") : undefined,
      storePath: fs.existsSync(p12Candidate) ? p12Candidate.replace(/\\/g, "/") : undefined,
      bundleName,
      profileType,
      notAfterIso: notAfter ? new Date(notAfter * 1000).toISOString().slice(0, 10) : undefined,
      expired: notAfter !== undefined ? notAfter < nowSec : false,
      deviceIds,
      matchesTargetUdid: Boolean(targetUdid && deviceIds.includes(targetUdid)),
      matchesProjectBundle: bundleName === projectBundleName,
    });
  }
  return results.sort((a, b) => Number(b.matchesProjectBundle) - Number(a.matchesProjectBundle));
}

async function queryConnectedDeviceUdid(
  preferredTarget?: string,
): Promise<{ target?: string; udid?: string }> {
  const toolchain = detectOhosToolchain();
  if (!toolchain.hdcBin) {
    return {};
  }
  const env = buildToolchainEnv(toolchain);
  try {
    const listRes = await runProcess(toolchain.hdcBin, ["list", "targets"], {
      cwd: process.cwd(),
      env,
    });
    if (listRes.exitCode !== 0) {
      return {};
    }
    const targets = parseHdcTargets(listRes.stdout);
    const chosen = preferredTarget
      ? targets.find((t) => t === preferredTarget) ?? preferredTarget
      : targets.find((t) => !t.startsWith("127.0.0.1:") && !t.startsWith("localhost:")) ?? targets[0];
    if (!chosen) {
      return {};
    }
    const udidRes = await runProcess(toolchain.hdcBin, ["-t", chosen, "shell", "bm", "get", "-u"], {
      cwd: process.cwd(),
      env,
    });
    const combined = `${udidRes.stdout}\n${udidRes.stderr}`;
    const match = /\b([A-Fa-f0-9]{64})\b/.exec(combined);
    return { target: chosen, udid: match ? match[1]!.toUpperCase() : undefined };
  } catch {
    return {};
  }
}

function ensureSigningGitignore(ohosDir: string): void {
  const gitignorePath = path.join(ohosDir, ".gitignore");
  const entry = ".signing/";
  if (fs.existsSync(gitignorePath)) {
    const content = fs.readFileSync(gitignorePath, "utf8");
    if (!content.split(/\r?\n/).some((l) => l.trim() === entry)) {
      fs.appendFileSync(gitignorePath, `\n${entry}\n`, "utf8");
    }
  } else {
    fs.writeFileSync(gitignorePath, `${entry}\n`, "utf8");
  }
}

/**
 * Inspect, discover, auto-sign, generate keys, import signingConfigs, sign HAPs,
 * or configure OpenHarmony / HarmonyOS Stage Model signing inside `ohos/build-profile.json5`.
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

  // 1. CLEAR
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
      notes: ["Cleared app.signingConfigs from ohos/build-profile.json5."],
    };
  }

  // 2. DISCOVER connected device UDID + ~/.ohos/config/*.p7b
  if (options.discover) {
    const dev = await queryConnectedDeviceUdid(options.target);
    const configDir = options.ohosConfigDir ?? path.join(os.homedir(), ".ohos", "config");
    const discovered = scanLocalOhosProfiles(configDir, cfg.bundleName, dev.udid);
    const notes: string[] = [];
    if (dev.target && dev.udid) {
      notes.push(`Connected device ${dev.target} UDID: ${dev.udid}`);
    } else if (dev.target) {
      notes.push(`Connected target ${dev.target} (UDID unavailable; may be an emulator).`);
    } else {
      notes.push("No connected hdc device detected.");
    }
    const matching = discovered.filter((p) => p.matchesProjectBundle && !p.expired);
    const udidAuth = discovered.filter((p) => p.matchesTargetUdid && !p.expired);
    if (matching.length > 0) {
      notes.push(`Found ${matching.length} active local profile(s) matching bundleName "${cfg.bundleName}".`);
    } else {
      notes.push(
        `No local .p7b profile matches "${cfg.bundleName}" yet.` +
          (udidAuth.length > 0
            ? ` Found ${udidAuth.length} active profile(s) authorizing this device for other bundleNames (${udidAuth.map((u) => u.bundleName ?? "unknown").join(", ")}).`
            : ""),
      );
    }
    return {
      config: cfg,
      buildProfilePath,
      mode: "discover",
      valid: matching.length > 0,
      signingConfigCount: existingConfigs.length,
      deviceTarget: dev.target,
      deviceUdid: dev.udid,
      discoveredProfiles: discovered,
      issues: [],
      notes,
    };
  }

  // 3. IMPORT signingConfigs from an existing DevEco-signed build-profile.json5
  if (options.importFrom) {
    const srcPath = path.resolve(projectRoot, options.importFrom);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Source build-profile.json5 not found: ${srcPath}`);
    }
    const srcProfile = readJson5File<Record<string, unknown>>(srcPath);
    const srcApp = (srcProfile["app"] ?? {}) as Record<string, unknown>;
    const srcConfigs = Array.isArray(srcApp["signingConfigs"])
      ? (srcApp["signingConfigs"] as SigningConfigEntry[])
      : [];
    if (srcConfigs.length === 0) {
      throw new Error(`No signingConfigs found in "${srcPath}".`);
    }
    const chosen = options.name
      ? srcConfigs.find((c) => c.name === options.name) ?? srcConfigs[0]!
      : srcConfigs[0]!;
    const targetName = options.name?.trim() || chosen.name || "default";
    const imported: SigningConfigEntry = {
      ...chosen,
      name: targetName,
    };
    const nextConfigs = existingConfigs.filter((c) => c?.name !== targetName);
    nextConfigs.push(imported);
    appObj["signingConfigs"] = nextConfigs;
    const prodName = options.product?.trim() || "default";
    const prod = products.find((p) => p["name"] === prodName);
    if (prod) {
      prod["signingConfig"] = targetName;
    }
    writeJson5File(buildProfilePath, profile);
    return {
      config: cfg,
      buildProfilePath,
      mode: "import",
      valid: true,
      signingConfigCount: nextConfigs.length,
      configuredName: targetName,
      issues: [],
      notes: [`Imported signingConfig "${targetName}" from ${srcPath}.`],
    };
  }

  // 4. GEN-KEY: Official SDK hap-sign-tool.jar ECC NIST-P-256 .p12 + .csr generator
  if (options.genKey) {
    const toolchain = detectOhosToolchain();
    if (!toolchain.javaBin || !toolchain.hapSignToolJar) {
      throw new Error("DevEco Studio JDK (java) and hap-sign-tool.jar are required for --gen-key.");
    }
    const signDir = path.join(cfg.ohosDir, ".signing");
    fs.mkdirSync(signDir, { recursive: true });
    ensureSigningGitignore(cfg.ohosDir);
    const alias = (options.keyAlias ?? "debugKey").trim();
    const pwd = options.storePassword ?? options.keyPassword ?? crypto.randomBytes(12).toString("base64url");
    const p12Path = path.join(signDir, `${alias}.p12`);
    const csrPath = path.join(signDir, `${alias}.csr`);
    const subject = options.subject ?? `C=CN,O=OHOSCapacitor,OU=Dev,CN=${cfg.bundleName}`;
    const env = buildToolchainEnv(toolchain);

    const kpRes = await runProcess(
      toolchain.javaBin,
      [
        "-jar",
        toolchain.hapSignToolJar,
        "generate-keypair",
        "-keyAlias",
        alias,
        "-keyPwd",
        pwd,
        "-keyAlg",
        "ECC",
        "-keySize",
        "NIST-P-256",
        "-keystoreFile",
        p12Path,
        "-keystorePwd",
        pwd,
      ],
      { cwd: signDir, env },
    );
    if (kpRes.exitCode !== 0) {
      throw new Error(`hap-sign-tool generate-keypair failed: ${kpRes.stderr || kpRes.stdout}`);
    }

    const csrRes = await runProcess(
      toolchain.javaBin,
      [
        "-jar",
        toolchain.hapSignToolJar,
        "generate-csr",
        "-keyAlias",
        alias,
        "-keyPwd",
        pwd,
        "-subject",
        subject,
        "-signAlg",
        "SHA256withECDSA",
        "-keystoreFile",
        p12Path,
        "-keystorePwd",
        pwd,
        "-outFile",
        csrPath,
      ],
      { cwd: signDir, env },
    );
    if (csrRes.exitCode !== 0) {
      throw new Error(`hap-sign-tool generate-csr failed: ${csrRes.stderr || csrRes.stdout}`);
    }

    const dev = await queryConnectedDeviceUdid(options.target);
    const notes = [
      `Generated ECC NIST-P-256 keystore: ${p12Path}`,
      `Generated CSR for Huawei AGC upload: ${csrPath}`,
      "Added ohos/.signing/ to ohos/.gitignore so keys are never committed.",
    ];
    if (dev.udid) {
      notes.push(`Connected device UDID (register in AGC Devices): ${dev.udid}`);
    }
    return {
      config: cfg,
      buildProfilePath,
      mode: "gen-key",
      valid: true,
      signingConfigCount: existingConfigs.length,
      deviceTarget: dev.target,
      deviceUdid: dev.udid,
      generatedFiles: [p12Path, csrPath],
      issues: [],
      notes,
    };
  }

  // 5. AUTO: Offline OpenHarmony SDK signing OR HarmonyOS AGC guided auto-discovery
  if (options.auto) {
    const targetType: "HarmonyOS" | "OpenHarmony" = options.type ?? "OpenHarmony";
    const dev = await queryConnectedDeviceUdid(options.target);
    const configDir = options.ohosConfigDir ?? path.join(os.homedir(), ".ohos", "config");
    const discovered = scanLocalOhosProfiles(configDir, cfg.bundleName, dev.udid);

    if (targetType === "OpenHarmony") {
      const toolchain = detectOhosToolchain();
      if (!toolchain.javaBin || !toolchain.hapSignToolJar || !toolchain.signLibDir) {
        throw new Error(
          "DevEco Studio SDK hap-sign-tool.jar and OpenHarmony signing templates are required for --auto --type OpenHarmony.",
        );
      }
      const sdkP12 = path.join(toolchain.signLibDir, "OpenHarmony.p12");
      const sdkProfileCert = path.join(toolchain.signLibDir, "OpenHarmonyProfileDebug.pem");
      const sdkTemplate = path.join(toolchain.signLibDir, "UnsgnedDebugProfileTemplate.json");
      if (!fs.existsSync(sdkP12) || !fs.existsSync(sdkProfileCert) || !fs.existsSync(sdkTemplate)) {
        throw new Error(`OpenHarmony SDK default signing assets missing under "${toolchain.signLibDir}".`);
      }

      const signDir = path.join(cfg.ohosDir, ".signing");
      fs.mkdirSync(signDir, { recursive: true });
      ensureSigningGitignore(cfg.ohosDir);

      const unsignedJsonPath = path.join(signDir, "debug-profile-unsigned.json");
      const signedP7bPath = path.join(signDir, "debug-profile.p7b");
      const templateObj = JSON.parse(fs.readFileSync(sdkTemplate, "utf8")) as Record<string, unknown>;
      const nowSec = Math.floor(Date.now() / 1000);
      templateObj["uuid"] = crypto.randomUUID();
      templateObj["validity"] = {
        "not-before": nowSec - 3600,
        "not-after": nowSec + 365 * 24 * 3600,
      };
      const bundleInfo = (templateObj["bundle-info"] ?? {}) as Record<string, unknown>;
      bundleInfo["bundle-name"] = cfg.bundleName;
      templateObj["bundle-info"] = bundleInfo;
      if (dev.udid) {
        const debugInfo = (templateObj["debug-info"] ?? {}) as Record<string, unknown>;
        const existingUdids = Array.isArray(debugInfo["device-ids"]) ? (debugInfo["device-ids"] as string[]) : [];
        if (!existingUdids.includes(dev.udid)) {
          existingUdids.unshift(dev.udid);
        }
        debugInfo["device-ids"] = existingUdids;
        templateObj["debug-info"] = debugInfo;
      }
      fs.writeFileSync(unsignedJsonPath, `${JSON.stringify(templateObj, null, 2)}\n`, "utf8");

      const env = buildToolchainEnv(toolchain);
      const signProfRes = await runProcess(
        toolchain.javaBin,
        [
          "-jar",
          toolchain.hapSignToolJar,
          "sign-profile",
          "-mode",
          "localSign",
          "-keyAlias",
          "openharmony application profile debug",
          "-keyPwd",
          "123456",
          "-profileCertFile",
          sdkProfileCert,
          "-inFile",
          unsignedJsonPath,
          "-signAlg",
          "SHA256withECDSA",
          "-keystoreFile",
          sdkP12,
          "-keystorePwd",
          "123456",
          "-outFile",
          signedP7bPath,
        ],
        { cwd: signDir, env },
      );
      if (signProfRes.exitCode !== 0) {
        throw new Error(`hap-sign-tool sign-profile failed: ${signProfRes.stderr || signProfRes.stdout}`);
      }

      const appCertPath = path.join(signDir, "debug-app.cer");
      const devCertPem = typeof bundleInfo["development-certificate"] === "string"
        ? bundleInfo["development-certificate"]
        : "";
      if (devCertPem) {
        fs.writeFileSync(appCertPath, devCertPem, "utf8");
      }

      const cfgName = options.name?.trim() || "default";
      const entry: SigningConfigEntry = {
        name: cfgName,
        type: "OpenHarmony",
        material: {
          certpath: appCertPath.replace(/\\/g, "/"),
          keyAlias: "openharmony application release",
          keyPassword: "123456",
          profile: signedP7bPath.replace(/\\/g, "/"),
          signAlg: "SHA256withECDSA",
          storeFile: sdkP12.replace(/\\/g, "/"),
          storePassword: "123456",
        },
      };
      const nextConfigs = existingConfigs.filter((c) => c?.name !== cfgName);
      nextConfigs.push(entry);
      appObj["signingConfigs"] = nextConfigs;
      const prod = products.find((p) => p["name"] === (options.product?.trim() || "default"));
      if (prod) {
        prod["signingConfig"] = cfgName;
      }
      writeJson5File(buildProfilePath, profile);

      return {
        config: cfg,
        buildProfilePath,
        mode: "auto",
        valid: true,
        signingConfigCount: nextConfigs.length,
        configuredName: cfgName,
        deviceTarget: dev.target,
        deviceUdid: dev.udid,
        generatedFiles: [signedP7bPath, appCertPath],
        issues: [],
        notes: [
          `Auto-signed OpenHarmony debug profile for "${cfg.bundleName}" using official SDK hap-sign-tool.jar.`,
          "Note: Commercial HarmonyOS NEXT devices (MatePad/Mate phones) enforce Huawei AGC CA trust; use --type HarmonyOS or DevEco Studio Automatically generate signature for commercial HarmonyOS devices.",
        ],
      };
    }

    // HarmonyOS commercial device discovery report
    const exact = discovered.find((p) => p.matchesProjectBundle && !p.expired);
    const notes: string[] = [];
    const issues: string[] = [];
    if (dev.target && dev.udid) {
      notes.push(`Connected HarmonyOS device ${dev.target} UDID: ${dev.udid}`);
    }
    if (exact) {
      notes.push(`Found Huawei AGC profile for "${cfg.bundleName}": ${exact.profilePath}`);
      notes.push(
        "Import its project signingConfigs via `ohos-cap sign --import-from <signed-project/build-profile.json5>` or pass --cert/--profile/--store/--alias/--key-password/--store-password.",
      );
    } else {
      issues.push(
        `No Huawei AGC .p7b profile found for bundleName "${cfg.bundleName}" in ${configDir}.`,
      );
      notes.push(
        "Commercial HarmonyOS devices verify Huawei AGC CA-signed .p7b profiles bound to (UDID + bundleName).",
      );
      notes.push(
        "Option 1 (Fastest, 3s): Run `ohos-cap open` -> DevEco Studio Project Structure -> Signing Configs -> Automatically generate signature.",
      );
      notes.push(
        "Option 2 (Headless CI): Run `ohos-cap sign --gen-key`, upload .csr + UDID to Huawei AGC Console, download .cer/.p7b, then run `ohos-cap sign --env`.",
      );
    }
    return {
      config: cfg,
      buildProfilePath,
      mode: "auto",
      valid: false,
      signingConfigCount: existingConfigs.length,
      deviceTarget: dev.target,
      deviceUdid: dev.udid,
      discoveredProfiles: discovered,
      issues,
      notes,
    };
  }

  // 6. AGC: Official Huawei AppGallery Connect Provisioning API headless cloud signing
  if (options.agc) {
    const envMap = options.env ?? process.env;
    const credentialsPath = (options.agcCredentials ?? envMap["OHOS_AGC_CREDENTIALS"]?.trim()) || undefined;
    const clientId = (options.agcClientId ?? envMap["OHOS_AGC_CLIENT_ID"]?.trim()) || undefined;
    const clientSecret = (options.agcClientSecret ?? envMap["OHOS_AGC_CLIENT_SECRET"]?.trim()) || undefined;
    const baseUrl = (options.agcBaseUrl ?? envMap["OHOS_AGC_BASE_URL"]?.trim()) || undefined;
    const profileKind: "debug" | "release" = options.agcProfileType === "release" ? "release" : "debug";
    const typeNum: 1 | 2 = profileKind === "release" ? 2 : 1;

    const signDir = path.join(cfg.ohosDir, ".signing");
    fs.mkdirSync(signDir, { recursive: true });
    ensureSigningGitignore(cfg.ohosDir);

    const alias = (options.keyAlias ?? `agc_${profileKind}`).trim();
    const pwd = options.storePassword ?? options.keyPassword ?? crypto.randomBytes(12).toString("base64url");
    let p12Path = options.storeFile ? path.resolve(projectRoot, options.storeFile) : path.join(signDir, `${alias}.p12`);
    let csrFilePath = options.csrPath ? path.resolve(projectRoot, options.csrPath) : path.join(signDir, `${alias}.csr`);
    const generatedFiles: string[] = [];

    if (!fs.existsSync(p12Path) || !fs.existsSync(csrFilePath)) {
      const toolchain = detectOhosToolchain();
      if (!toolchain.javaBin || !toolchain.hapSignToolJar) {
        throw new Error(
          "DevEco Studio JDK (java) and hap-sign-tool.jar are required to generate .p12/.csr, or pass existing --store <file.p12> and --csr <file.csr>.",
        );
      }
      const subject = options.subject ?? `C=CN,O=OHOSCapacitor,OU=AGC,CN=${cfg.bundleName}`;
      const tcEnv = buildToolchainEnv(toolchain);
      const kpRes = await runProcess(
        toolchain.javaBin,
        [
          "-jar",
          toolchain.hapSignToolJar,
          "generate-keypair",
          "-keyAlias",
          alias,
          "-keyPwd",
          pwd,
          "-keyAlg",
          "ECC",
          "-keySize",
          "NIST-P-256",
          "-keystoreFile",
          p12Path,
          "-keystorePwd",
          pwd,
        ],
        { cwd: signDir, env: tcEnv },
      );
      if (kpRes.exitCode !== 0) {
        throw new Error(`hap-sign-tool generate-keypair failed: ${kpRes.stderr || kpRes.stdout}`);
      }
      const csrRes = await runProcess(
        toolchain.javaBin,
        [
          "-jar",
          toolchain.hapSignToolJar,
          "generate-csr",
          "-keyAlias",
          alias,
          "-keyPwd",
          pwd,
          "-subject",
          subject,
          "-signAlg",
          "SHA256withECDSA",
          "-keystoreFile",
          p12Path,
          "-keystorePwd",
          pwd,
          "-outFile",
          csrFilePath,
        ],
        { cwd: signDir, env: tcEnv },
      );
      if (csrRes.exitCode !== 0) {
        throw new Error(`hap-sign-tool generate-csr failed: ${csrRes.stderr || csrRes.stdout}`);
      }
      generatedFiles.push(p12Path, csrFilePath);
    }

    const client = new AgcProvisioningClient({
      credentialsPath: credentialsPath ? path.resolve(projectRoot, credentialsPath) : undefined,
      clientId,
      clientSecret,
      baseUrl,
    });

    await client.authenticate();
    const appId =
      options.agcAppId?.trim() ||
      envMap["OHOS_AGC_APP_ID"]?.trim() ||
      (await client.lookupAppId(cfg.bundleName));

    let deviceTarget: string | undefined;
    let deviceUdid = options.udid?.trim().toUpperCase();
    const deviceIdList: string[] = [];
    if (profileKind === "debug") {
      if (!deviceUdid) {
        const dev = await queryConnectedDeviceUdid(options.target);
        deviceTarget = dev.target;
        deviceUdid = dev.udid;
      }
      if (!deviceUdid) {
        throw new Error(
          "No connected HarmonyOS device UDID found for AGC debug profile. Connect a device via USB/hdc or pass --udid <64-char-udid>.",
        );
      }
      const registered = await client.ensureDeviceRegistered(
        deviceUdid,
        options.deviceName ?? `ohos-cap-${deviceTarget ?? "device"}`,
        4,
      );
      deviceIdList.push(registered.deviceId);
    }

    const csrPem = fs.readFileSync(csrFilePath, "utf8");
    const stamp = Date.now().toString(36);
    const certName = `${alias}_${stamp}`.slice(0, 64);
    const certRes = await client.requestCertificate(csrPem, certName, typeNum);
    const cerPath = path.join(signDir, `${alias}.cer`);
    if (certRes.downloadUrl) {
      fs.writeFileSync(cerPath, await client.downloadFile(certRes.downloadUrl));
    } else if (certRes.certContent) {
      fs.writeFileSync(cerPath, certRes.certContent, "utf8");
    } else {
      throw new Error(`AGC certificate "${certRes.certId}" response did not contain downloadUrl or certContent.`);
    }
    generatedFiles.push(cerPath);

    const provisionName = `${cfg.bundleName.replace(/[^A-Za-z0-9_]/g, "_")}_${profileKind}_${stamp}`.slice(0, 64);
    const profRes = await client.requestProfile({
      appId,
      certId: certRes.certId,
      provisionName,
      provisionType: typeNum,
      deviceIdList: deviceIdList.length > 0 ? deviceIdList : undefined,
    });
    const p7bPath = path.join(signDir, `${alias}.p7b`);
    if (profRes.downloadUrl) {
      fs.writeFileSync(p7bPath, await client.downloadFile(profRes.downloadUrl));
    } else if (profRes.profileContent) {
      fs.writeFileSync(p7bPath, Buffer.from(profRes.profileContent, "base64"));
    } else {
      throw new Error(`AGC profile "${profRes.provisionId}" response did not contain downloadUrl or profileContent.`);
    }
    generatedFiles.push(p7bPath);

    const cfgName = options.name?.trim() || "default";
    const entry: SigningConfigEntry = {
      name: cfgName,
      type: "HarmonyOS",
      material: {
        certpath: cerPath.replace(/\\/g, "/"),
        keyAlias: alias,
        keyPassword: pwd,
        profile: p7bPath.replace(/\\/g, "/"),
        signAlg: "SHA256withECDSA",
        storeFile: p12Path.replace(/\\/g, "/"),
        storePassword: pwd,
      },
    };
    const nextConfigs = existingConfigs.filter((c) => c?.name !== cfgName);
    nextConfigs.push(entry);
    appObj["signingConfigs"] = nextConfigs;
    const prod = products.find((p) => p["name"] === (options.product?.trim() || "default"));
    if (prod) {
      prod["signingConfig"] = cfgName;
    }
    writeJson5File(buildProfilePath, profile);

    return {
      config: cfg,
      buildProfilePath,
      mode: "agc",
      valid: true,
      signingConfigCount: nextConfigs.length,
      configuredName: cfgName,
      deviceTarget,
      deviceUdid,
      generatedFiles,
      issues: [],
      notes: [
        `Provisioned HarmonyOS ${profileKind} certificate (${certRes.certId}) and .p7b profile (${profRes.provisionId}) via official Huawei AGC API (appId=${appId}).`,
        `Saved signing assets under ${signDir} (gitignored) and updated ${buildProfilePath}.`,
      ],
    };
  }

  // 7. SIGN-HAP: Direct headless HAP signing via official SDK hap-sign-tool.jar
  if (options.hapPath) {
    const toolchain = detectOhosToolchain();
    if (!toolchain.javaBin || !toolchain.hapSignToolJar) {
      throw new Error("DevEco Studio JDK (java) and hap-sign-tool.jar are required for --hap signing.");
    }
    const inHap = path.resolve(projectRoot, options.hapPath);
    if (!fs.existsSync(inHap)) {
      throw new Error(`Input HAP not found: ${inHap}`);
    }
    const outHap = options.outHapPath
      ? path.resolve(projectRoot, options.outHapPath)
      : inHap.replace(/(-unsigned)?\.hap$/i, "-signed.hap");

    const envMerged = options.fromEnv ? readSigningFromEnv(options.env ?? process.env) : {};
    const cfgEntry = existingConfigs.find((c) => c?.name === (options.name ?? "default")) ?? existingConfigs[0];
    const mat = cfgEntry?.material;
    const certpath = options.certpath ?? envMerged.certpath ?? mat?.certpath ?? "";
    const profileFile = options.profile ?? envMerged.profile ?? mat?.profile ?? "";
    const storeFile = options.storeFile ?? envMerged.storeFile ?? mat?.storeFile ?? "";
    const keyAlias = options.keyAlias ?? envMerged.keyAlias ?? mat?.keyAlias ?? "";
    const keyPassword = options.keyPassword ?? envMerged.keyPassword ?? mat?.keyPassword ?? "";
    const storePassword = options.storePassword ?? envMerged.storePassword ?? mat?.storePassword ?? "";
    const signAlg = options.signAlg ?? envMerged.signAlg ?? mat?.signAlg ?? "SHA256withECDSA";

    if (!certpath || !profileFile || !storeFile || !keyAlias || !keyPassword || !storePassword) {
      throw new Error(
        "Missing signing material for --hap. Configure signingConfigs via `ohos-cap sign` or pass OHOS_SIGN_* with `--env`.",
      );
    }

    const env = buildToolchainEnv(toolchain);
    const res = await runProcess(
      toolchain.javaBin,
      [
        "-jar",
        toolchain.hapSignToolJar,
        "sign-app",
        "-mode",
        "localSign",
        "-keyAlias",
        keyAlias,
        "-keyPwd",
        keyPassword,
        "-appCertFile",
        certpath,
        "-profileFile",
        profileFile,
        "-inFile",
        inHap,
        "-signAlg",
        signAlg,
        "-keystoreFile",
        storeFile,
        "-keystorePwd",
        storePassword,
        "-outFile",
        outHap,
        "-signCode",
        "1",
      ],
      { cwd: cfg.ohosDir, env },
    );
    if (res.exitCode !== 0) {
      throw new Error(`hap-sign-tool sign-app failed: ${res.stderr || res.stdout}`);
    }
    return {
      config: cfg,
      buildProfilePath,
      mode: "sign-hap",
      valid: true,
      signingConfigCount: existingConfigs.length,
      signedHapPath: outHap,
      issues: [],
      notes: [`Signed HAP written to ${outHap}`],
    };
  }

  // 7. CHECK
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
        issues.push('A signingConfig entry is missing its "name" field.');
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
      notes: [],
    };
  }

  // 8. CONFIGURE (CLI flags or OHOS_SIGN_* env vars)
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
    notes: [],
  };
}
