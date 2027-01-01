import React, { useCallback, useEffect, useRef, useState } from "react";
import IonicCatalogTab from "./IonicCatalogTab";
import {
  IonApp,
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToast,
  IonToggle,
  IonToolbar,
  type RefresherEventDetail,
} from "@ionic/react";
import {
  cameraOutline,
  checkmarkCircleOutline,
  clipboardOutline,
  desktopOutline,
  folderOutline,
  globeOutline,
  hardwareChipOutline,
  homeOutline,
  imagesOutline,
  layersOutline,
  locateOutline,
  moonOutline,
  pulseOutline,
  radioButtonOnOutline,
  shareSocialOutline,
  terminalOutline,
} from "ionicons/icons";
import { ActionSheet, ActionSheetButtonStyle } from "@ohos-capacitor/action-sheet";
import { App } from "@ohos-capacitor/app";
import { AppLauncher } from "@ohos-capacitor/app-launcher";
import { BarcodeScanner, CapacitorBarcodeScannerTypeHintALLOption } from "@ohos-capacitor/barcode-scanner";
import { Browser } from "@ohos-capacitor/browser";
import { Camera, CameraResultType, CameraSource } from "@ohos-capacitor/camera";
import { Clipboard } from "@ohos-capacitor/clipboard";
import { Device } from "@ohos-capacitor/device";
import { Dialog } from "@ohos-capacitor/dialog";
import { Directory, Encoding, Filesystem } from "@ohos-capacitor/filesystem";
import { Geolocation } from "@ohos-capacitor/geolocation";
import { Haptics, ImpactStyle, NotificationType } from "@ohos-capacitor/haptics";
import { Keyboard } from "@ohos-capacitor/keyboard";
import { LiveUpdate } from "@ohos-capacitor/live-update";
import { LocalNotifications } from "@ohos-capacitor/local-notifications";
import { Network } from "@ohos-capacitor/network";
import { OhosWindow } from "@ohos-capacitor/ohos-window";
import { Preferences } from "@ohos-capacitor/preferences";
import { PrivacyScreen } from "@ohos-capacitor/privacy-screen";
import { ScreenOrientation } from "@ohos-capacitor/screen-orientation";
import { Share } from "@ohos-capacitor/share";
import { SplashScreen } from "@ohos-capacitor/splash-screen";
import { StatusBar, Style } from "@ohos-capacitor/status-bar";
import { Toast } from "@ohos-capacitor/toast";

type TabKey = "overview" | "hardware" | "storage" | "system" | "ui";

