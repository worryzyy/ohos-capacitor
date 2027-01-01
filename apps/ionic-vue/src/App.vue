<template>
  <ion-app>
    <ion-header class="ohos-header">
      <ion-toolbar>
        <ion-title class="ohos-nav-title">ohos-capacitor</ion-title>
        <ion-buttons slot="end">
          <span :class="['ohos-status-chip', { 'is-native': isNative }]">
            <span class="ohos-status-dot" />
            {{ isNative ? 'HarmonyOS 原生' : 'Web 预览' }}
          </span>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content ref="contentRef" fullscreen>
      <ion-refresher slot="fixed" @ionRefresh="onRefresh">
        <ion-refresher-content pulling-text="下拉刷新原生设备状态" refreshing-spinner="crescent" />
      </ion-refresher>

      <!-- TAB 1: Overview -->
      <div v-show="activeTab === 'overview'" class="ohos-page-pad">
        <div class="hero-banner">
          <div class="eyebrow">Ionic 8 + Vue 3 · Pure ArkTS Runtime</div>
          <h2>{{ deviceModel }}</h2>
          <p>{{ osLine }}</p>
          <div class="hero-pills">
            <span class="hero-pill">{{ breakpointText }}</span>
            <span class="hero-pill">{{ windowText }}</span>
            <span class="hero-pill">电量 {{ batteryText }}</span>
            <span class="hero-pill">{{ networkText }}</span>
            <span class="hero-pill">安全区 {{ safeAreaText }}</span>
          </div>
        </div>

        <div class="ohos-section-title">快捷体验</div>
        <ion-list inset class="ohos-group">
          <ion-item button detail @click="runDiagnostics">
            <span class="ohos-icon-badge blue" slot="start">
              <ion-icon :icon="pulseOutline" />
            </span>
            <ion-label>
              <h3>全插件一键体检</h3>
              <p>并发调用 App / Device / Preferences / Filesystem / Network / Window</p>
            </ion-label>
          </ion-item>
          <ion-item>
            <span class="ohos-icon-badge indigo" slot="start">
              <ion-icon :icon="moonOutline" />
            </span>
            <ion-label>
              <h3>深色模式</h3>
              <p>同步鸿蒙系统状态栏</p>
            </ion-label>
            <ion-toggle slot="end" :checked="darkMode" @ionChange="toggleDarkMode($event.detail.checked)" />
          </ion-item>
          <ion-item button detail @click="openLogSheet">
            <span class="ohos-icon-badge cyan" slot="start">
              <ion-icon :icon="terminalOutline" />
            </span>
            <ion-label>
              <h3>原生桥实时日志</h3>
              <p>鸿蒙半模态抽屉 · 最近调用：{{ lastAction }}</p>
            </ion-label>
          </ion-item>
        </ion-list>

        <div class="ohos-section-title">核心原生查询</div>
        <ion-list inset class="ohos-group">
          <ion-item button detail @click="callPlugin('App.getInfo', () => App.getInfo())">
            <ion-label>App.getInfo()</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('Device.getId', () => Device.getId())">
            <ion-label>Device.getId()（持久化安全 UUID）</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('Device.getLanguageTag', () => Device.getLanguageTag())">
            <ion-label>Device.getLanguageTag()</ion-label>
          </ion-item>
        </ion-list>
      </div>

      <!-- TAB 2: Tier 2 Hardware -->
      <div v-show="activeTab === 'hardware'" class="ohos-page-pad">
        <div class="ohos-section-title">触觉反馈 · Haptics</div>
        <ion-list inset class="ohos-group">
          <ion-item button @click="callPlugin('Haptics.impact(LIGHT)', () => Haptics.impact({ style: ImpactStyle.Light }))">
            <span class="ohos-icon-badge blue" slot="start">
              <ion-icon :icon="radioButtonOnOutline" />
            </span>
            <ion-label>轻触反馈 (Light · 15ms)</ion-label>
          </ion-item>
          <ion-item button @click="callPlugin('Haptics.impact(HEAVY)', () => Haptics.impact({ style: ImpactStyle.Heavy }))">
            <span class="ohos-icon-badge amber" slot="start">
              <ion-icon :icon="radioButtonOnOutline" />
            </span>
            <ion-label>重击反馈 (Heavy · 50ms)</ion-label>
          </ion-item>
          <ion-item button @click="callPlugin('Haptics.notification(SUCCESS)', () => Haptics.notification({ type: NotificationType.Success }))">
            <span class="ohos-icon-badge green" slot="start">
              <ion-icon :icon="checkmarkCircleOutline" />
            </span>
            <ion-label>成功通知震动 (Notification)</ion-label>
          </ion-item>
        </ion-list>

        <div class="ohos-section-title">相机与图库 · 鸿蒙零权限系统选择器</div>
        <ion-list inset class="ohos-group">
          <ion-item button detail @click="capturePhoto(CameraSource.Camera)">
            <span class="ohos-icon-badge blue" slot="start">
              <ion-icon :icon="cameraOutline" />
            </span>
            <ion-label>调用系统相机拍照</ion-label>
          </ion-item>
          <ion-item button detail @click="capturePhoto(CameraSource.Photos)">
            <span class="ohos-icon-badge cyan" slot="start">
              <ion-icon :icon="imagesOutline" />
            </span>
            <ion-label>从系统图库选图并预览</ion-label>
          </ion-item>
        </ion-list>
        <div v-if="previewDataUrl" style="padding: 0 16px;">
          <img :src="previewDataUrl" class="photo-preview" alt="Captured photo preview" />
        </div>

        <div class="ohos-section-title">剪贴板、定位、分享与浏览器</div>
        <ion-list inset class="ohos-group">
          <ion-item button detail @click="testClipboard">
            <span class="ohos-icon-badge blue" slot="start">
              <ion-icon :icon="clipboardOutline" />
            </span>
            <ion-label>
              <h3>Clipboard 写入并回读</h3>
              <p>调用 @kit.BasicServicesKit pasteboard</p>
            </ion-label>
          </ion-item>
          <ion-item button detail @click="testGeolocation">
            <span class="ohos-icon-badge green" slot="start">
              <ion-icon :icon="locateOutline" />
            </span>
            <ion-label>
              <h3>Geolocation 申请权限并获取坐标</h3>
              <p>调用 @kit.LocationKit geoLocationManager</p>
            </ion-label>
          </ion-item>
          <ion-item button detail @click="testShare">
            <span class="ohos-icon-badge indigo" slot="start">
              <ion-icon :icon="shareSocialOutline" />
            </span>
            <ion-label>
              <h3>Share 拉起鸿蒙系统分享面板</h3>
              <p>调用 @kit.ShareKit systemShare</p>
            </ion-label>
          </ion-item>
          <ion-item button detail @click="testBrowser">
            <span class="ohos-icon-badge cyan" slot="start">
              <ion-icon :icon="globeOutline" />
            </span>
            <ion-label>
              <h3>Browser 打开外部网页</h3>
              <p>https://github.com/worryzyy/ohos-capacitor</p>
            </ion-label>
          </ion-item>
        </ion-list>
      </div>

      <!-- TAB 3: Storage -->
      <div v-show="activeTab === 'storage'" class="ohos-page-pad">
        <div class="ohos-section-title">Preferences 键值持久化</div>
        <ion-list inset class="ohos-group">
          <ion-item>
            <ion-input
              :value="prefText"
              @ionInput="prefText = String($event.detail.value ?? '')"
              label="内容"
              label-placement="stacked"
              placeholder="输入文本..."
            />
          </ion-item>
          <ion-item button detail @click="savePref">
            <ion-label color="primary">写入 Preferences.set()</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('Preferences.get', () => Preferences.get({ key: 'ionic_vue_note' }))">
            <ion-label>读取 Preferences.get()</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('Preferences.keys', () => Preferences.keys())">
            <ion-label>列出全部键 Preferences.keys()</ion-label>
          </ion-item>
        </ion-list>

        <div class="ohos-section-title">Filesystem 沙箱与安全校验</div>
        <ion-list inset class="ohos-group">
          <ion-item button detail @click="testFilesystemRoundtrip">
            <ion-label>写入 → 读取 → 删除闭环</ion-label>
          </ion-item>
          <ion-item button detail @click="testFilesystemTraversal">
            <ion-label color="danger">越权攻击测试（拦截 ../../etc/passwd）</ion-label>
          </ion-item>
        </ion-list>
      </div>

      <!-- TAB 4: System & 2in1 PC -->
      <div v-show="activeTab === 'system'" class="ohos-page-pad">
        <div class="ohos-section-title">状态栏、开屏页与键盘</div>
        <ion-list inset class="ohos-group">
          <ion-item button detail @click="callPlugin('StatusBar.getInfo', () => StatusBar.getInfo())">
            <ion-label>StatusBar.getInfo()</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('SplashScreen.show', () => SplashScreen.show({ autoHide: true, showDuration: 1200 }))">
            <ion-label>原生 ArkUI SplashScreen (1.2s)</ion-label>
          </ion-item>
          <ion-item>
            <ion-input placeholder="点击测试单源键盘避让..." />
            <ion-button slot="end" fill="clear" @click="callPlugin('Keyboard.hide', () => Keyboard.hide())">收起</ion-button>
          </ion-item>
        </ion-list>

        <div class="ohos-section-title">隐私保护、交互、扫码、通知与热更新</div>
        <ion-list inset class="ohos-group">
          <ion-item button detail @click="callPlugin('PrivacyScreen.enable', async () => { await PrivacyScreen.enable(); return await PrivacyScreen.isEnabled(); })">
            <ion-label>开启防截屏保护 (PrivacyScreen.enable)</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('PrivacyScreen.disable', async () => { await PrivacyScreen.disable(); return await PrivacyScreen.isEnabled(); })">
            <ion-label>关闭防截屏保护 (PrivacyScreen.disable)</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('Dialog.confirm', () => Dialog.confirm({ title: '原生确认框', message: '来自 Ionic 8 Vue + 纯 ArkTS DialogPlugin！' }))">
            <ion-label>原生 Dialog.confirm()</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('Toast.show', () => Toast.show({ text: '纯 ArkTS 原生 Toast！' }), false)">
            <ion-label>原生 Toast.show()</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('BarcodeScanner.scanBarcode', () => BarcodeScanner.scanBarcode({ hint: CapacitorBarcodeScannerTypeHintALLOption.ALL }))">
            <ion-label>Scan Kit 零权限扫码 (BarcodeScanner)</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('ScreenOrientation.orientation', () => ScreenOrientation.orientation())">
            <ion-label>查询屏幕方向 (ScreenOrientation)</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('LocalNotifications.schedule', async () => { await LocalNotifications.requestPermissions(); return await LocalNotifications.schedule({ notifications: [{ id: 1002, title: 'OHOS Capacitor 8', body: '纯 ArkTS Vue 本地通知推送成功！' }] }); })">
            <ion-label>发送本地通知 (LocalNotifications)</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('AppLauncher.canOpenUrl', () => AppLauncher.canOpenUrl({ url: 'https://github.com/worryzyy/ohos-capacitor' }))">
            <ion-label>检测外部链接可打开 (AppLauncher)</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('LiveUpdate.current & list', async () => ({ current: await LiveUpdate.current(), bundles: (await LiveUpdate.list()).bundles }))">
            <ion-label>OTA 热更新状态查询 (LiveUpdate)</ion-label>
          </ion-item>
        </ion-list>

        <div class="ohos-section-title">ArkWeb 原生同层渲染 · NativeEmbed</div>
        <ion-list inset class="ohos-group">
          <ion-item>
            <div style="width: 100%; padding: 12px 0">
              <div style="font-size: 12.5px; color: var(--ohos-text-secondary); margin-bottom: 10px; line-height: 1.5">
                下方卡片由纯 ArkTS <code>BuilderNode (RENDER_TYPE_TEXTURE)</code> 直接渲染进 HTML DOM 流，原生点击回传计数：<strong>{{ embedTaps }}</strong>
              </div>
              <embed
                id="demo-native-card-vue"
                type="native/card"
                title="ArkUI 同层原生卡片"
                subtitle="直接嵌入 WebView DOM 流 · 支持触摸事件与 JS 双向通信"
                badge="SAME-LAYER"
                accent="#0A59F7"
                style="width: 100%; height: 148px; display: block; border-radius: 16px"
              />
            </div>
          </ion-item>
        </ion-list>

        <div class="ohos-section-title">鸿蒙 2in1 PC 多窗控制 · OhosWindow</div>
        <ion-list inset class="ohos-group">
          <ion-item button detail @click="callPlugin('OhosWindow.getWindowInfo', () => OhosWindow.getWindowInfo())">
            <ion-label>获取窗口 vp 尺寸与形态</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('OhosWindow.setTitle', () => OhosWindow.setTitle({ title: 'Ionic 8 Vue · HarmonyOS PC' }))">
            <ion-label>设置桌面窗口标题</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('OhosWindow.maximize', () => OhosWindow.maximize())">
            <ion-label>最大化窗口</ion-label>
          </ion-item>
          <ion-item button detail @click="callPlugin('OhosWindow.recover', () => OhosWindow.recover())">
            <ion-label>还原窗口</ion-label>
          </ion-item>
        </ion-list>
      </div>

      <!-- TAB 5: All Ionic 8.8 UI Components Showcase -->
      <div v-show="activeTab === 'ui'">
        <IonicCatalogTab @toast="showToast" />
      </div>
    </ion-content>

    <ion-footer class="ohos-tab-footer">
      <nav class="ohos-tab-bar" role="tablist" aria-label="主导航">
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'overview'"
          :class="['ohos-tab-btn', { 'is-active': activeTab === 'overview' }]"
          @click="switchTab('overview')"
        >
          <ion-icon :icon="homeOutline" />
          <span>总览</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'hardware'"
          :class="['ohos-tab-btn', { 'is-active': activeTab === 'hardware' }]"
          @click="switchTab('hardware')"
        >
          <ion-icon :icon="hardwareChipOutline" />
          <span>硬件</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'storage'"
          :class="['ohos-tab-btn', { 'is-active': activeTab === 'storage' }]"
          @click="switchTab('storage')"
        >
          <ion-icon :icon="folderOutline" />
          <span>存储</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'system'"
          :class="['ohos-tab-btn', { 'is-active': activeTab === 'system' }]"
          @click="switchTab('system')"
        >
          <ion-icon :icon="desktopOutline" />
          <span>系统</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'ui'"
          :class="['ohos-tab-btn', { 'is-active': activeTab === 'ui' }]"
          @click="switchTab('ui')"
        >
          <ion-icon :icon="layersOutline" />
          <span>组件</span>
        </button>
      </nav>
    </ion-footer>

    <!-- Native iOS/HarmonyOS Bottom Sheet Modal -->
    <ion-modal :is-open="logSheetOpen" :initial-breakpoint="0.6" :breakpoints="[0, 0.6, 0.92]" @didDismiss="logSheetOpen = false">
      <ion-header>
        <ion-toolbar>
          <ion-title>原生桥实时返回</ion-title>
          <ion-buttons slot="end">
            <ion-button @click="logSheetOpen = false">关闭</ion-button>
          </ion-buttons>
        </ion-toolbar>
      </ion-header>
      <ion-content class="ion-padding">
        <pre class="json-sheet">{{ logText }}</pre>
      </ion-content>
    </ion-modal>

    <ion-toast :is-open="toastOpen" :message="toastMsg" :duration="1800" position="top" @didDismiss="toastOpen = false" />
  </ion-app>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import IonicCatalogTab from "./IonicCatalogTab.vue";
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
} from "@ionic/vue";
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

