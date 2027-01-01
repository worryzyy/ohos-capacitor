import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

export interface DetectedSdkInfo {
  sdkRoot: string;
  apiVersion: string;
  platformVersion?: string;
  version: string;
  releaseType?: string;
}

export interface DetectedDevEcoInstall {
  root: string;
  version?: string;
  executable?: string;
  hvigorBin?: string;
  ohpmBin?: string;
  hdcBin?: string;
  javaBin?: string;
  hapSignToolJar?: string;
  signLibDir?: string;
  sdk?: DetectedSdkInfo;
}

export interface OhosToolchainReport {
  platform: NodeJS.Platform;
  nodeVersion: string;
  devecoInstalls: DetectedDevEcoInstall[];
  selectedDevEco?: DetectedDevEcoInstall;
  hvigorBin?: string;
  ohpmBin?: string;
  hdcBin?: string;
  javaBin?: string;
  hapSignToolJar?: string;
  signLibDir?: string;
  issues: string[];
}

function readJsonSafe(filePath: string): Record<string, unknown> | null {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function whichTool(cmd: string): string | undefined {
  const finder = process.platform === "win32" ? "where" : "which";
  try {
    const out = execFileSync(finder, [cmd], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const first = out.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
    return first || undefined;
  } catch {
    return undefined;
  }
}

function candidateDevEcoRoots(extraRoots: readonly string[] = []): string[] {
  const set = new Set<string>();
  const add = (p?: string) => {
    if (!p) return;
    const cleaned = p.replace(/[;"]+$/g, "").trim();
    if (!cleaned) return;
    const resolved = path.resolve(cleaned);
    if (path.basename(resolved).toLowerCase() === "bin") {
      set.add(path.dirname(resolved));
    } else {
      set.add(resolved);
    }
  };

  for (const r of extraRoots) add(r);
  add(process.env["DEVECO_STUDIO_HOME"]);
  add(process.env["DevEco Studio"]);
  add(process.env["OHOS_DEVECO_HOME"]);

  if (process.platform === "win32") {
    const defaults = [
      "C:\\Program Files\\Huawei\\DevEco Studio",
      "D:\\Program Files\\Huawei\\DevEco Studio",
      "E:\\Program Files\\Huawei\\DevEco Studio",
      "E:\\application\\devhm\\DevEco Studio",
      "E:\\application\\DevEco Studio",
      "E:\\HUAWEI\\DevEco Studio",
    ];
    for (const d of defaults) add(d);
  } else if (process.platform === "darwin") {
    add("/Applications/DevEco-Studio.app/Contents");
  } else {
    add(path.join(os.homedir(), "deveco-studio"));
    add("/opt/deveco-studio");
  }
  return [...set];
}

function inspectDevEcoRoot(root: string): DetectedDevEcoInstall | null {
  if (!fs.existsSync(root)) return null;
  const productInfo = readJsonSafe(path.join(root, "product-info.json"));
  const sdkPkgPath = path.join(root, "sdk", "default", "openharmony", "ets", "oh-uni-package.json");
  const sdkPkg = readJsonSafe(sdkPkgPath);
  if (!productInfo && !sdkPkg) return null;

  const isWin = process.platform === "win32";
  const exe = path.join(root, "bin", isWin ? "devecostudio64.exe" : "devecostudio");
  const firstExisting = (paths: string[]): string | undefined => paths.find((p) => fs.existsSync(p));
  const hvigorBin = firstExisting([
    path.join(root, "tools", "hvigor", "bin", isWin ? "hvigorw.bat" : "hvigorw"),
    path.join(root, "bin", isWin ? "hvigorw.bat" : "hvigorw"),
  ]);
  const ohpmBin = firstExisting([
    path.join(root, "tools", "ohpm", "bin", isWin ? "ohpm.bat" : "ohpm"),
    path.join(root, "bin", isWin ? "ohpm.bat" : "ohpm"),
  ]);
  const hdc = path.join(
    root,
    "sdk",
    "default",
    "openharmony",
    "toolchains",
    isWin ? "hdc.exe" : "hdc",
  );
  const javaBin = path.join(root, "jbr", "bin", isWin ? "java.exe" : "java");
  const signLibDir = path.join(root, "sdk", "default", "openharmony", "toolchains", "lib");
  const hapSignToolJar = path.join(signLibDir, "hap-sign-tool.jar");

  const install: DetectedDevEcoInstall = {
    root,
    version: typeof productInfo?.["version"] === "string" ? productInfo["version"] : undefined,
    executable: fs.existsSync(exe) ? exe : undefined,
    hvigorBin,
    ohpmBin,
    hdcBin: fs.existsSync(hdc) ? hdc : undefined,
    javaBin: fs.existsSync(javaBin) ? javaBin : undefined,
    hapSignToolJar: fs.existsSync(hapSignToolJar) ? hapSignToolJar : undefined,
    signLibDir: fs.existsSync(signLibDir) ? signLibDir : undefined,
  };

  if (sdkPkg) {
    install.sdk = {
      sdkRoot: path.join(root, "sdk", "default", "openharmony"),
      apiVersion: String(sdkPkg["apiVersion"] ?? "unknown"),
      platformVersion:
        typeof sdkPkg["platformVersion"] === "string" ? sdkPkg["platformVersion"] : undefined,
      version: String(sdkPkg["version"] ?? "unknown"),
      releaseType: typeof sdkPkg["releaseType"] === "string" ? sdkPkg["releaseType"] : undefined,
    };
  }
  return install;
}

function apiSortKey(install: DetectedDevEcoInstall): number {
  const n = Number(install.sdk?.apiVersion ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function detectOhosToolchain(extraRoots: readonly string[] = []): OhosToolchainReport {
  const installs: DetectedDevEcoInstall[] = [];
  for (const root of candidateDevEcoRoots(extraRoots)) {
    const info = inspectDevEcoRoot(root);
    if (info) installs.push(info);
  }
  installs.sort((a, b) => apiSortKey(b) - apiSortKey(a));

  const selected = installs[0];
  const hvigorBin = selected?.hvigorBin ?? whichTool("hvigorw");
  const ohpmBin = selected?.ohpmBin ?? whichTool("ohpm");
  const hdcBin = selected?.hdcBin ?? whichTool("hdc");
  const javaBin = selected?.javaBin ?? whichTool("java");
  const hapSignToolJar = selected?.hapSignToolJar;
  const signLibDir = selected?.signLibDir;

  const issues: string[] = [];
  if (!selected) {
    issues.push("No DevEco Studio / OpenHarmony SDK installation found. Set DEVECO_STUDIO_HOME.");
  }
  if (!hvigorBin) issues.push("hvigorw not found (bundled in DevEco Studio or PATH).");
  if (!ohpmBin) issues.push("ohpm not found (bundled in DevEco Studio or PATH).");
  if (!hdcBin) issues.push("hdc not found (bundled in OpenHarmony SDK toolchains or PATH).");

  return {
    platform: process.platform,
    nodeVersion: process.version,
    devecoInstalls: installs,
    selectedDevEco: selected,
    hvigorBin,
    ohpmBin,
    hdcBin,
    javaBin,
    hapSignToolJar,
    signLibDir,
    issues,
  };
}