export default function IonicReactApp(): React.ReactElement {
  const contentRef = useRef<HTMLIonContentElement | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [isNative, setIsNative] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [deviceModel, setDeviceModel] = useState("读取中...");
  const [osLine, setOsLine] = useState("正在连接 Capacitor 8 WebMessagePort...");
  const [breakpointText, setBreakpointText] = useState("phone");
  const [windowText, setWindowText] = useState("--");
  const [batteryText, setBatteryText] = useState("--");
  const [networkText, setNetworkText] = useState("--");
  const [safeAreaText, setSafeAreaText] = useState("0/0/0/0");
  const [prefText, setPrefText] = useState("Ionic 8 React on HarmonyOS!");
  const [previewDataUrl, setPreviewDataUrl] = useState("");
  const [logSheetOpen, setLogSheetOpen] = useState(false);
  const [logText, setLogText] = useState("点击任意原生插件即可在此查看结构化返回结果。");
  const [lastAction, setLastAction] = useState("尚未调用");
  const [toastMsg, setToastMsg] = useState("");
  const [toastOpen, setToastOpen] = useState(false);
  const [embedTaps, setEmbedTaps] = useState(0);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastOpen(true);
  }, []);

  const recordResult = useCallback((title: string, data: unknown) => {
    setLastAction(title);
    const ts = new Date().toLocaleTimeString();
    setLogText(`[${ts}] ${title}\n${typeof data === "string" ? data : JSON.stringify(data, null, 2)}`);
  }, []);

  const applyDarkClass = useCallback((enabled: boolean) => {
    setDarkMode(enabled);
    const root = document.documentElement;
    root.classList.add("ohos-theme-switching");
    root.classList.toggle("ion-palette-dark", enabled);
    root.style.colorScheme = enabled ? "dark" : "light";
    // Force synchronous style flush so IonContent, IonToolbar and IonItem repaint on the exact same frame
    void root.offsetHeight;
    requestAnimationFrame(() => {
      root.classList.remove("ohos-theme-switching");
    });
    StatusBar.setStyle({ style: enabled ? Style.Dark : Style.Light }).catch(() => {});
  }, []);

  const callPlugin = useCallback(
    async (label: string, fn: () => Promise<unknown>, openSheet = true) => {
      try {
        const res = await fn();
        recordResult(`✓ ${label}`, res ?? "ok");
        showToast(`${label} 成功`);
        if (openSheet) setLogSheetOpen(true);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        recordResult(`✕ ${label}`, msg);
        showToast(`${label}: ${msg}`);
        if (openSheet) setLogSheetOpen(true);
      }
    },
    [recordResult, showToast],
  );

  const refreshTelemetry = useCallback(async () => {
    const cap = (globalThis as Record<string, unknown>)["Capacitor"] as
      | { isNativePlatform?: () => boolean }
      | undefined;
    setIsNative(Boolean(cap?.isNativePlatform?.()));
    try {
      const [info, bat, net, win] = await Promise.all([
        Device.getInfo(),
        Device.getBatteryInfo(),
        Network.getStatus(),
        OhosWindow.getWindowInfo(),
      ]);
      setDeviceModel(`${info.name ?? info.model} · ${info.manufacturer}`);
      setOsLine(`${info.osVersion} · API ${info.sdkApiVersion ?? "-"} · ${info.platform}`);
      setBatteryText(
        typeof bat.batteryLevel === "number" && bat.batteryLevel >= 0
          ? `${Math.round(bat.batteryLevel * 100)}%${bat.isCharging ? "⚡" : ""}`
          : "--",
      );
      setNetworkText(net.connected ? `在线(${net.connectionType})` : "离线");
      if (win.width > 0) setWindowText(`${win.width}×${win.height} vp`);
      setBreakpointText(info.deviceType ?? win.deviceType);
    } catch (err) {
      recordResult("初始化读取异常", String(err));
    }
  }, [recordResult]);

  useEffect(() => {
    applyDarkClass(false);
    const onWin = (ev: Event): void => {
      const d = (ev as CustomEvent<Record<string, unknown>>).detail ?? {};
      setBreakpointText(`${d["deviceType"] ?? "phone"} · ${String(d["breakpoint"] ?? "-").toUpperCase()}`);
      setWindowText(`${d["widthVp"] ?? "-"}×${d["heightVp"] ?? "-"} vp`);
    };
    const onSafe = (ev: Event): void => {
      const d = (ev as CustomEvent<Record<string, unknown>>).detail ?? {};
      setSafeAreaText(`${d["top"] ?? 0}/${d["right"] ?? 0}/${d["bottom"] ?? 0}/${d["left"] ?? 0}`);
    };
    const onEmbed = (ev: Event): void => {
      const d = (ev as CustomEvent<Record<string, unknown>>).detail ?? {};
      const taps = typeof d["taps"] === "number" ? d["taps"] : 0;
      setEmbedTaps(taps);
      showToast(`原生同层卡片回传点击 #${taps}`);
    };
    window.addEventListener("ohosWindowChange", onWin);
    window.addEventListener("ohosSafeAreaChange", onSafe);
    window.addEventListener("ohosNativeEmbedEvent", onEmbed);
    void refreshTelemetry();
    return () => {
      window.removeEventListener("ohosWindowChange", onWin);
      window.removeEventListener("ohosSafeAreaChange", onSafe);
      window.removeEventListener("ohosNativeEmbedEvent", onEmbed);
    };
  }, [applyDarkClass, refreshTelemetry, showToast]);

  const switchTab = (tab: TabKey): void => {
    setActiveTab(tab);
    void contentRef.current?.scrollToTop(0);
    Haptics.selectionChanged().catch(() => {});
  };

  const handleRefresh = async (ev: CustomEvent<RefresherEventDetail>): Promise<void> => {
    await Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    await refreshTelemetry();
    ev.detail.complete();
    showToast("已刷新原生状态");
  };

  const runDiagnostics = (): Promise<void> =>
    callPlugin("全插件一键体检", async () => {
      const app = await App.getInfo();
      const device = await Device.getInfo();
      const net = await Network.getStatus();
      await Preferences.set({ key: "diag_react", value: "ok" });
      const pref = await Preferences.get({ key: "diag_react" });
      await Filesystem.writeFile({ path: "diag_react.txt", data: "ok", directory: Directory.Cache, encoding: Encoding.UTF8, recursive: true });
      const fsRead = await Filesystem.readFile({ path: "diag_react.txt", directory: Directory.Cache, encoding: Encoding.UTF8 });
      await Filesystem.deleteFile({ path: "diag_react.txt", directory: Directory.Cache });
      const win = await OhosWindow.getWindowInfo();
      return { app, device, net, pref, fsRead, win };
    });

  const capturePhoto = (source: CameraSource): Promise<void> =>
    callPlugin(
      `Camera(${source})`,
      async () => {
        const photo = await Camera.getPhoto({ source, resultType: CameraResultType.DataUrl });
        if (photo.dataUrl) setPreviewDataUrl(photo.dataUrl);
        return { format: photo.format, hasDataUrl: Boolean(photo.dataUrl), path: photo.path };
      },
      false,
    );

  return (
    <IonApp>
      <IonHeader className="ohos-header">
        <IonToolbar>
          <IonTitle className="ohos-nav-title">ohos-capacitor</IonTitle>
          <IonButtons slot="end">
            <span className={`ohos-status-chip${isNative ? " is-native" : ""}`}>
              <span className="ohos-status-dot" />
              {isNative ? "HarmonyOS 原生" : "Web 预览"}
            </span>
          </IonButtons>
        </IonToolbar>
      </IonHeader>

      <IonContent ref={contentRef} fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={(e) => void handleRefresh(e)}>
          <IonRefresherContent pullingText="下拉刷新原生设备状态" refreshingSpinner="crescent" />
        </IonRefresher>

        {activeTab === "overview" && (
          <div className="ohos-page-pad">
            <div className="hero-banner">
              <div className="eyebrow">Ionic 8 + React 18 · Pure ArkTS Runtime</div>
              <h2>{deviceModel}</h2>
              <p>{osLine}</p>
              <div className="hero-pills">
                <span className="hero-pill">{breakpointText}</span>
                <span className="hero-pill">{windowText}</span>
                <span className="hero-pill">电量 {batteryText}</span>
                <span className="hero-pill">{networkText}</span>
                <span className="hero-pill">安全区 {safeAreaText}</span>
              </div>
            </div>

            <div className="ohos-section-title">快捷体验</div>
            <IonList inset className="ohos-group">
              <IonItem button detail onClick={() => void runDiagnostics()}>
                <span className="ohos-icon-badge blue" slot="start">
                  <IonIcon icon={pulseOutline} />
                </span>
                <IonLabel>
                  <h3>全插件一键体检</h3>
                  <p>并发调用 App / Device / Preferences / Filesystem / Network / Window</p>
                </IonLabel>
              </IonItem>
              <IonItem>
                <span className="ohos-icon-badge indigo" slot="start">
                  <IonIcon icon={moonOutline} />
                </span>
                <IonLabel>
                  <h3>深色模式</h3>
                  <p>同步鸿蒙系统状态栏</p>
                </IonLabel>
                <IonToggle
                  slot="end"
                  checked={darkMode}
                  onIonChange={(e) => {
                    applyDarkClass(e.detail.checked);
                    Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
                  }}
                />
              </IonItem>
              <IonItem button detail onClick={() => setLogSheetOpen(true)}>
                <span className="ohos-icon-badge cyan" slot="start">
                  <IonIcon icon={terminalOutline} />
                </span>
                <IonLabel>
                  <h3>原生桥实时日志</h3>
                  <p>鸿蒙半模态抽屉 · 最近调用：{lastAction}</p>
                </IonLabel>
              </IonItem>
            </IonList>

            <div className="ohos-section-title">核心原生查询</div>
            <IonList inset className="ohos-group">
              <IonItem button detail onClick={() => void callPlugin("App.getInfo", () => App.getInfo())}>
                <IonLabel>App.getInfo()</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("Device.getId", () => Device.getId())}>
                <IonLabel>Device.getId()（持久化安全 UUID）</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("Device.getLanguageTag", () => Device.getLanguageTag())}>
                <IonLabel>Device.getLanguageTag()</IonLabel>
              </IonItem>
            </IonList>
          </div>
        )}

        {activeTab === "hardware" && (
          <div className="ohos-page-pad">
            <div className="ohos-section-title">触觉反馈 · Haptics</div>
            <IonList inset className="ohos-group">
              <IonItem button onClick={() => void callPlugin("Haptics.impact(LIGHT)", () => Haptics.impact({ style: ImpactStyle.Light }))}>
                <span className="ohos-icon-badge blue" slot="start">
                  <IonIcon icon={radioButtonOnOutline} />
                </span>
                <IonLabel>轻触反馈 (Light · 15ms)</IonLabel>
              </IonItem>
              <IonItem button onClick={() => void callPlugin("Haptics.impact(HEAVY)", () => Haptics.impact({ style: ImpactStyle.Heavy }))}>
                <span className="ohos-icon-badge amber" slot="start">
                  <IonIcon icon={radioButtonOnOutline} />
                </span>
                <IonLabel>重击反馈 (Heavy · 50ms)</IonLabel>
              </IonItem>
              <IonItem button onClick={() => void callPlugin("Haptics.notification(SUCCESS)", () => Haptics.notification({ type: NotificationType.Success }))}>
                <span className="ohos-icon-badge green" slot="start">
                  <IonIcon icon={checkmarkCircleOutline} />
                </span>
                <IonLabel>成功通知震动 (Notification)</IonLabel>
              </IonItem>
            </IonList>

            <div className="ohos-section-title">相机、扫码与原生交互</div>
            <IonList inset className="ohos-group">
              <IonItem button detail onClick={() => void capturePhoto(CameraSource.Camera)}>
                <span className="ohos-icon-badge blue" slot="start">
                  <IonIcon icon={cameraOutline} />
                </span>
                <IonLabel>调用系统相机拍照</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void capturePhoto(CameraSource.Photos)}>
                <span className="ohos-icon-badge cyan" slot="start">
                  <IonIcon icon={imagesOutline} />
                </span>
                <IonLabel>从系统图库选图并预览</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("BarcodeScanner.scanBarcode", () => BarcodeScanner.scanBarcode({ hint: CapacitorBarcodeScannerTypeHintALLOption.ALL }))}>
                <span className="ohos-icon-badge indigo" slot="start">
                  <IonIcon icon={cameraOutline} />
                </span>
                <IonLabel>
                  <h3>Scan Kit 扫码 (BarcodeScanner)</h3>
                  <p>鸿蒙零权限系统扫码 · @kit.ScanKit</p>
                </IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("Dialog.confirm", () => Dialog.confirm({ title: "原生确认框", message: "这是纯 ArkTS promptAction.showDialog 弹窗！" }))}>
                <IonLabel>原生 Dialog.confirm() 对话框</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("Dialog.prompt", () => Dialog.prompt({ title: "原生输入框", message: "请输入你的鸿蒙昵称", inputPlaceholder: "输入内容...", inputText: "HarmonyOS" }))}>
                <IonLabel>原生 Dialog.prompt() 输入弹窗</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("Toast.show", () => Toast.show({ text: "来自鸿蒙原生 Toast 的消息！", duration: "short" }), false)}>
                <IonLabel>原生 Toast.show() 轻提示</IonLabel>
              </IonItem>
              <IonItem
                button
                detail
                onClick={() =>
                  void callPlugin("ActionSheet.showActions", () =>
                    ActionSheet.showActions({
                      title: "原生操作菜单",
                      options: [
                        { title: "分享到社区", style: ActionSheetButtonStyle.Default },
                        { title: "删除缓存", style: ActionSheetButtonStyle.Destructive },
                        { title: "取消", style: ActionSheetButtonStyle.Cancel },
                      ],
                    }),
                  )
                }
              >
                <IonLabel>原生 ActionSheet 操作表</IonLabel>
              </IonItem>
            </IonList>
            {previewDataUrl && (
              <div style={{ padding: "0 16px" }}>
                <img src={previewDataUrl} className="photo-preview" alt="Captured photo preview" />
              </div>
            )}

            <div className="ohos-section-title">剪贴板、定位、分享与浏览器</div>
            <IonList inset className="ohos-group">
              <IonItem
                button
                detail
                onClick={() =>
                  void callPlugin("Clipboard 写入并回读", async () => {
                    const text = `OHOS Capacitor 8 React · ${new Date().toLocaleTimeString()}`;
                    await Clipboard.write({ string: text });
                    return await Clipboard.read();
                  })
                }
              >
                <span className="ohos-icon-badge blue" slot="start">
                  <IonIcon icon={clipboardOutline} />
                </span>
                <IonLabel>
                  <h3>Clipboard 写入并回读</h3>
                  <p>调用 @kit.BasicServicesKit pasteboard</p>
                </IonLabel>
              </IonItem>
              <IonItem
                button
                detail
                onClick={() =>
                  void callPlugin("Geolocation.getCurrentPosition", async () => {
                    await Geolocation.requestPermissions().catch(() => {});
                    return await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 8000 });
                  })
                }
              >
                <span className="ohos-icon-badge green" slot="start">
                  <IonIcon icon={locateOutline} />
                </span>
                <IonLabel>
                  <h3>Geolocation 申请权限并获取坐标</h3>
                  <p>调用 @kit.LocationKit geoLocationManager</p>
                </IonLabel>
              </IonItem>
              <IonItem
                button
                detail
                onClick={() =>
                  void callPlugin(
                    "Share.share",
                    () =>
                      Share.share({
                        title: "ohos-capacitor",
                        text: "100% 纯 ArkTS Capacitor 8 鸿蒙全场景构建引擎",
                        url: "https://github.com/worryzyy/ohos-capacitor",
                      }),
                    false,
                  )
                }
              >
                <span className="ohos-icon-badge indigo" slot="start">
                  <IonIcon icon={shareSocialOutline} />
                </span>
                <IonLabel>
                  <h3>Share 拉起鸿蒙系统分享面板</h3>
                  <p>调用 @kit.ShareKit systemShare</p>
                </IonLabel>
              </IonItem>
              <IonItem
                button
                detail
                onClick={() =>
                  void callPlugin("Browser.open", () => Browser.open({ url: "https://github.com/worryzyy/ohos-capacitor" }), false)
                }
              >
                <span className="ohos-icon-badge cyan" slot="start">
                  <IonIcon icon={globeOutline} />
                </span>
                <IonLabel>
                  <h3>Browser 打开外部网页</h3>
                  <p>https://github.com/worryzyy/ohos-capacitor</p>
                </IonLabel>
              </IonItem>
            </IonList>
          </div>
        )}

        {activeTab === "storage" && (
          <div className="ohos-page-pad">
            <div className="ohos-section-title">Preferences 键值持久化</div>
            <IonList inset className="ohos-group">
              <IonItem>
                <IonInput
                  label="内容"
                  labelPlacement="stacked"
                  value={prefText}
                  onIonInput={(e) => setPrefText(String(e.detail.value ?? ""))}
                  placeholder="输入文本..."
                />
              </IonItem>
              <IonItem
                button
                detail
                onClick={() =>
                  void callPlugin("Preferences.set", async () => {
                    await Preferences.set({ key: "ionic_react_note", value: prefText });
                    return { saved: prefText };
                  })
                }
              >
                <IonLabel color="primary">写入 Preferences.set()</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("Preferences.get", () => Preferences.get({ key: "ionic_react_note" }))}>
                <IonLabel>读取 Preferences.get()</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("Preferences.keys", () => Preferences.keys())}>
                <IonLabel>列出全部键 Preferences.keys()</IonLabel>
              </IonItem>
            </IonList>

            <div className="ohos-section-title">Filesystem 沙箱与安全校验</div>
            <IonList inset className="ohos-group">
              <IonItem
                button
                detail
                onClick={() =>
                  void callPlugin("Filesystem 读写闭环", async () => {
                    const w = await Filesystem.writeFile({
                      path: "react-demo/note.txt",
                      data: "Hello from Ionic 8 React on HarmonyOS!",
                      directory: Directory.Documents,
                      encoding: Encoding.UTF8,
                      recursive: true,
                    });
                    const r = await Filesystem.readFile({
                      path: "react-demo/note.txt",
                      directory: Directory.Documents,
                      encoding: Encoding.UTF8,
                    });
                    await Filesystem.deleteFile({ path: "react-demo/note.txt", directory: Directory.Documents });
                    return { write: w, read: r };
                  })
                }
              >
                <IonLabel>写入 → 读取 → 删除闭环</IonLabel>
              </IonItem>
              <IonItem
                button
                detail
                onClick={() =>
                  void callPlugin("沙箱越权拦截测试", async () => {
                    try {
                      await Filesystem.readFile({ path: "../../etc/passwd", directory: Directory.Data, encoding: Encoding.UTF8 });
                      return { blocked: false };
                    } catch (err) {
                      return { blocked: true, reason: err instanceof Error ? err.message : String(err) };
                    }
                  })
                }
              >
                <IonLabel color="danger">越权攻击测试（拦截 ../../etc/passwd）</IonLabel>
              </IonItem>
            </IonList>
          </div>
        )}

        {activeTab === "system" && (
          <div className="ohos-page-pad">
            <div className="ohos-section-title">状态栏、开屏页与键盘</div>
            <IonList inset className="ohos-group">
              <IonItem button detail onClick={() => void callPlugin("StatusBar.getInfo", () => StatusBar.getInfo())}>
                <IonLabel>StatusBar.getInfo()</IonLabel>
              </IonItem>
              <IonItem
                button
                detail
                onClick={() => void callPlugin("SplashScreen.show", () => SplashScreen.show({ autoHide: true, showDuration: 1200 }), false)}
              >
                <IonLabel>原生 ArkUI SplashScreen (1.2s)</IonLabel>
              </IonItem>
              <IonItem>
                <IonInput placeholder="点击测试单源键盘避让..." />
                <IonButton slot="end" fill="clear" onClick={() => void callPlugin("Keyboard.hide", () => Keyboard.hide(), false)}>
                  收起
                </IonButton>
              </IonItem>
            </IonList>

            <div className="ohos-section-title">隐私保护、方向、通知与热更新</div>
            <IonList inset className="ohos-group">
              <IonItem button detail onClick={() => void callPlugin("PrivacyScreen.enable", async () => { await PrivacyScreen.enable(); return await PrivacyScreen.isEnabled(); })}>
                <IonLabel>开启防截屏保护 (PrivacyScreen.enable)</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("PrivacyScreen.disable", async () => { await PrivacyScreen.disable(); return await PrivacyScreen.isEnabled(); })}>
                <IonLabel>关闭防截屏保护 (PrivacyScreen.disable)</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("ScreenOrientation.orientation", () => ScreenOrientation.orientation())}>
                <IonLabel>查询屏幕方向 (ScreenOrientation)</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("LocalNotifications.schedule", async () => { await LocalNotifications.requestPermissions(); return await LocalNotifications.schedule({ notifications: [{ id: 1001, title: "OHOS Capacitor 8", body: "纯 ArkTS 本地通知推送成功！" }] }); })}>
                <IonLabel>发送本地通知 (LocalNotifications)</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("AppLauncher.canOpenUrl", () => AppLauncher.canOpenUrl({ url: "https://github.com/worryzyy/ohos-capacitor" }))}>
                <IonLabel>检测外部链接可打开 (AppLauncher)</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("LiveUpdate.current & list", async () => ({ current: await LiveUpdate.current(), bundles: (await LiveUpdate.list()).bundles }))}>
                <IonLabel>OTA 热更新状态查询 (LiveUpdate)</IonLabel>
              </IonItem>
            </IonList>

            <div className="ohos-section-title">ArkWeb 原生同层渲染 · NativeEmbed</div>
            <IonList inset className="ohos-group">
              <IonItem>
                <div style={{ width: "100%", padding: "12px 0" }}>
                  <div style={{ fontSize: "12.5px", color: "var(--ohos-text-secondary)", marginBottom: "10px", lineHeight: 1.5 }}>
                    下方卡片由纯 ArkTS <code>BuilderNode (RENDER_TYPE_TEXTURE)</code> 直接渲染进 HTML DOM 流，原生点击回传计数：<strong>{embedTaps}</strong>
                  </div>
                  <embed
                    id="demo-native-card"
                    type="native/card"
                    style={{ width: "100%", height: "148px", display: "block", borderRadius: "16px" }}
                    {...({
                      title: "ArkUI 同层原生卡片",
                      subtitle: "直接嵌入 WebView DOM 流 · 支持触摸事件与 JS 双向通信",
                      badge: "SAME-LAYER",
                      accent: "#0A59F7",
                    } as Record<string, string>)}
                  />
                </div>
              </IonItem>
            </IonList>

            <div className="ohos-section-title">鸿蒙 2in1 PC 多窗控制 · OhosWindow</div>
            <IonList inset className="ohos-group">
              <IonItem button detail onClick={() => void callPlugin("OhosWindow.getWindowInfo", () => OhosWindow.getWindowInfo())}>
                <IonLabel>获取窗口 vp 尺寸与形态</IonLabel>
              </IonItem>
              <IonItem
                button
                detail
                onClick={() => void callPlugin("OhosWindow.setTitle", () => OhosWindow.setTitle({ title: "Ionic 8 React · HarmonyOS PC" }), false)}
              >
                <IonLabel>设置桌面窗口标题</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("OhosWindow.maximize", () => OhosWindow.maximize(), false)}>
                <IonLabel>最大化窗口</IonLabel>
              </IonItem>
              <IonItem button detail onClick={() => void callPlugin("OhosWindow.recover", () => OhosWindow.recover(), false)}>
                <IonLabel>还原窗口</IonLabel>
              </IonItem>
            </IonList>
          </div>
        )}

        {activeTab === "ui" && <IonicCatalogTab onToast={showToast} />}
      </IonContent>

      <IonFooter className="ohos-tab-footer">
        <nav className="ohos-tab-bar" role="tablist" aria-label="主导航">
          {(
            [
              { key: "overview", label: "总览", icon: homeOutline },
              { key: "hardware", label: "硬件", icon: hardwareChipOutline },
              { key: "storage", label: "存储", icon: folderOutline },
              { key: "system", label: "系统", icon: desktopOutline },
              { key: "ui", label: "组件", icon: layersOutline },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={activeTab === item.key}
              className={`ohos-tab-btn${activeTab === item.key ? " is-active" : ""}`}
              onClick={() => switchTab(item.key)}
            >
              <IonIcon icon={item.icon} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </IonFooter>

      <IonModal
        isOpen={logSheetOpen}
        initialBreakpoint={0.6}
        breakpoints={[0, 0.6, 0.92]}
        onDidDismiss={() => setLogSheetOpen(false)}
      >
        <IonHeader>
          <IonToolbar>
            <IonTitle>原生桥实时返回</IonTitle>
            <IonButtons slot="end">
              <IonButton onClick={() => setLogSheetOpen(false)}>关闭</IonButton>
            </IonButtons>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <pre className="json-sheet">{logText}</pre>
        </IonContent>
      </IonModal>

      <IonToast
        isOpen={toastOpen}
        message={toastMsg}
        duration={1800}
        position="top"
        onDidDismiss={() => setToastOpen(false)}
      />
    </IonApp>
  );
}