const contentRef = ref<{ $el?: { scrollToTop?: (duration?: number) => Promise<void> } } | null>(null);
const activeTab = ref<"overview" | "hardware" | "storage" | "system" | "ui">("overview");
const isNative = ref(false);
const darkMode = ref(false);
const deviceModel = ref("读取中...");
const osLine = ref("正在连接 Capacitor 8 WebMessagePort...");
const breakpointText = ref("phone");
const windowText = ref("--");
const batteryText = ref("--");
const networkText = ref("--");
const safeAreaText = ref("0/0/0/0");
const prefText = ref("Ionic 8 Vue on HarmonyOS!");
const previewDataUrl = ref("");
const logSheetOpen = ref(false);
const logText = ref("点击任意原生插件即可在此查看结构化返回结果。");
const lastAction = ref("尚未调用");
const toastOpen = ref(false);
const toastMsg = ref("");
const embedTaps = ref(0);

function showToast(msg: string): void {
  toastMsg.value = msg;
  toastOpen.value = true;
}

function recordResult(title: string, data: unknown): void {
  lastAction.value = title;
  const ts = new Date().toLocaleTimeString();
  logText.value = `[${ts}] ${title}\n${typeof data === "string" ? data : JSON.stringify(data, null, 2)}`;
}

function switchTab(tab: "overview" | "hardware" | "storage" | "system" | "ui"): void {
  activeTab.value = tab;
  void contentRef.value?.$el?.scrollToTop?.(0);
  Haptics.selectionChanged().catch(() => {});
}

