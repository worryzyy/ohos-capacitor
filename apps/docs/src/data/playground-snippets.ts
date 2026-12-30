export type PreviewPluginId =
  | 'action-sheet'
  | 'dialog'
  | 'toast'
  | 'status-bar'
  | 'privacy-screen'
  | 'barcode-scanner'
  | 'live-update'
  | 'ohos-window'
  | 'app'
  | 'device'
  | 'preferences'
  | 'filesystem'
  | 'network'
  | 'keyboard'
  | 'splash-screen'
  | 'camera'
  | 'geolocation'
  | 'haptics'
  | 'clipboard'
  | 'share'
  | 'browser'
  | 'app-launcher'
  | 'screen-orientation'
  | 'local-notifications'
  | 'push-notifications'
  | 'file-transfer'
  | 'http'
  | 'cookies'
  | 'system-bars'
  | 'webview'
  | 'console';

export type Framework = 'react' | 'vue' | 'ts';

export interface PlaygroundItem {
  id: PreviewPluginId;
  label: string;
  desc: string;
  visualPreview: boolean;
}

export interface PlaygroundGroup {
  title: string;
  items: PlaygroundItem[];
}

export const VISUAL_PREVIEW_PLUGINS = new Set<PreviewPluginId>([
  'dialog',
  'action-sheet',
  'toast',
  'keyboard',
  'splash-screen',
  'share',
  'status-bar',
  'system-bars',
  'screen-orientation',
  'privacy-screen',
  'ohos-window',
  'local-notifications',
  'push-notifications',
  'browser',
]);

export const PLAYGROUND_GROUPS: PlaygroundGroup[] = [
  {
    title: '界面与弹窗交互 (6)',
    items: [
      { id: 'dialog', label: 'Dialog', desc: '原生输入框与弹窗', visualPreview: true },
      { id: 'action-sheet', label: 'ActionSheet', desc: '底部操作面板', visualPreview: true },
      { id: 'toast', label: 'Toast', desc: '轻量系统提示', visualPreview: true },
      { id: 'keyboard', label: 'Keyboard', desc: '软键盘高度控制', visualPreview: true },
      { id: 'splash-screen', label: 'SplashScreen', desc: '启动闪屏控制', visualPreview: true },
      { id: 'share', label: 'Share', desc: '系统原生分享面板', visualPreview: true },
    ],
  },
  {
    title: '系统栏、方向与窗口 (5)',
    items: [
      { id: 'status-bar', label: 'StatusBar', desc: '状态栏样式与显隐', visualPreview: true },
      { id: 'system-bars', label: 'SystemBars', desc: '系统栏与安全区', visualPreview: true },
      { id: 'screen-orientation', label: 'ScreenOrientation', desc: '屏幕方向锁定', visualPreview: true },
      { id: 'privacy-screen', label: 'PrivacyScreen', desc: '防截屏隐私保护', visualPreview: true },
      { id: 'ohos-window', label: 'OhosWindow', desc: '2in1 桌面多窗', visualPreview: true },
    ],
  },
  {
    title: '消息与通知 (2)',
    items: [
      { id: 'local-notifications', label: 'LocalNotifications', desc: '本地定时提醒', visualPreview: true },
      { id: 'push-notifications', label: 'PushNotifications', desc: 'Push Kit 推送', visualPreview: true },
    ],
  },
  {
    title: '硬件与传感器 (5)',
    items: [
      { id: 'barcode-scanner', label: 'BarcodeScanner', desc: 'Scan Kit 扫码', visualPreview: false },
      { id: 'camera', label: 'Camera', desc: '系统拍照与相册', visualPreview: false },
      { id: 'geolocation', label: 'Geolocation', desc: '位置定位监听', visualPreview: false },
      { id: 'haptics', label: 'Haptics', desc: '触觉震动反馈', visualPreview: false },
      { id: 'clipboard', label: 'Clipboard', desc: '系统剪贴板读写', visualPreview: false },
    ],
  },
  {
    title: '数据与文件存储 (3)',
    items: [
      { id: 'preferences', label: 'Preferences', desc: '轻量键值存储', visualPreview: false },
      { id: 'filesystem', label: 'Filesystem', desc: '沙箱文件读写', visualPreview: false },
      { id: 'file-transfer', label: 'FileTransfer', desc: '流式下载与上传', visualPreview: false },
    ],
  },
  {
    title: '网络、通信与热更新 (5)',
    items: [
      { id: 'http', label: 'CapacitorHttp', desc: '原生 HTTP 客户端', visualPreview: false },
      { id: 'cookies', label: 'CapacitorCookies', desc: '原生 Cookie 管理', visualPreview: false },
      { id: 'network', label: 'Network', desc: '网络状态监听', visualPreview: false },
      { id: 'live-update', label: 'LiveUpdate', desc: 'OTA 增量热更新', visualPreview: false },
      { id: 'webview', label: 'WebView', desc: '托管目录切换', visualPreview: false },
    ],
  },
  {
    title: '应用、导航与调试 (5)',
    items: [
      { id: 'browser', label: 'Browser', desc: '系统浏览器打开', visualPreview: true },
      { id: 'app', label: 'App', desc: '生命周期与返回键', visualPreview: false },
      { id: 'device', label: 'Device', desc: '设备与电量查询', visualPreview: false },
      { id: 'app-launcher', label: 'AppLauncher', desc: '唤起外部应用', visualPreview: false },
      { id: 'console', label: 'Console', desc: 'hilog 日志桥接', visualPreview: false },
    ],
  },
];

