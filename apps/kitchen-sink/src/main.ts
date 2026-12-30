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
  if (!el) throw new Error(`Missing element #${id}`);
  return el;
}

const logEl = byId("log-output");

function appendLog(label: string, payload: unknown): void {
  const ts = new Date().toLocaleTimeString();
  const formatted =
    typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
  logEl.textContent = `[${ts}] ${label}\n${formatted}\n\n${logEl.textContent ?? ""}`.slice(0, 12000);
}

async function runAction(label: string, fn: () => Promise<unknown>): Promise<void> {
  try {
    const res = await fn();
    appendLog(`OK: ${label}`, res ?? "done");
  } catch (err) {
    appendLog(`ERR: ${label}`, err instanceof Error ? err.message : String(err));
  }
}

function wireNavigation(): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>(".nav-btn");
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset["section"];
      buttons.forEach((b) => b.classList.toggle("active", b === btn));
      document.querySelectorAll<HTMLElement>(".panel").forEach((p) => {
        p.classList.toggle("active", p.id === `sec-${target}`);
      });
    });
  });
}

function wireOneMultiEvents(): void {
  window.addEventListener("ohosWindowChange", (ev: Event) => {
    const detail = (ev as CustomEvent<Record<string, unknown>>).detail ?? {};
    byId("val-breakpoint").textContent = String(detail["breakpoint"] ?? "-");
    byId("val-window").textContent = `${detail["widthVp"] ?? "?"} × ${detail["heightVp"] ?? "?"}`;
  });

  window.addEventListener("ohosSafeAreaChange", (ev: Event) => {
    const d = (ev as CustomEvent<Record<string, unknown>>).detail ?? {};
    byId("val-safearea").textContent = `${d["top"] ?? 0} / ${d["right"] ?? 0} / ${d["bottom"] ?? 0} / ${d["left"] ?? 0}`;
  });
}

async function refreshTelemetry(): Promise<void> {
  const cap = (globalThis as Record<string, unknown>)["Capacitor"] as
    | { getPlatform?: () => string }
    | undefined;
  byId("val-platform").textContent = cap?.getPlatform ? cap.getPlatform() : "web";

  try {
    const net = await Network.getStatus();
    byId("val-network").textContent = `${net.connected ? "online" : "offline"} (${net.connectionType})`;
  } catch {
    byId("val-network").textContent = "unavailable";
  }
}

async function runSmokeDiagnostics(): Promise<void> {
  const summary: Record<string, unknown> = {};
  summary["app"] = await App.getInfo();
  summary["state"] = await App.getState();
  summary["device"] = await Device.getInfo();
  summary["battery"] = await Device.getBatteryInfo();
  summary["language"] = await Device.getLanguageTag();
  summary["network"] = await Network.getStatus();

  await Preferences.set({ key: "smoke_key", value: "ohos-cap-8" });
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
  appendLog("Smoke Diagnostics Summary", summary);
}

function wireButtons(): void {
  byId("btn-clear-log").addEventListener("click", () => {
    logEl.textContent = "";
  });
  byId("btn-run-all").addEventListener("click", () => void runAction("Smoke Diagnostics", runSmokeDiagnostics));
  byId("btn-app-info").addEventListener("click", () => void runAction("App.getInfo", () => App.getInfo()));
  byId("btn-app-state").addEventListener("click", () => void runAction("App.getState", () => App.getState()));
  byId("btn-device-info").addEventListener("click", () => void runAction("Device.getInfo", () => Device.getInfo()));
  byId("btn-device-id").addEventListener("click", () => void runAction("Device.getId", () => Device.getId()));
  byId("btn-device-battery").addEventListener("click", () => void runAction("Device.getBatteryInfo", () => Device.getBatteryInfo()));
  byId("btn-device-lang").addEventListener("click", () => void runAction("Device.getLanguageTag", () => Device.getLanguageTag()));
  byId("btn-net-status").addEventListener("click", () => void runAction("Network.getStatus", () => Network.getStatus()));

  byId("btn-pref-roundtrip").addEventListener("click", () =>
    void runAction("Preferences Roundtrip", async () => {
      await Preferences.set({ key: "demo", value: `val-${Date.now()}` });
      const got = await Preferences.get({ key: "demo" });
      const keys = await Preferences.keys();
      return { got, keys };
    }),
  );

  byId("btn-fs-roundtrip").addEventListener("click", () =>
    void runAction("Filesystem Roundtrip", async () => {
      const writeRes = await Filesystem.writeFile({
        path: "notes/hello.txt",
        data: "Pure ArkTS Capacitor 8",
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
    void runAction("Filesystem Traversal Block Check", async () => {
      try {
        await Filesystem.readFile({ path: "../../etc/passwd", directory: Directory.Data, encoding: Encoding.UTF8 });
        return { blocked: false };
      } catch (err) {
        return { blocked: true, error: err instanceof Error ? err.message : String(err) };
      }
    }),
  );

  byId("btn-sb-dark").addEventListener("click", () => void runAction("StatusBar Dark", () => StatusBar.setStyle({ style: Style.Dark })));
  byId("btn-sb-light").addEventListener("click", () => void runAction("StatusBar Light", () => StatusBar.setStyle({ style: Style.Light })));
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
  wireNavigation();
  wireOneMultiEvents();
  wireButtons();
  await refreshTelemetry();
  await Network.addListener("networkStatusChange", (status) => {
    byId("val-network").textContent = `${status.connected ? "online" : "offline"} (${status.connectionType})`;
    appendLog("Event: networkStatusChange", status);
  });
  await App.addListener("appStateChange", (state) => appendLog("Event: appStateChange", state));
  await Keyboard.addListener("keyboardDidShow", (info) => appendLog("Event: keyboardDidShow", info));
  await OhosWindow.addListener("windowStateChange", (info) => appendLog("Event: windowStateChange", info));
  appendLog("Bootstrap", "Kitchen Sink initialized and listening for native events.");
}

void bootstrap();
