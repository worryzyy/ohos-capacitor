import { App } from "@ohos-capacitor/app";
import { Device } from "@ohos-capacitor/device";
import { Directory, Encoding, Filesystem } from "@ohos-capacitor/filesystem";
import { Keyboard } from "@ohos-capacitor/keyboard";
import { Network } from "@ohos-capacitor/network";
import { OhosWindow } from "@ohos-capacitor/ohos-window";
import { Preferences } from "@ohos-capacitor/preferences";
import { SplashScreen } from "@ohos-capacitor/splash-screen";
import { StatusBar, Style } from "@ohos-capacitor/status-bar";

function byId(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el;
}

const logEl = byId("log-output");
const toastEl = byId("toast");
let toastTimer: number | undefined;

function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  if (toastTimer !== undefined) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), 2200);
}

function appendLog(label: string, payload: unknown): void {
  const ts = new Date().toLocaleTimeString();
  const formatted = typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
  logEl.textContent = `[${ts}] ${label}\n${formatted}\n\n${logEl.textContent ?? ""}`.slice(0, 12000);
}

async function runAction(label: string, fn: () => Promise<unknown>): Promise<void> {
  try {
    const res = await fn();
    appendLog(`✓ ${label}`, res ?? "ok");
    showToast(`${label} 成功`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    appendLog(`✕ ${label}`, msg);
    showToast(`${label}: ${msg}`);
  }
}

function wireTabs(): void {
  const switchTab = (tab: string): void => {
    document.querySelectorAll<HTMLElement>("[data-tab]").forEach((el) => {
      el.classList.toggle("active", el.dataset["tab"] === tab);
    });
    document.querySelectorAll<HTMLElement>(".tab-page").forEach((page) => {
      page.classList.toggle("active", page.id === `tab-${tab}`);
    });
  };
  document.querySelectorAll<HTMLElement>("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset["tab"];
      if (tab) switchTab(tab);
    });
  });
}

function wireOneMultiEvents(): void {
  window.addEventListener("ohosWindowChange", (ev: Event) => {
    const d = (ev as CustomEvent<Record<string, unknown>>).detail ?? {};
    const devType = String(d["deviceType"] ?? "phone");
    const bp = String(d["breakpoint"] ?? "-").toUpperCase();
    byId("val-bp").textContent = `${devType} · ${bp}`;
    byId("val-win").textContent = `${d["widthVp"] ?? "-"} × ${d["heightVp"] ?? "-"}`;
  });

  window.addEventListener("ohosSafeAreaChange", (ev: Event) => {
    const d = (ev as CustomEvent<Record<string, unknown>>).detail ?? {};
    byId("val-safe").textContent = `${d["top"] ?? 0} / ${d["right"] ?? 0} / ${d["bottom"] ?? 0} / ${d["left"] ?? 0} vp`;
  });
}

async function refreshLiveDashboard(): Promise<void> {
  const cap = (globalThis as Record<string, unknown>)["Capacitor"] as
    | { getPlatform?: () => string; isNativePlatform?: () => boolean }
    | undefined;
  const platform = cap?.getPlatform ? cap.getPlatform() : "web";
  const isNative = cap?.isNativePlatform ? cap.isNativePlatform() : false;

  const badge = byId("badge-platform");
  badge.textContent = isNative ? `OHOS 原生` : "Web 回退";
  badge.className = `pill ${isNative ? "pill-native" : "pill-web"}`;
  byId("hdr-subtitle").textContent = isNative
    ? `Capacitor 8 · ${platform} · WebMessagePort 已就绪`
    : "未检测到原生桥，当前使用 Web 回退实现";

  try {
    const [info, bat, net, winInfo] = await Promise.all([
      Device.getInfo(),
      Device.getBatteryInfo(),
      Network.getStatus(),
      OhosWindow.getWindowInfo(),
    ]);
    byId("hero-model").textContent = `${info.name ?? info.model} (${info.manufacturer})`;
    byId("hero-os").textContent = `${info.osVersion} · API ${info.sdkApiVersion ?? "-"} · ${info.platform}`;
    const pct = typeof bat.batteryLevel === "number" && bat.batteryLevel >= 0
      ? `${Math.round(bat.batteryLevel * 100)}%${bat.isCharging ? " ⚡" : ""}`
      : "--";
    byId("val-battery").textContent = pct;
    byId("val-net").textContent = net.connected ? `在线 (${net.connectionType})` : "离线";
    if (winInfo.width > 0 && byId("val-win").textContent === "--") {
      byId("val-win").textContent = `${winInfo.width} × ${winInfo.height}`;
    }
    if (byId("val-bp").textContent === "--") {
      byId("val-bp").textContent = `${info.deviceType ?? winInfo.deviceType}`;
    }
  } catch (err) {
    appendLog("初始化读取失败", err instanceof Error ? err.message : String(err));
  }
}

async function runSmokeDiagnostics(): Promise<Record<string, unknown>> {
  const summary: Record<string, unknown> = {};
  summary["app"] = await App.getInfo();
  summary["state"] = await App.getState();
  summary["device"] = await Device.getInfo();
  summary["battery"] = await Device.getBatteryInfo();
  summary["language"] = await Device.getLanguageTag();
  summary["network"] = await Network.getStatus();

  await Preferences.set({ key: "smoke_key", value: "ohos-cap-8-ok" });
  summary["preferences"] = await Preferences.get({ key: "smoke_key" });

  await Filesystem.writeFile({
    path: "smoke.txt",
    data: "Hello OpenHarmony Capacitor 8",
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
    recursive: true,
  });
  summary["filesystem"] = await Filesystem.readFile({
    path: "smoke.txt",
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  });
  await Filesystem.deleteFile({ path: "smoke.txt", directory: Directory.Cache });

  summary["window"] = await OhosWindow.getWindowInfo();
  return summary;
}