function wrapFrameworks(tsCode: string, btnLabel: string, fnName = 'run'): Record<Framework, string> {
  const imports = tsCode
    .split('\n')
    .filter((l) => l.trim().startsWith('import '))
    .join('\n');
  const body = tsCode
    .split('\n')
    .filter((l) => !l.trim().startsWith('import '))
    .join('\n')
    .trim();
  const indented = body
    .split('\n')
    .map((l) => (l ? `    ${l}` : ''))
    .join('\n');
  const vueIndented = body
    .split('\n')
    .map((l) => (l ? `  ${l}` : ''))
    .join('\n');

  return {
    react: `${imports}

export function Demo() {
  const ${fnName} = async () => {
${indented}
  };
  return <button onClick={${fnName}}>${btnLabel}</button>;
}`,
    vue: `<script setup lang="ts">
${imports}

const ${fnName} = async () => {
${vueIndented}
};
</script>

<template>
  <button @click="${fnName}">${btnLabel}</button>
</template>`,
    ts: tsCode.trim(),
  };
}

export const SNIPPETS: Record<PreviewPluginId, Record<Framework, string>> = {
  'action-sheet': wrapFrameworks(
    `import { ActionSheet, ActionSheetButtonStyle } from '@capacitor/action-sheet';

const res = await ActionSheet.showActions({
  title: '操作选项',
  message: '选择要执行的操作',
  cancelable: true,
  options: [
    { title: '删除', style: ActionSheetButtonStyle.Destructive },
    { title: '分享给好友' },
    { title: '取消', style: ActionSheetButtonStyle.Cancel },
  ],
});
console.log(res.index, res.canceled);`,
    '打开操作面板',
    'open',
  ),
  dialog: wrapFrameworks(
    `import { Dialog } from '@capacitor/dialog';

const { value, cancelled } = await Dialog.prompt({
  title: '重命名设备',
  message: '请输入新的设备显示名称',
  inputPlaceholder: 'Mate 70 Pro',
  okButtonTitle: '确定',
  cancelButtonTitle: '取消',
});
if (!cancelled) console.log(value);`,
    '弹出输入框',
    'ask',
  ),
  toast: wrapFrameworks(
    `import { Toast } from '@capacitor/toast';

await Toast.show({
  text: '已保存到本地相册',
  duration: 'short',
  position: 'bottom',
});`,
    '显示提示',
    'show',
  ),
  'status-bar': wrapFrameworks(
    `import { StatusBar, Style } from '@capacitor/status-bar';

await StatusBar.setBackgroundColor({ color: '#0A59F7' });
await StatusBar.setStyle({ style: Style.Dark });
await StatusBar.show();`,
    '设置状态栏',
    'updateBar',
  ),
  'privacy-screen': wrapFrameworks(
    `import { PrivacyScreen } from '@capacitor/privacy-screen';

// 调用 window.setWindowPrivacyMode(true)
await PrivacyScreen.enable();
const { enabled } = await PrivacyScreen.isEnabled();`,
    '开启防截屏',
    'protect',
  ),
  'barcode-scanner': wrapFrameworks(
    `import { BarcodeScanner } from '@capacitor/barcode-scanner';

// 直调 @kit.ScanKit，无需相机权限
const { ScanResult } = await BarcodeScanner.scanBarcode({
  hint: 17,
});
console.log(ScanResult);`,
    '开始扫码',
    'scan',
  ),
  'live-update': wrapFrameworks(
    `import { LiveUpdate } from '@ohos-capacitor/live-update';

await LiveUpdate.download({
  version: '2.4.0',
  url: 'https://cdn.example.com/app-2.4.0.zip',
  checksum: '9f86d081884c7d65...',
});
await LiveUpdate.set({ version: '2.4.0', reload: true });
await LiveUpdate.notifyAppReady();`,
    '下载并更新',
    'update',
  ),
  'ohos-window': wrapFrameworks(
    `import { OhosWindow } from '@ohos-capacitor/ohos-window';

await OhosWindow.setWindowDecorVisible({ visible: false });
await OhosWindow.maximize();
const metrics = await OhosWindow.getWindowMetrics();`,
    '最大化窗口',
    'maximize',
  ),
  app: wrapFrameworks(
    `import { App } from '@capacitor/app';

const info = await App.getInfo();
const state = await App.getState();
App.addListener('backButton', ({ canGoBack }) => {
  if (!canGoBack) App.minimizeApp();
});`,
    '查询应用信息',
    'checkApp',
  ),
  device: wrapFrameworks(
    `import { Device } from '@capacitor/device';

const info = await Device.getInfo();
const battery = await Device.getBatteryInfo();
const { identifier } = await Device.getId();`,
    '读取设备信息',
    'loadDevice',
  ),
  preferences: wrapFrameworks(
    `import { Preferences } from '@capacitor/preferences';

await Preferences.set({ key: 'theme', value: 'light' });
const { value } = await Preferences.get({ key: 'theme' });
const { keys } = await Preferences.keys();`,
    '写入并读取',
    'savePref',
  ),
  filesystem: wrapFrameworks(
    `import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';

await Filesystem.writeFile({
  path: 'notes/demo.txt',
  data: 'Hello HarmonyOS Sandbox',
  directory: Directory.Data,
  encoding: Encoding.UTF8,
});`,
    '写入沙箱文件',
    'writeDoc',
  ),
  network: wrapFrameworks(
    `import { Network } from '@capacitor/network';

const status = await Network.getStatus();
Network.addListener('networkStatusChange', (s) => {
  console.log(s.connected, s.connectionType);
});`,
    '查询网络状态',
    'checkNet',
  ),
  keyboard: wrapFrameworks(
    `import { Keyboard } from '@capacitor/keyboard';

Keyboard.addListener('keyboardWillShow', (info) => {
  console.log('键盘高度:', info.keyboardHeight);
});
await Keyboard.hide();`,
    '收起软键盘',
    'hideKb',
  ),
  'splash-screen': wrapFrameworks(
    `import { SplashScreen } from '@capacitor/splash-screen';

await SplashScreen.show({
  showDuration: 1500,
  autoHide: true,
});`,
    '预览启动闪屏',
    'showSplash',
  ),
  camera: wrapFrameworks(
    `import { Camera, CameraResultType } from '@capacitor/camera';

// 调用系统 cameraPicker / PhotoViewPicker，零权限
const photo = await Camera.getPhoto({
  quality: 90,
  resultType: CameraResultType.Uri,
});
console.log(photo.webPath);`,
    '拍照或选图',
    'takePhoto',
  ),
  geolocation: wrapFrameworks(
    `import { Geolocation } from '@capacitor/geolocation';

const pos = await Geolocation.getCurrentPosition({
  enableHighAccuracy: true,
});
console.log(pos.coords.latitude, pos.coords.longitude);`,
    '获取当前位置',
    'locate',
  ),
  haptics: wrapFrameworks(
    `import { Haptics, ImpactStyle } from '@capacitor/haptics';

await Haptics.impact({ style: ImpactStyle.Medium });
await Haptics.vibrate({ duration: 50 });`,
    '触发震动反馈',
    'vibrate',
  ),
  clipboard: wrapFrameworks(
    `import { Clipboard } from '@capacitor/clipboard';

await Clipboard.write({ string: 'ohos-capacitor' });
const { value } = await Clipboard.read();`,
    '写入并读取',
    'copyText',
  ),
  share: wrapFrameworks(
    `import { Share } from '@capacitor/share';

await Share.share({
  title: 'ohos-capacitor',
  text: '跨端鸿蒙原生运行时',
  url: 'https://github.com/worryzyy/ohos-capacitor',
});`,
    '打开系统分享',
    'openShare',
  ),
  browser: wrapFrameworks(
    `import { Browser } from '@capacitor/browser';

await Browser.open({
  url: 'https://developer.huawei.com',
});`,
    '打开外部网页',
    'openUrl',
  ),
  'app-launcher': wrapFrameworks(
    `import { AppLauncher } from '@capacitor/app-launcher';

const { value } = await AppLauncher.canOpenUrl({
  url: 'weixin://',
});
if (value) await AppLauncher.openUrl({ url: 'weixin://' });`,
    '检测并拉起应用',
    'launch',
  ),
  'screen-orientation': wrapFrameworks(
    `import { ScreenOrientation } from '@capacitor/screen-orientation';

await ScreenOrientation.lock({ orientation: 'landscape' });
const current = await ScreenOrientation.orientation();`,
    '锁定横屏',
    'lockLand',
  ),
  'local-notifications': wrapFrameworks(
    `import { LocalNotifications } from '@capacitor/local-notifications';

await LocalNotifications.schedule({
  notifications: [{
    id: 1001,
    title: '日程提醒',
    body: '15:00 产品评审会议即将开始',
  }],
});`,
    '发送本地通知',
    'notify',
  ),
  'push-notifications': wrapFrameworks(
    `import { PushNotifications } from '@capacitor/push-notifications';

PushNotifications.addListener('registration', (token) => {
  console.log('Push Kit Token:', token.value);
});
await PushNotifications.register();`,
    '注册 Push Kit',
    'registerPush',
  ),
  'file-transfer': wrapFrameworks(
    `import { FileTransfer } from '@capacitor/file-transfer';

const res = await FileTransfer.downloadFile({
  url: 'https://cdn.example.com/report.pdf',
  path: 'downloads/report.pdf',
  progress: true,
});`,
    '流式下载文件',
    'download',
  ),
  http: wrapFrameworks(
    `import { CapacitorHttp } from '@capacitor/core';

const res = await CapacitorHttp.get({
  url: 'https://api.example.com/v1/health',
  headers: { Accept: 'application/json' },
});
console.log(res.status, res.data);`,
    '发起原生 GET',
    'fetchApi',
  ),
  cookies: wrapFrameworks(
    `import { CapacitorCookies } from '@capacitor/core';

await CapacitorCookies.setCookie({
  url: 'https://api.example.com',
  key: 'sid',
  value: 'ohos_session_01',
});`,
    '写入 Cookie',
    'setCookie',
  ),
  'system-bars': wrapFrameworks(
    `import { SystemBars, SystemBarsStyle } from '@capacitor/core';

await SystemBars.setStyle({ style: SystemBarsStyle.Dark });
await SystemBars.show();`,
    '切换系统栏风格',
    'toggleBars',
  ),
  webview: wrapFrameworks(
    `import { WebView } from '@capacitor/core';

const { path } = await WebView.getServerBasePath();
await WebView.setServerBasePath({
  path: '/data/storage/el2/base/files/ota/2.4.0',
});`,
    '切换托管目录',
    'switchBase',
  ),
  console: wrapFrameworks(
    `// 运行时自动将 console 输出桥接至鸿蒙 hilog
console.info('[ohos-capacitor]', 'WebMessagePort ready');
console.warn('[ohos-capacitor]', 'Sample warning entry');`,
    '写入 hilog',
    'logMsg',
  ),
};
