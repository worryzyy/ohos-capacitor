import crypto from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { discoverOhosPlugins } from "../autolink.js";
import { loadCapacitorConfig } from "../config.js";
import { detectOhosToolchain } from "../toolchain.js";
import { cmdAdd } from "./add.js";
import { cmdBuild } from "./build.js";
import { cmdCopy } from "./copy.js";
import { buildToolchainEnv, runProcess } from "./exec-utils.js";
import { cmdMigrate } from "./migrate.js";
import { cmdOpen } from "./open.js";
import { cmdRun, parseHdcTargets } from "./run.js";
import { cmdSign, scanLocalOhosProfiles } from "./sign.js";
import { renderStudioHtml } from "./studio-ui.js";
import { cmdSync } from "./sync.js";
import { cmdUpdate } from "./update.js";

export interface StudioCommandOptions {
  port?: number;
  host?: string;
  openBrowser?: boolean;
}

export interface StudioServerHandle {
  server: http.Server;
  host: string;
  port: number;
  url: string;
  token: string;
  close: () => Promise<void>;
}

interface StudioPluginCatalogItem {
  name: string;
  packageName: string;
  upstream?: string;
  category: string;
  kit: string;
  builtIn: boolean;
}

const PLUGIN_CATALOG: readonly StudioPluginCatalogItem[] = [
  { name: "CapacitorHttp", packageName: "@ohos-capacitor/runtime", upstream: "@capacitor/core", category: "内置核心", kit: "@kit.NetworkKit (http)", builtIn: true },
  { name: "CapacitorCookies", packageName: "@ohos-capacitor/runtime", upstream: "@capacitor/core", category: "内置核心", kit: "@kit.ArkWeb (WebCookieManager)", builtIn: true },
  { name: "SystemBars", packageName: "@ohos-capacitor/runtime", upstream: "@capacitor/core", category: "内置核心", kit: "@kit.ArkUI (window/display)", builtIn: true },
  { name: "WebView", packageName: "@ohos-capacitor/runtime", upstream: "@capacitor/core", category: "内置核心", kit: "@kit.ArkWeb (WebviewController)", builtIn: true },
  { name: "Console", packageName: "@ohos-capacitor/runtime", upstream: "@capacitor/core", category: "内置核心", kit: "@kit.PerformanceAnalysisKit (hilog)", builtIn: true },
  { name: "ActionSheet", packageName: "@ohos-capacitor/action-sheet", upstream: "@capacitor/action-sheet", category: "界面交互", kit: "@kit.ArkUI (ComponentContent)", builtIn: false },
  { name: "Dialog", packageName: "@ohos-capacitor/dialog", upstream: "@capacitor/dialog", category: "界面交互", kit: "@kit.ArkUI (promptAction)", builtIn: false },
  { name: "Toast", packageName: "@ohos-capacitor/toast", upstream: "@capacitor/toast", category: "界面交互", kit: "@kit.ArkUI (showToast)", builtIn: false },
  { name: "StatusBar", packageName: "@ohos-capacitor/status-bar", upstream: "@capacitor/status-bar", category: "界面交互", kit: "@kit.ArkUI (setWindowSystemBarProperties)", builtIn: false },
  { name: "SplashScreen", packageName: "@ohos-capacitor/splash-screen", upstream: "@capacitor/splash-screen", category: "界面交互", kit: "@kit.ArkUI (SplashOverlay)", builtIn: false },
  { name: "Keyboard", packageName: "@ohos-capacitor/keyboard", upstream: "@capacitor/keyboard", category: "界面交互", kit: "@kit.IMEKit + @kit.ArkUI", builtIn: false },
  { name: "ScreenOrientation", packageName: "@ohos-capacitor/screen-orientation", upstream: "@capacitor/screen-orientation", category: "界面交互", kit: "@kit.ArkUI (display/window)", builtIn: false },
  { name: "Camera", packageName: "@ohos-capacitor/camera", upstream: "@capacitor/camera", category: "硬件与媒体", kit: "@kit.CameraKit + @kit.MediaLibraryKit + @kit.ImageKit", builtIn: false },
  { name: "BarcodeScanner", packageName: "@ohos-capacitor/barcode-scanner", upstream: "@capacitor/barcode-scanner", category: "硬件与媒体", kit: "@kit.ScanKit (零权限扫码)", builtIn: false },
  { name: "Geolocation", packageName: "@ohos-capacitor/geolocation", upstream: "@capacitor/geolocation", category: "硬件与媒体", kit: "@kit.LocationKit (geoLocationManager)", builtIn: false },
  { name: "Haptics", packageName: "@ohos-capacitor/haptics", upstream: "@capacitor/haptics", category: "硬件与媒体", kit: "@kit.SensorServiceKit (vibrator)", builtIn: false },
  { name: "Device", packageName: "@ohos-capacitor/device", upstream: "@capacitor/device", category: "硬件与媒体", kit: "@kit.BasicServicesKit + @kit.PerformanceAnalysisKit", builtIn: false },
  { name: "Network", packageName: "@ohos-capacitor/network", upstream: "@capacitor/network", category: "硬件与媒体", kit: "@kit.NetworkKit (connection)", builtIn: false },
  { name: "Preferences", packageName: "@ohos-capacitor/preferences", upstream: "@capacitor/preferences", category: "存储与传输", kit: "@kit.ArkData (preferences)", builtIn: false },
  { name: "Filesystem", packageName: "@ohos-capacitor/filesystem", upstream: "@capacitor/filesystem", category: "存储与传输", kit: "@kit.CoreFileKit (fileIo/fileUri)", builtIn: false },
  { name: "FileTransfer", packageName: "@ohos-capacitor/file-transfer", upstream: "@capacitor/file-transfer", category: "存储与传输", kit: "@kit.NetworkKit (requestInStream/MultiFormData)", builtIn: false },
  { name: "Clipboard", packageName: "@ohos-capacitor/clipboard", upstream: "@capacitor/clipboard", category: "存储与传输", kit: "@kit.BasicServicesKit (pasteboard) + @kit.ImageKit", builtIn: false },
  { name: "App", packageName: "@ohos-capacitor/app", upstream: "@capacitor/app", category: "系统与通知", kit: "@kit.AbilityKit (bundleManager/UIAbility)", builtIn: false },
  { name: "AppLauncher", packageName: "@ohos-capacitor/app-launcher", upstream: "@capacitor/app-launcher", category: "系统与通知", kit: "@kit.AbilityKit (openLink/canOpenLink)", builtIn: false },
  { name: "Browser", packageName: "@ohos-capacitor/browser", upstream: "@capacitor/browser", category: "系统与通知", kit: "@kit.AbilityKit (openLink)", builtIn: false },
  { name: "Share", packageName: "@ohos-capacitor/share", upstream: "@capacitor/share", category: "系统与通知", kit: "@kit.ShareKit (systemShare) + @kit.ArkData (utd)", builtIn: false },
  { name: "LocalNotifications", packageName: "@ohos-capacitor/local-notifications", upstream: "@capacitor/local-notifications", category: "系统与通知", kit: "@kit.NotificationKit + @kit.BackgroundTasksKit", builtIn: false },
  { name: "PushNotifications", packageName: "@ohos-capacitor/push-notifications", upstream: "@capacitor/push-notifications", category: "系统与通知", kit: "@kit.PushKit + @kit.NotificationKit", builtIn: false },
  { name: "OhosWindow", packageName: "@ohos-capacitor/ohos-window", category: "鸿蒙专属与企业能力", kit: "@kit.ArkUI (2in1 多窗/断点/安全区)", builtIn: false },
  { name: "PrivacyScreen", packageName: "@ohos-capacitor/privacy-screen", upstream: "@capacitor-community/privacy-screen", category: "鸿蒙专属与企业能力", kit: "@kit.ArkUI (setWindowPrivacyMode)", builtIn: false },
  { name: "LiveUpdate", packageName: "@ohos-capacitor/live-update", upstream: "@capgo/capacitor-updater", category: "鸿蒙专属与企业能力", kit: "@kit.BasicServicesKit (zlib) + 原子回滚引擎", builtIn: false },
];

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 256 * 1024) {
      throw new Error("Request body exceeds 256 KB limit.");
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function isSafeTarget(target: string): boolean {
  return target.length > 0 && target.length <= 128 && /^[A-Za-z0-9._:-]+$/.test(target);
}

function openUrlInDefaultBrowser(url: string): void {
  try {
    if (process.platform === "win32") {
      spawn("cmd.exe", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
    } else if (process.platform === "darwin") {
      spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
    }
  } catch {
    // Non-fatal in headless environments
  }
}

export async function cmdStudio(
  projectRoot: string,
  options: StudioCommandOptions = {},
): Promise<StudioServerHandle> {
  const absRoot = path.resolve(projectRoot);
  const host = options.host ?? "127.0.0.1";
  const requestedPort = options.port ?? 4800;
  const csrfToken = crypto.randomBytes(24).toString("hex");
  const csrfTokenBuf = Buffer.from(csrfToken, "utf8");
  const html = renderStudioHtml(csrfToken);
  let boundPort = requestedPort;

  const isAllowedHostPort = (candidateHostHeader: string): boolean => {
    const trimmed = candidateHostHeader.trim();
    if (!trimmed) return false;
    let parsed: URL;
    try {
      parsed = new URL(`http://${trimmed}`);
    } catch {
      return false;
    }
    const reqPort = parsed.port ? Number(parsed.port) : 80;
    if (reqPort !== boundPort) {
      return false;
    }
    const reqHostname = parsed.hostname.toLowerCase();
    const allowedHostnames = new Set<string>(["127.0.0.1", "localhost", "::1", "[::1]", host.toLowerCase()]);
    if (host === "0.0.0.0" || host === "::") {
      const ifaces = os.networkInterfaces();
      for (const list of Object.values(ifaces)) {
        for (const info of list ?? []) {
          if (info.address) {
            allowedHostnames.add(info.address.toLowerCase());
            if (info.family === "IPv6") {
              allowedHostnames.add(`[${info.address.toLowerCase()}]`);
            }
          }
        }
      }
    }
    return allowedHostnames.has(reqHostname);
  };

  const isAllowedOriginOrHost = (req: http.IncomingMessage): boolean => {
    const hostHeader = req.headers["host"] ?? "";
    if (!isAllowedHostPort(hostHeader)) {
      return false;
    }
    const originHeader = req.headers["origin"];
    if (typeof originHeader === "string" && originHeader.length > 0) {
      try {
        const originUrl = new URL(originHeader);
        if (originUrl.protocol !== "http:" || !isAllowedHostPort(originUrl.host)) {
          return false;
        }
      } catch {
        return false;
      }
    }
    return true;
  };

  const hasValidCsrfToken = (req: http.IncomingMessage): boolean => {
    const raw = req.headers["x-ohos-studio-token"];
    if (typeof raw !== "string" || raw.length === 0) {
      return false;
    }
    const candidate = Buffer.from(raw, "utf8");
    if (candidate.length !== csrfTokenBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(candidate, csrfTokenBuf);
  };

  const sseClients = new Set<http.ServerResponse>();
  let actionRunning = false;

  const broadcastLog = (line: string): void => {
    const payload = `data: ${JSON.stringify({ line, ts: Date.now() })}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  };

  const inspectDevices = async (bundleName: string) => {
    const tc = detectOhosToolchain();
    const devices: Array<{
      serial: string;
      kind: "emulator" | "device";
      model?: string;
      productName?: string;
      osFullName?: string;
      apiVersion?: string;
      udid?: string;
    }> = [];
    if (tc.hdcBin) {
      const env = buildToolchainEnv(tc);
      try {
        const listRes = await runProcess(tc.hdcBin, ["list", "targets"], { cwd: absRoot, env });
        const targets = listRes.exitCode === 0 ? parseHdcTargets(listRes.stdout) : [];
        for (const serial of targets) {
          const isEmu = serial.startsWith("127.0.0.1:") || serial.startsWith("localhost:");
          let model: string | undefined;
          let productName: string | undefined;
          let osFullName: string | undefined;
          let apiVersion: string | undefined;
          let udid: string | undefined;
          try {
            const pRes = await runProcess(
              tc.hdcBin,
              [
                "-t",
                serial,
                "shell",
                "param get const.product.model; param get const.product.name; param get const.ohos.fullname; param get const.ohos.apiversion; bm get -u",
              ],
              { cwd: absRoot, env },
            );
            const lines = pRes.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
            model = lines[0];
            productName = lines[1];
            osFullName = lines[2];
            apiVersion = lines[3];
            const udidMatch = /\b([A-Fa-f0-9]{64})\b/.exec(pRes.stdout);
            udid = udidMatch ? udidMatch[1]!.toUpperCase() : undefined;
          } catch {
            // ignore individual device query failure
          }
          devices.push({
            serial,
            kind: isEmu ? "emulator" : "device",
            model,
            productName,
            osFullName,
            apiVersion,
            udid,
          });
        }
      } catch {
        // ignore hdc error
      }
    }
    const primaryUdid = devices.find((d) => d.kind === "device" && d.udid)?.udid ?? devices.find((d) => d.udid)?.udid;
    const profiles = scanLocalOhosProfiles(path.join(os.homedir(), ".ohos", "config"), bundleName, primaryUdid).map(
      (p) => ({
        ...p,
        fileName: path.basename(p.profilePath),
      }),
    );
    return { devices, profiles };
  };

  const server = http.createServer(async (req, res) => {
    try {
      if (!isAllowedOriginOrHost(req)) {
        sendJson(res, 403, { ok: false, error: "Forbidden: invalid Host or Origin header." });
        return;
      }
      if (req.method === "POST" && !hasValidCsrfToken(req)) {
        sendJson(res, 403, { ok: false, error: "Forbidden: missing or invalid X-Ohos-Studio-Token." });
        return;
      }
      const reqUrl = new URL(req.url ?? "/", `http://${host}`);
      const pathname = reqUrl.pathname;

      if (req.method === "GET" && pathname === "/") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        res.end(html);
        return;
      }

      if (req.method === "GET" && pathname === "/api/events") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
        res.write(": connected\n\n");
        sseClients.add(res);
        req.on("close", () => sseClients.delete(res));
        return;
      }

      if (req.method === "GET" && pathname === "/api/status") {
        const cfg = await loadCapacitorConfig(absRoot);
        const tc = detectOhosToolchain();
        const ohosExists = fs.existsSync(cfg.ohosDir);
        const discovery = discoverOhosPlugins(cfg);
        let signing = { valid: false, signingConfigCount: 0, issues: ["ohos/ directory not scaffolded yet."] };
        if (ohosExists && fs.existsSync(path.join(cfg.ohosDir, "build-profile.json5"))) {
          const check = await cmdSign(absRoot, { check: true });
          signing = { valid: check.valid, signingConfigCount: check.signingConfigCount, issues: check.issues };
        }
        sendJson(res, 200, {
          projectRoot: absRoot,
          ohosExists,
          config: {
            appName: cfg.appName,
            bundleName: cfg.bundleName,
            webDir: cfg.webDir,
            ohosDir: cfg.ohosDir,
          },
          toolchain: {
            ready: tc.issues.length === 0,
            devecoVersion: tc.selectedDevEco?.version,
            apiVersion: tc.selectedDevEco?.sdk?.apiVersion,
            issues: tc.issues,
          },
          autolinkedCount: 5 + discovery.plugins.length,
          signing,
        });
        return;
      }

      if (req.method === "GET" && pathname === "/api/devices") {
        const cfg = await loadCapacitorConfig(absRoot);
        const result = await inspectDevices(cfg.bundleName);
        sendJson(res, 200, result);
        return;
      }

      if (req.method === "GET" && pathname === "/api/plugins") {
        const cfg = await loadCapacitorConfig(absRoot);
        const discovery = discoverOhosPlugins(cfg);
        const linkedSet = new Set(discovery.plugins.map((p) => p.npmPackageName));
        const plugins = PLUGIN_CATALOG.map((item) => ({
          ...item,
          linked: item.builtIn || linkedSet.has(item.packageName),
        }));
        sendJson(res, 200, { plugins });
        return;
      }

      if (req.method === "GET" && pathname === "/api/hilog") {
        const target = reqUrl.searchParams.get("target") ?? "";
        if (!isSafeTarget(target)) {
          sendJson(res, 400, { error: "Invalid target parameter." });
          return;
        }
        const tc = detectOhosToolchain();
        if (!tc.hdcBin) {
          sendJson(res, 500, { error: "hdc binary not found." });
          return;
        }
        const out = await runProcess(tc.hdcBin, ["-t", target, "shell", "hilog -x -T OhosCapacitor"], {
          cwd: absRoot,
          env: buildToolchainEnv(tc),
        });
        const lines = out.stdout.split(/\r?\n/).slice(-120).join("\n");
        sendJson(res, 200, { target, logs: lines });
        return;
      }

      if (req.method === "GET" && pathname === "/api/screenshot") {
        const target = reqUrl.searchParams.get("target") ?? "";
        if (!isSafeTarget(target)) {
          res.writeHead(400).end("Invalid target");
          return;
        }
        const tc = detectOhosToolchain();
        if (!tc.hdcBin) {
          res.writeHead(500).end("hdc binary not found");
          return;
        }
        const env = buildToolchainEnv(tc);
        const remoteFile = "/data/local/tmp/ohos_cap_studio_snap.jpeg";
        const localFile = path.join(os.tmpdir(), `ohos-cap-studio-${Date.now()}.jpeg`);
        try {
          const snapRes = await runProcess(tc.hdcBin, ["-t", target, "shell", `snapshot_display -f ${remoteFile}`], {
            cwd: absRoot,
            env,
          });
          if (snapRes.exitCode !== 0) {
            res.writeHead(500).end(snapRes.stderr || snapRes.stdout || "snapshot_display failed");
            return;
          }
          const recvRes = await runProcess(tc.hdcBin, ["-t", target, "file", "recv", remoteFile, localFile], {
            cwd: absRoot,
            env,
          });
          if (recvRes.exitCode !== 0 || !fs.existsSync(localFile)) {
            res.writeHead(500).end(recvRes.stderr || "hdc file recv failed");
            return;
          }
          const jpeg = fs.readFileSync(localFile);
          res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "no-store" });
          res.end(jpeg);
        } finally {
          fs.rmSync(localFile, { force: true });
        }
        return;
      }

      if (req.method === "POST" && pathname === "/api/action") {
        if (actionRunning) {
          sendJson(res, 409, { ok: false, error: "Another action is already in progress." });
          return;
        }
        const body = await readJsonBody(req);
        const action = typeof body["action"] === "string" ? body["action"] : "";
        const params = (body["params"] && typeof body["params"] === "object"
          ? body["params"]
          : {}) as Record<string, unknown>;
        const target = typeof params["target"] === "string" ? params["target"] : undefined;

        actionRunning = true;
        try {
          let summary = "";
          switch (action) {
            case "add": {
              const r = await cmdAdd(absRoot, { skipOhpm: false });
              summary = `Scaffolded ${r.ohosDir} (${r.filesWritten.length} files)`;
              break;
            }
            case "copy": {
              const r = await cmdCopy(absRoot, { allowMissingWebDir: true });
              summary = `Copied ${r.filesCopied} web asset(s) to ${r.publicDir}`;
              break;
            }
            case "update": {
              const r = await cmdUpdate(absRoot, { skipOhpm: false });
              summary = `Autolinked ${r.autolink.plugins.length} plugin(s), synced ${r.manifest.totalPermissions} permissions`;
              break;
            }
            case "sync": {
              const r = await cmdSync(absRoot, { allowMissingWebDir: true });
              summary = `Synced ${r.copy.filesCopied} file(s) & ${r.update.autolink.plugins.length} plugin(s)`;
              break;
            }
            case "migrate": {
              const r = await cmdMigrate(absRoot, { hooksOnly: fs.existsSync(path.join(absRoot, "ohos")) });
              const changed = r.hooks.filter((h) => h.changed).length;
              summary = `Capacitor CLI hooks updated (${changed} changed, ${r.hooks.length} total)`;
              break;
            }
            case "build-debug": {
              broadcastLog("Running hvigorw assembleHap (debug)...");
              const r = await cmdBuild(absRoot, { mode: "debug" });
              summary = `Built ${r.artifacts.length} HAP artifact(s): ${r.artifacts.map((a) => path.basename(a.filePath)).join(", ")}`;
              break;
            }
            case "build-app": {
              broadcastLog("Running hvigorw assembleApp (release)...");
              const r = await cmdBuild(absRoot, { mode: "release", app: true });
              for (const w of r.warnings) broadcastLog(`[WARN] ${w}`);
              summary = `Built ${r.artifacts.length} APP artifact(s)`;
              break;
            }
            case "run": {
              const liveReloadUrl = typeof params["liveReloadUrl"] === "string" ? params["liveReloadUrl"] : undefined;
              broadcastLog(
                `Building & launching on ${target ?? "default target"}${liveReloadUrl ? ` (live-reload: ${liveReloadUrl})` : ""}...`,
              );
              const r = await cmdRun(absRoot, { target, liveReloadUrl });
              summary = `Launched ${r.config.bundleName}/${r.launchedAbility} on ${r.target}`;
              break;
            }
            case "open": {
              const r = await cmdOpen(absRoot);
              summary = `Opened ${r.ohosDir} in DevEco Studio`;
              break;
            }
            case "sign:check": {
              const r = await cmdSign(absRoot, { check: true });
              if (!r.valid) {
                throw new Error(r.issues.join("; "));
              }
              summary = `Signing check PASSED (${r.signingConfigCount} signingConfig)`;
              break;
            }
            case "sign:discover": {
              const r = await cmdSign(absRoot, { discover: true, target });
              for (const n of r.notes) broadcastLog(n);
              summary = `Discovered ${r.discoveredProfiles?.length ?? 0} local profile(s)`;
              break;
            }
            case "sign:auto-ohos": {
              const r = await cmdSign(absRoot, { auto: true, type: "OpenHarmony", target });
              for (const n of r.notes) broadcastLog(n);
              summary = `Auto-signed OpenHarmony debug profile "${r.configuredName}"`;
              break;
            }
            case "sign:gen-key": {
              const r = await cmdSign(absRoot, { genKey: true, target });
              for (const n of r.notes) broadcastLog(n);
              summary = `Generated ${r.generatedFiles?.length ?? 0} signing key file(s)`;
              break;
            }
            case "sign:import": {
              const importFrom = typeof params["importFrom"] === "string" ? params["importFrom"] : "";
              const r = await cmdSign(absRoot, { importFrom });
              summary = r.notes[0] ?? "Imported signingConfigs";
              break;
            }
            case "sign:agc": {
              const r = await cmdSign(absRoot, {
                agc: true,
                agcCredentials: typeof params["agcCredentials"] === "string" ? params["agcCredentials"] : undefined,
                agcClientId: typeof params["agcClientId"] === "string" ? params["agcClientId"] : undefined,
                agcClientSecret: typeof params["agcClientSecret"] === "string" ? params["agcClientSecret"] : undefined,
                agcProfileType: params["agcProfileType"] === "release" ? "release" : "debug",
                agcAppId: typeof params["agcAppId"] === "string" ? params["agcAppId"] : undefined,
                target,
              });
              for (const n of r.notes) broadcastLog(n);
              summary = `Provisioned Huawei AGC signingConfig "${r.configuredName}"`;
              break;
            }
            case "sign:clear": {
              await cmdSign(absRoot, { clear: true });
              summary = "Cleared signingConfigs from ohos/build-profile.json5";
              break;
            }
            default:
              sendJson(res, 400, { ok: false, error: `Unknown studio action "${action}"` });
              return;
          }
          sendJson(res, 200, { ok: true, summary });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          broadcastLog(`[ERROR] ${msg}`);
          sendJson(res, 500, { ok: false, error: msg });
        } finally {
          actionRunning = false;
        }
        return;
      }

      res.writeHead(404).end("Not Found");
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(requestedPort, host, () => {
      server.off("error", reject);
      resolve();
    });
  });

  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : requestedPort;
  boundPort = actualPort;
  const url = `http://${host}:${actualPort}`;

  if (options.openBrowser) {
    openUrlInDefaultBrowser(url);
  }

  return {
    server,
    host,
    port: actualPort,
    url,
    token: csrfToken,
    close: () =>
      new Promise<void>((resolve) => {
        for (const c of sseClients) {
          try {
            c.end();
          } catch {
            // ignore
          }
        }
        sseClients.clear();
        server.close(() => resolve());
      }),
  };
}