function wireButtons(): void {
  byId("btn-clear-log").addEventListener("click", () => {
    logEl.textContent = "日志已清空";
  });
  byId("btn-run-all").addEventListener("click", () => void runAction("全插件一键体检", runSmokeDiagnostics));
  byId("btn-app-info").addEventListener("click", () => void runAction("App.getInfo", () => App.getInfo()));
  byId("btn-app-state").addEventListener("click", () => void runAction("App.getState", () => App.getState()));
  byId("btn-device-info").addEventListener("click", () => void runAction("Device.getInfo", () => Device.getInfo()));
  byId("btn-device-id").addEventListener("click", () => void runAction("Device.getId", () => Device.getId()));
  byId("btn-device-lang").addEventListener("click", () => void runAction("Device.getLanguageTag", () => Device.getLanguageTag()));
  byId("btn-net-status").addEventListener("click", () => void runAction("Network.getStatus", () => Network.getStatus()));

  byId("btn-pref-save").addEventListener("click", () =>
    void runAction("Preferences.set", async () => {
      const val = (byId("pref-input") as HTMLInputElement).value;
      await Preferences.set({ key: "user_note", value: val });
      return { savedKey: "user_note", value: val };
    }),
  );
  byId("btn-pref-read").addEventListener("click", () =>
    void runAction("Preferences.get", () => Preferences.get({ key: "user_note" })),
  );
  byId("btn-pref-keys").addEventListener("click", () =>
    void runAction("Preferences.keys", () => Preferences.keys()),
  );

  byId("btn-fs-roundtrip").addEventListener("click", () =>
    void runAction("Filesystem 读写闭环", async () => {
      const writeRes = await Filesystem.writeFile({
        path: "notes/hello.txt",
        data: "Pure ArkTS Capacitor 8 on HarmonyOS",
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true,
      });
      const readRes = await Filesystem.readFile({
        path: "notes/hello.txt",
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
      });
      await Filesystem.deleteFile({ path: "notes/hello.txt", directory: Directory.Documents });
      return { writeRes, readRes };
    }),
  );

  byId("btn-fs-traversal").addEventListener("click", () =>
    void runAction("沙箱路径穿越拦截测试", async () => {
      try {
        await Filesystem.readFile({ path: "../../etc/passwd", directory: Directory.Data, encoding: Encoding.UTF8 });
        return { blocked: false };
      } catch (err) {
        return { blocked: true, reason: err instanceof Error ? err.message : String(err) };
      }
    }),
  );

  byId("btn-sb-dark").addEventListener("click", () => void runAction("StatusBar.setStyle(DARK)", () => StatusBar.setStyle({ style: Style.Dark })));
  byId("btn-sb-light").addEventListener("click", () => void runAction("StatusBar.setStyle(LIGHT)", () => StatusBar.setStyle({ style: Style.Light })));
  byId("btn-sb-info").addEventListener("click", () => void runAction("StatusBar.getInfo", () => StatusBar.getInfo()));
  byId("btn-kb-mode").addEventListener("click", () => void runAction("Keyboard.getResizeMode", () => Keyboard.getResizeMode()));
  byId("btn-kb-hide").addEventListener("click", () => void runAction("Keyboard.hide", () => Keyboard.hide()));
  byId("btn-splash-show").addEventListener("click", () =>
    void runAction("SplashScreen.show", () => SplashScreen.show({ autoHide: true, showDuration: 1200 })),
  );

  byId("btn-win-info").addEventListener("click", () => void runAction("OhosWindow.getWindowInfo", () => OhosWindow.getWindowInfo()));
  byId("btn-win-title").addEventListener("click", () =>
    void runAction("OhosWindow.setTitle", () => OhosWindow.setTitle({ title: "OHOS Capacitor 8 — 2in1 PC" })),
  );
  byId("btn-win-max").addEventListener("click", () => void runAction("OhosWindow.maximize", () => OhosWindow.maximize()));
  byId("btn-win-recover").addEventListener("click", () => void runAction("OhosWindow.recover", () => OhosWindow.recover()));
  byId("btn-win-decor-off").addEventListener("click", () =>
    void runAction("OhosWindow.setDecorVisible(false)", () => OhosWindow.setDecorVisible({ visible: false })),
  );
  byId("btn-win-decor-on").addEventListener("click", () =>
    void runAction("OhosWindow.setDecorVisible(true)", () => OhosWindow.setDecorVisible({ visible: true })),
  );
}

async function bootstrap(): Promise<void> {
  wireTabs();
  wireOneMultiEvents();
  wireButtons();
  // Match dark theme background with light status bar icons on HarmonyOS
  StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
  await refreshLiveDashboard();
  await Network.addListener("networkStatusChange", (status) => {
    byId("val-net").textContent = status.connected ? `在线 (${status.connectionType})` : "离线";
    appendLog("事件: networkStatusChange", status);
  });
  await App.addListener("appStateChange", (state) => appendLog("事件: appStateChange", state));
  await Keyboard.addListener("keyboardDidShow", (info) => appendLog("事件: keyboardDidShow", info));
  await OhosWindow.addListener("windowStateChange", (info) => appendLog("事件: windowStateChange", info));
  appendLog("就绪", "Kitchen Sink 已连接原生桥，点击上方按钮即可实时调用纯 ArkTS 原生能力。");
}

void bootstrap();
