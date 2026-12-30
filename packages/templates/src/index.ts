import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_OHOS_DEVICE_TYPES,
  validateDeviceTypes,
  type OhosDeviceType,
} from "@ohos-capacitor/types";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UNIVERSAL_TEMPLATE_DIR = path.resolve(__dirname, "..", "universal");

export interface UniversalTemplateVariables {
  bundleName: string;
  appName: string;
  targetSdkVersion?: string;
  compatibleSdkVersion?: string;
  runtimeOS?: "HarmonyOS" | "OpenHarmony";
  deviceTypes?: readonly OhosDeviceType[];
  runtimeDependency?: string;
  scheme?: string;
  hostname?: string;
  webContentsDebuggingEnabled?: boolean;
  keyboardAvoidMode?: "resize" | "overlays";
}

const BINARY_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".ico", ".gif", ".so", ".har", ".hsp"]);

function jsonEscapeInner(value: string): string {
  const serialized = JSON.stringify(value);
  return serialized.slice(1, -1);
}

function validateBundleName(bundleName: string): void {
  if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+){1,}$/.test(bundleName)) {
    throw new Error(
      `Invalid OpenHarmony bundleName "${bundleName}". Expected reverse-domain format like "com.example.app".`,
    );
  }
}

export function buildTemplateReplacements(vars: UniversalTemplateVariables): Record<string, string> {
  validateBundleName(vars.bundleName);
  const deviceTypes = vars.deviceTypes && vars.deviceTypes.length > 0
    ? [...vars.deviceTypes]
    : [...DEFAULT_OHOS_DEVICE_TYPES];
  const check = validateDeviceTypes(deviceTypes);
  if (!check.ok) {
    throw new Error(`Invalid deviceTypes for template: ${check.errors.join("; ")}`);
  }

  const targetSdkVersion = vars.targetSdkVersion ?? "6.0.0(20)";
  const compatibleSdkVersion = vars.compatibleSdkVersion ?? "5.0.0(12)";
  const runtimeOS = vars.runtimeOS ?? "HarmonyOS";
  const runtimeDependency = vars.runtimeDependency ?? "file:../../node_modules/@ohos-capacitor/runtime";
  const scheme = vars.scheme ?? "capacitor";
  const hostname = vars.hostname ?? "localhost";
  const webContentsDebuggingEnabled = vars.webContentsDebuggingEnabled ?? true;
  const keyboardAvoidMode = vars.keyboardAvoidMode ?? "resize";

  return {
    "{{BUNDLE_NAME}}": jsonEscapeInner(vars.bundleName),
    "{{APP_NAME}}": jsonEscapeInner(vars.appName),
    "{{TARGET_SDK_VERSION}}": jsonEscapeInner(targetSdkVersion),
    "{{COMPATIBLE_SDK_VERSION}}": jsonEscapeInner(compatibleSdkVersion),
    "{{RUNTIME_OS}}": jsonEscapeInner(runtimeOS),
    "{{DEVICE_TYPES_JSON}}": JSON.stringify(deviceTypes, null, 2).replace(/\n/g, "\n    "),
    "{{RUNTIME_DEP}}": jsonEscapeInner(runtimeDependency),
    "{{SCHEME}}": jsonEscapeInner(scheme),
    "{{HOSTNAME}}": jsonEscapeInner(hostname),
    "{{WEB_DEBUGGING}}": webContentsDebuggingEnabled ? "true" : "false",
    "{{KEYBOARD_AVOID_MODE}}": jsonEscapeInner(keyboardAvoidMode),
  };
}

export function renderTemplateString(content: string, replacements: Readonly<Record<string, string>>): string {
  // Single-pass replacement so values inserted by earlier tokens are never re-substituted
  return content.replace(/\{\{[A-Z0-9_]+\}\}/g, (match) =>
    Object.prototype.hasOwnProperty.call(replacements, match) ? replacements[match]! : match,
  );
}

export function renderUniversalTemplate(
  destDir: string,
  vars: UniversalTemplateVariables,
): { filesWritten: string[] } {
  if (!fs.existsSync(UNIVERSAL_TEMPLATE_DIR)) {
    throw new Error(`Universal template directory missing at ${UNIVERSAL_TEMPLATE_DIR}`);
  }
  const replacements = buildTemplateReplacements(vars);
  const filesWritten: string[] = [];

  const walk = (srcCurrent: string, relDir: string): void => {
    const entries = fs.readdirSync(srcCurrent, { withFileTypes: true });
    for (const entry of entries) {
      const srcPath = path.join(srcCurrent, entry.name);
      const relPath = relDir ? path.join(relDir, entry.name) : entry.name;
      const dstPath = path.join(destDir, relPath);
      if (entry.isDirectory()) {
        fs.mkdirSync(dstPath, { recursive: true });
        walk(srcPath, relPath);
      } else if (entry.isFile()) {
        fs.mkdirSync(path.dirname(dstPath), { recursive: true });
        const ext = path.extname(entry.name).toLowerCase();
        if (BINARY_EXTENSIONS.has(ext)) {
          fs.copyFileSync(srcPath, dstPath);
        } else {
          const raw = fs.readFileSync(srcPath, "utf8");
          fs.writeFileSync(dstPath, renderTemplateString(raw, replacements), "utf8");
        }
        filesWritten.push(relPath.replace(/\\/g, "/"));
      }
    }
  };

  fs.mkdirSync(destDir, { recursive: true });
  walk(UNIVERSAL_TEMPLATE_DIR, "");
  filesWritten.sort();
  return { filesWritten };
}