function applyDarkClass(enabled: boolean): void {
  darkMode.value = enabled;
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
}

function toggleDarkMode(enabled: boolean): void {
  applyDarkClass(enabled);
  Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
}

function openLogSheet(): void {
  logSheetOpen.value = true;
}

async function callPlugin(label: string, fn: () => Promise<unknown>, openSheet = true): Promise<void> {
  try {
    const res = await fn();
    recordResult(`✓ ${label}`, res ?? "ok");
    showToast(`${label} 成功`);
    if (openSheet) logSheetOpen.value = true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    recordResult(`✕ ${label}`, msg);
    showToast(`${label}: ${msg}`);
    if (openSheet) logSheetOpen.value = true;
  }
}

async function refreshTelemetry(): Promise<void> {
  const cap = (globalThis as Record<string, unknown>)["Capacitor"] as
    | { isNativePlatform?: () => boolean }
    | undefined;
  isNative.value = Boolean(cap?.isNativePlatform?.());
  try {
    const [info, bat, net, win] = await Promise.all([
      Device.getInfo(),
      Device.getBatteryInfo(),
      Network.getStatus(),
      OhosWindow.getWindowInfo(),
    ]);
    deviceModel.value = `${info.name ?? info.model} · ${info.manufacturer}`;
    osLine.value = `${info.osVersion} · API ${info.sdkApiVersion ?? "-"} · ${info.platform}`;
    batteryText.value =
      typeof bat.batteryLevel === "number" && bat.batteryLevel >= 0
        ? `${Math.round(bat.batteryLevel * 100)}%${bat.isCharging ? "⚡" : ""}`
        : "--";
    networkText.value = net.connected ? `在线(${net.connectionType})` : "离线";
    if (win.width > 0) windowText.value = `${win.width}×${win.height} vp`;
    breakpointText.value = info.deviceType ?? win.deviceType;
  } catch (err) {
    recordResult("初始化读取异常", String(err));
  }
}

