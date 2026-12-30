/**
 * Canonical TypeScript contracts shared across `@ohos-capacitor/cli`,
 * `@ohos-capacitor/runtime` (mirrored in ArkTS), and official/community plugins.
 */

export type OhosDeviceType = "phone" | "tablet" | "2in1";

export const DEFAULT_OHOS_DEVICE_TYPES: readonly OhosDeviceType[] = [
  "phone",
  "tablet",
  "2in1",
] as const;

export const VALID_OHOS_DEVICE_TYPES: ReadonlySet<string> = new Set([
  "default",
  "phone",
  "tablet",
  "2in1",
  "wearable",
  "tv",
  "car",
]);

export interface OhosSigningConfig {
  storeFile: string;
  storePassword: string;
  keyAlias: string;
  keyPassword: string;
  signAlg?: string;
  profile: string;
  certpath: string;
}

export interface OhosServerConfig {
  url?: string;
  hostname?: string;
  ohosScheme?: string;
  allowNavigation?: string[];
  errorPath?: string;
  cleartext?: boolean;
}

export interface OhosPlatformConfig {
  /** Native project folder relative to web app root (default: "ohos"). */
  path?: string;
  /** OpenHarmony bundleName (falls back to top-level Capacitor `appId`). */
  bundleName?: string;
  /** Supported HarmonyOS / OpenHarmony deviceTypes across HAP & all linked HARs. */
  deviceTypes?: OhosDeviceType[];
  /** Target SDK version written to `build-profile.json5` (e.g. "6.0.0(20)"). */
  targetSdkVersion?: string;
  /** Alias for `targetSdkVersion` (kept for Capacitor / older SDK familiarity). */
  compileSdkVersion?: string;
  /** Minimum compatible SDK version (e.g. "5.0.0(12)" or "6.0.0(20)"). */
  compatibleSdkVersion?: string;
  /** Preferred custom URL scheme for ArkWeb local asset serving (default: "capacitor"). */
  scheme?: string;
  /** Enable ArkWeb remote DevTools debugging (default: true in debug builds). */
  webContentsDebuggingEnabled?: boolean;
  /** Default keyboard avoidance mode ("resize" | "overlays"). */
  keyboardAvoidMode?: "resize" | "overlays";
  /** WebView text zoom ratio percentage (50–300, default: 100). */
  textZoomRatio?: number;
  /** Automatically reload WebView if the ArkWeb render process exits abnormally (default: true). */
  autoReloadOnRenderExit?: boolean;
  /** Optional named signing configurations for `ohos-cap build`. */
  signingConfigs?: Record<string, OhosSigningConfig>;
  /** Explicit plugin overrides mapping upstream `@capacitor/*` to OHOS packages. */
  pluginAliases?: Record<string, string>;
}

export interface CapacitorOhosConfig {
  appId: string;
  appName: string;
  webDir: string;
  server?: OhosServerConfig;
  plugins?: Record<string, Record<string, unknown>>;
  ohos?: OhosPlatformConfig;
}

export interface OhosPermissionSpec {
  name: string;
  reason?: string;
  usedScene?: {
    abilities?: string[];
    when?: "inuse" | "always";
  };
}

export interface OhosPluginClassEntry {
  /** Public Capacitor plugin name exposed to JS (e.g. "Camera", "Device"). */
  name: string;
  /** Exported ArkTS class name inside the HAR module (e.g. "CameraPlugin"). */
  className: string;
}

export interface OhosPluginManifest {
  /** Relative directory inside the npm package containing the OHOS HAR source (default: "ohos"). */
  src?: string;
  /** OHPM / HAR package name written into entry `oh-package.json5`. */
  packageName: string;
  /** One or more CapacitorPlugin classes exported by this HAR. */
  plugins: OhosPluginClassEntry[];
  /** Upstream `@capacitor/*` package names this plugin drop-in replaces. */
  replaces?: string[];
  /** Required OpenHarmony permissions merged into `entry/src/main/module.json5`. */
  permissions?: OhosPermissionSpec[];
  /** Optional minimum API level required by this plugin. */
  minApiVersion?: number;
}

/** Capacitor 8 JS -> Native bridge invocation envelope. */
export interface BridgeCallMessage {
  callbackId: string;
  pluginId: string;
  methodName: string;
  options: Record<string, unknown>;
}

/** Capacitor 8 Native -> JS structured reply envelope (delivered via WebMessagePort). */
export interface BridgeReplyMessage {
  callbackId: string;
  pluginId: string;
  methodName: string;
  success: boolean;
  save?: boolean;
  data?: Record<string, unknown>;
  error?: {
    message: string;
    code?: string;
    data?: Record<string, unknown>;
  };
}

/** Validate `deviceTypes` against HarmonyOS One-Multi rules (rejects invalid `"foldable"`). */
export function validateDeviceTypes(deviceTypes: readonly string[]): {
  ok: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!Array.isArray(deviceTypes) || deviceTypes.length === 0) {
    return { ok: false, errors: ["deviceTypes must be a non-empty array"] };
  }
  const seen = new Set<string>();
  for (const dt of deviceTypes) {
    if (dt === "foldable") {
      errors.push('Invalid deviceType "foldable": foldables belong to "phone" or "default" in OpenHarmony.');
      continue;
    }
    if (!VALID_OHOS_DEVICE_TYPES.has(dt)) {
      errors.push(`Unsupported OpenHarmony deviceType: "${dt}"`);
      continue;
    }
    if (seen.has(dt)) {
      errors.push(`Duplicate deviceType: "${dt}"`);
    }
    seen.add(dt);
  }
  return { ok: errors.length === 0, errors };
}