async function onRefresh(ev: CustomEvent): Promise<void> {
  await Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
  await refreshTelemetry();
  (ev.target as { complete?: () => void })?.complete?.();
  showToast("已刷新原生状态");
}

async function runDiagnostics(): Promise<void> {
  await callPlugin("全插件一键体检", async () => {
    const app = await App.getInfo();
    const device = await Device.getInfo();
    const net = await Network.getStatus();
    await Preferences.set({ key: "diag_vue", value: "ok" });
    const pref = await Preferences.get({ key: "diag_vue" });
    await Filesystem.writeFile({ path: "diag_vue.txt", data: "ok", directory: Directory.Cache, encoding: Encoding.UTF8, recursive: true });
    const fsRead = await Filesystem.readFile({ path: "diag_vue.txt", directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Filesystem.deleteFile({ path: "diag_vue.txt", directory: Directory.Cache });
    const win = await OhosWindow.getWindowInfo();
    return { app, device, net, pref, fsRead, win };
  });
}

async function capturePhoto(source: CameraSource): Promise<void> {
  await callPlugin(`Camera(${source})`, async () => {
    const photo = await Camera.getPhoto({ source, resultType: CameraResultType.DataUrl });
    if (photo.dataUrl) previewDataUrl.value = photo.dataUrl;
    return { format: photo.format, hasDataUrl: Boolean(photo.dataUrl), path: photo.path };
  }, false);
}

async function testClipboard(): Promise<void> {
  await callPlugin("Clipboard 写入并回读", async () => {
    const text = `OHOS Capacitor 8 · ${new Date().toLocaleTimeString()}`;
    await Clipboard.write({ string: text });
    return await Clipboard.read();
  });
}

async function testGeolocation(): Promise<void> {
  await callPlugin("Geolocation.getCurrentPosition", async () => {
    await Geolocation.requestPermissions().catch(() => {});
    return await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 8000 });
  });
}

async function testShare(): Promise<void> {
  await callPlugin("Share.share", () =>
    Share.share({
      title: "ohos-capacitor",
      text: "100% 纯 ArkTS Capacitor 8 鸿蒙全场景构建引擎",
      url: "https://github.com/worryzyy/ohos-capacitor",
    }),
  false);
}

async function testBrowser(): Promise<void> {
  await callPlugin("Browser.open", () => Browser.open({ url: "https://github.com/worryzyy/ohos-capacitor" }), false);
}

async function savePref(): Promise<void> {
  await callPlugin("Preferences.set", async () => {
    await Preferences.set({ key: "ionic_vue_note", value: prefText.value });
    return { saved: prefText.value };
  });
}

async function testFilesystemRoundtrip(): Promise<void> {
  await callPlugin("Filesystem 读写闭环", async () => {
    const w = await Filesystem.writeFile({
      path: "vue-demo/note.txt",
      data: "Hello from Ionic 8 Vue on HarmonyOS!",
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    const r = await Filesystem.readFile({ path: "vue-demo/note.txt", directory: Directory.Documents, encoding: Encoding.UTF8 });
    await Filesystem.deleteFile({ path: "vue-demo/note.txt", directory: Directory.Documents });
    return { write: w, read: r };
  });
}

async function testFilesystemTraversal(): Promise<void> {
  await callPlugin("沙箱越权拦截测试", async () => {
    try {
      await Filesystem.readFile({ path: "../../etc/passwd", directory: Directory.Data, encoding: Encoding.UTF8 });
      return { blocked: false };
    } catch (err) {
      return { blocked: true, reason: err instanceof Error ? err.message : String(err) };
    }
  });
}

onMounted(() => {
  applyDarkClass(false);
  window.addEventListener("ohosWindowChange", (ev: Event) => {
    const d = (ev as CustomEvent<Record<string, unknown>>).detail ?? {};
    breakpointText.value = `${d["deviceType"] ?? "phone"} · ${String(d["breakpoint"] ?? "-").toUpperCase()}`;
    windowText.value = `${d["widthVp"] ?? "-"}×${d["heightVp"] ?? "-"} vp`;
  });
  window.addEventListener("ohosSafeAreaChange", (ev: Event) => {
    const d = (ev as CustomEvent<Record<string, unknown>>).detail ?? {};
    safeAreaText.value = `${d["top"] ?? 0}/${d["right"] ?? 0}/${d["bottom"] ?? 0}/${d["left"] ?? 0}`;
  });
  window.addEventListener("ohosNativeEmbedEvent", (ev: Event) => {
    const d = (ev as CustomEvent<Record<string, unknown>>).detail ?? {};
    const taps = typeof d["taps"] === "number" ? d["taps"] : 0;
    embedTaps.value = taps;
    showToast(`原生同层卡片回传点击 #${taps}`);
  });
  void refreshTelemetry();
});
</script>
