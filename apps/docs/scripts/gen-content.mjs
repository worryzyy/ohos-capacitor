import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOCS_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(DOCS_DIR, '..', '..');
const PLUGINS_DIR = path.join(REPO_ROOT, 'plugins');
const APIS_OUT_DIR = path.join(DOCS_DIR, 'src', 'content', 'docs', 'apis');
const DATA_OUT_DIR = path.join(DOCS_DIR, 'src', 'data');

fs.mkdirSync(APIS_OUT_DIR, { recursive: true });
fs.mkdirSync(DATA_OUT_DIR, { recursive: true });

const INTERACTIVE_PREVIEW_SLUGS = new Set([
  'http',
  'cookies',
  'system-bars',
  'webview',
  'console',
  'action-sheet',
  'app',
  'app-launcher',
  'barcode-scanner',
  'browser',
  'camera',
  'clipboard',
  'device',
  'dialog',
  'file-transfer',
  'filesystem',
  'geolocation',
  'haptics',
  'keyboard',
  'live-update',
  'local-notifications',
  'network',
  'ohos-window',
  'preferences',
  'privacy-screen',
  'push-notifications',
  'screen-orientation',
  'share',
  'splash-screen',
  'status-bar',
  'toast',
]);

const BUILTIN_PLUGINS = [
  {
    slug: 'http',
    name: 'CapacitorHttp',
    upstream: '@capacitor/core (CapacitorHttp)',
    kit: '@kit.NetworkKit (http)',
    permissions: ['ohos.permission.INTERNET'],
    summary:
      '内置原生 HTTP 客户端，通过 @kit.NetworkKit 发起请求，支持 JSON、FormData、查询参数、超时控制与二进制响应。',
    usage: `import { CapacitorHttp } from '@capacitor/core';

const response = await CapacitorHttp.get({
  url: 'https://api.example.com/v1/status',
  headers: { Accept: 'application/json' },
});
console.log(response.status, response.data);`,
    methods: [
      ['request(options: HttpOptions): Promise<HttpResponse>', '发起任意 HTTP 方法请求（GET/POST/PUT/PATCH/DELETE）'],
      ['get(options: HttpOptions): Promise<HttpResponse>', '发起原生 HTTP GET 请求'],
      ['post(options: HttpOptions): Promise<HttpResponse>', '发起原生 HTTP POST 请求'],
      ['put(options: HttpOptions): Promise<HttpResponse>', '发起原生 HTTP PUT 请求'],
      ['patch(options: HttpOptions): Promise<HttpResponse>', '发起原生 HTTP PATCH 请求'],
      ['delete(options: HttpOptions): Promise<HttpResponse>', '发起原生 HTTP DELETE 请求'],
    ],
    props: [
      ['url', 'string', '是', '目标请求地址（HTTPS 或白名单内地址）'],
      ['method', 'string', '否', 'HTTP 方法，默认 GET'],
      ['headers', 'Record<string, string>', '否', '自定义请求头'],
      ['params', 'Record<string, string>', '否', 'URL 查询参数'],
      ['data', 'any', '否', '请求体载荷'],
      ['connectTimeout', 'number', '否', '连接超时时间（毫秒）'],
      ['readTimeout', 'number', '否', '读取超时时间（毫秒）'],
    ],
  },
  {
    slug: 'cookies',
    name: 'CapacitorCookies',
    upstream: '@capacitor/core (CapacitorCookies)',
    kit: '@kit.ArkWeb (webview.WebCookieManager)',
    permissions: ['无需额外权限'],
    summary: '内置原生 Cookie 管理器，桥接 ArkWeb WebCookieManager 实现 Cookie 读写与清理。',
    usage: `import { CapacitorCookies } from '@capacitor/core';

await CapacitorCookies.setCookie({
  url: 'https://api.example.com',
  key: 'session_id',
  value: 'token_value',
});`,
    methods: [
      ['getCookies(options?: GetCookieOptions): Promise<Record<string, string>>', '读取指定 URL 下的 Cookie 键值表'],
      ['setCookie(options: SetCookieOptions): Promise<void>', '写入指定 URL 的原生 Cookie'],
      ['deleteCookie(options: DeleteCookieOptions): Promise<void>', '删除单个 Cookie 键'],
      ['clearCookies(options: ClearCookieOptions): Promise<void>', '清空指定 URL 下的全部 Cookie'],
      ['clearAllCookies(): Promise<void>', '清空应用 ArkWeb 全部 Cookie'],
    ],
    props: [
      ['url', 'string', '否', '目标 Cookie 域名 URL'],
      ['key', 'string', '是', 'Cookie 键名（setCookie / deleteCookie）'],
      ['value', 'string', '是', 'Cookie 值（setCookie）'],
      ['path', 'string', '否', 'Cookie 生效路径，默认 /'],
      ['expires', 'string', '否', '过期时间字符串'],
    ],
  },
  {
    slug: 'system-bars',
    name: 'SystemBars',
    upstream: '@capacitor/core (SystemBars)',
    kit: '@kit.ArkUI (window.Window)',
    permissions: ['无需额外权限'],
    summary: 'Capacitor 8 内置系统栏控制插件，支持控制状态栏与导航条显隐、风格与安全区 Insets。',
    usage: `import { SystemBars, SystemBarsStyle } from '@capacitor/core';

await SystemBars.setStyle({ style: SystemBarsStyle.Dark });
await SystemBars.show();`,
    methods: [
      ['setStyle(options: SystemBarsStyleOptions): Promise<void>', '设置状态栏与导航条前景色风格'],
      ['show(options?: SystemBarsVisibilityOptions): Promise<void>', '显示系统栏'],
      ['hide(options?: SystemBarsVisibilityOptions): Promise<void>', '隐藏系统栏进入沉浸全屏'],
      ['setAnimation(options: SystemBarsAnimationOptions): Promise<void>', '配置系统栏显隐动画'],
    ],
    props: [
      ['style', `'LIGHT' | 'DARK' | 'DEFAULT'`, '是', '状态栏前景色风格'],
      ['bar', `'StatusBar' | 'NavigationBar'`, '否', '指定操作的系统栏类型'],
      ['animation', `'NONE' | 'FADE'`, '否', '系统栏显隐动画模式'],
    ],
  },
  {
    slug: 'webview',
    name: 'WebView',
    upstream: '@capacitor/core (WebView)',
    kit: '@kit.ArkWeb + LocalSchemeHandler',
    permissions: ['无需额外权限'],
    summary: '内置 WebView 托管路径控制器，支持运行时切换 LocalSchemeHandler 的静态资源根目录。',
    usage: `import { WebView } from '@capacitor/core';

const currentPath = await WebView.getServerBasePath();
await WebView.setServerBasePath({ path: '/data/storage/el2/base/files/ota/2.4.0' });`,
    methods: [
      ['setServerBasePath(options: { path: string }): Promise<void>', '切换本地静态资源托管根目录'],
      ['getServerBasePath(): Promise<{ path: string }>', '获取当前生效的资源根目录'],
      ['persistServerBasePath(): Promise<void>', '持久化当前路径供下次冷启动生效'],
    ],
    props: [['path', 'string', '是', '沙箱内合法静态资源目录路径']],
  },
  {
    slug: 'console',
    name: 'Console',
    upstream: '@capacitor/core (Console)',
    kit: '@kit.PerformanceAnalysisKit (hilog)',
    permissions: ['无需额外权限'],
    summary: '内置控制台日志桥接插件，将前端日志结构化转发至鸿蒙系统 hilog。',
    usage: `console.info('[ohos-capacitor]', 'Bridge ready');`,
    methods: [['log(options: { level: string; message: string }): Promise<void>', '按级别写入鸿蒙 hilog']],
    props: [
      ['level', `'debug' | 'info' | 'warn' | 'error'`, '是', '日志级别'],
      ['message', 'string', '是', '日志文本内容'],
    ],
  },
];

const PLUGIN_HINTS = {
  'action-sheet': {
    upstream: '@capacitor/action-sheet',
    kit: '@kit.ArkUI (ComponentContent 底部操作面板)',
    highlight: '对齐 Capacitor ActionSheet v8.1：支持副标题 message、可滚动多选项与点击蒙层 cancelable 返回。',
  },
  app: {
    upstream: '@capacitor/app',
    kit: '@kit.AbilityKit (UIAbility / bundleManager)',
    highlight: '提供应用信息查询、前后台状态、启动链接、退出/最小化与物理返回键 backButton 事件。',
  },
  'app-launcher': {
    upstream: '@capacitor/app-launcher',
    kit: '@kit.AbilityKit (bundleManager.canOpenLink / openLink)',
    highlight: '检查并拉起第三方鸿蒙应用或深度链接。',
  },
  'barcode-scanner': {
    upstream: '@capacitor/barcode-scanner',
    kit: '@kit.ScanKit (scanBarcode / scanCore.ScanType)',
    highlight: '映射全部 17 种 Html5QrcodeSupportedFormats + ALL(17) 至华为系统 Scan Kit，无需相机权限。',
  },
  browser: {
    upstream: '@capacitor/browser',
    kit: '@kit.AbilityKit (UIAbilityContext.openLink)',
    highlight: '调用系统浏览器打开外部链接并支持关闭回调事件。',
  },
  camera: {
    upstream: '@capacitor/camera',
    kit: '@kit.CameraKit (cameraPicker) + @kit.MediaLibraryKit (PhotoViewPicker)',
    highlight: '使用系统拍照与相册选择器实现零权限拍照、选图与图片格式返回。',
  },
  clipboard: {
    upstream: '@capacitor/clipboard',
    kit: '@kit.BasicServicesKit (pasteboard)',
    highlight: '读写系统剪贴板文本与链接内容。',
  },
  device: {
    upstream: '@capacitor/device',
    kit: '@kit.BasicServicesKit (deviceInfo / batteryInfo) + @kit.LocalizationKit (i18n)',
    highlight: '获取设备型号、系统版本、电池电量、系统语言标签及持久化设备标识。',
  },
  dialog: {
    upstream: '@capacitor/dialog',
    kit: '@kit.ArkUI (ComponentContent + TextInput / promptAction)',
    highlight: '提供原生 alert、confirm 与基于 ArkUI TextInput 的 prompt 输入弹窗。',
  },
  'file-transfer': {
    upstream: '@capacitor/file-transfer',
    kit: '@kit.NetworkKit (http.requestInStream) + @kit.CoreFileKit (fs)',
    highlight: '流式落盘下载、multipart/form-data 上传、节流进度事件与标准错误码。',
  },
  filesystem: {
    upstream: '@capacitor/filesystem',
    kit: '@kit.CoreFileKit (fileIo / fs)',
    highlight: '应用沙箱文件读写、目录管理、UTF-8/Base64 编解码与防路径穿越校验。',
  },
  geolocation: {
    upstream: '@capacitor/geolocation',
    kit: '@kit.LocationKit (geoLocationManager)',
    highlight: '单次定位、持续位置监听与权限检查申请。',
  },
  haptics: {
    upstream: '@capacitor/haptics',
    kit: '@kit.SensorServiceKit (vibrator)',
    highlight: '提供轻/中/重触觉冲击、通知反馈、选择反馈与自定义时长震动。',
  },
  keyboard: {
    upstream: '@capacitor/keyboard',
    kit: '@kit.ArkUI (keyboardHeightChange) + @kit.IMEKit',
    highlight: '监听软键盘显隐高度变化并支持主动收起键盘。',
  },
  'live-update': {
    upstream: '@ohos-capacitor/live-update',
    kit: '@kit.NetworkKit + @kit.BasicServicesKit (zlib) + @kit.CryptoArchitectureKit',
    highlight: '流式 .zip 资源包下载、SHA-256 差分文件复用与 notifyAppReady() 启动回滚守卫。',
  },
  'local-notifications': {
    upstream: '@capacitor/local-notifications',
    kit: '@kit.NotificationKit + @kit.BackgroundTasksKit (reminderAgentManager)',
    highlight: '对齐 LocalNotifications v8.3：支持即时通知、定时提醒、通道管理与点击回调。',
  },
  network: {
    upstream: '@capacitor/network',
    kit: '@kit.NetworkKit (connection)',
    highlight: '实时查询网络类型并监听网络切换事件。',
  },
  'ohos-window': {
    upstream: '@ohos-capacitor/ohos-window',
    kit: '@kit.ArkUI (window.Window)',
    highlight: '鸿蒙 2in1 桌面窗口控制（最大化、还原、标题栏显隐、置顶、尺寸限制）与响应式断点监听。',
  },
  preferences: {
    upstream: '@capacitor/preferences',
    kit: '@kit.ArkData (preferences)',
    highlight: '轻量级本地键值持久化存储，支持分组切换与批量操作。',
  },
  'privacy-screen': {
    upstream: '@capacitor/privacy-screen（同时兼容 @capacitor-community/privacy-screen）',
    kit: '@kit.ArkUI (window.setWindowPrivacyMode)',
    highlight: '系统级禁止截屏与录屏保护，兼容官方与社区双包名。',
  },
  'push-notifications': {
    upstream: '@capacitor/push-notifications',
    kit: '@kit.PushKit (pushService) + @kit.NotificationKit',
    highlight: '推送令牌注册、前台接收与通知点击唤醒完整生命周期。',
  },
  'screen-orientation': {
    upstream: '@capacitor/screen-orientation',
    kit: '@kit.ArkUI (window.setPreferredOrientation)',
    highlight: '查询屏幕方向、锁定竖屏/横屏、解锁自适应及旋转事件监听。',
  },
  share: {
    upstream: '@capacitor/share',
    kit: '@kit.ShareKit (systemShare)',
    highlight: '拉起系统原生分享面板，支持文本、链接与文件分享。',
  },
  'splash-screen': {
    upstream: '@capacitor/splash-screen',
    kit: '@kit.ArkUI (启动页控制器)',
    highlight: '控制启动闪屏展示时长、渐隐动画与手动隐藏。',
  },
  'status-bar': {
    upstream: '@capacitor/status-bar',
    kit: '@kit.ArkUI (window.setWindowSystemBarProperties)',
    highlight: '控制状态栏图标深浅色、背景色、显隐与叠加模式。',
  },
  toast: {
    upstream: '@capacitor/toast',
    kit: '@kit.ArkUI (uiContext.getPromptAction().showToast)',
    highlight: '调用鸿蒙原生 PromptAction 渲染系统轻量提示条。',
  },
};

const PROP_DESC_FALLBACK = {
  title: '标题文本',
  message: '主体提示或描述内容',
  buttonTitle: '按钮文案',
  okButtonTitle: '确认按钮文案',
  cancelButtonTitle: '取消按钮文案',
  inputPlaceholder: '输入框占位提示文字',
  inputText: '输入框默认预填内容',
  value: '返回值或写入内容',
  cancelled: '用户是否取消操作',
  canceled: '用户是否取消操作',
  options: '操作选项列表',
  cancelable: '点击外部蒙层是否允许取消',
  index: '用户点击的选项索引（取消时为 -1）',
  text: '显示文本内容',
  duration: '显示时长（short / long）',
  position: '显示位置（top / center / bottom）',
  style: '外观风格枚举值',
  color: '十六进制颜色值（如 #0A59F7）',
  overlay: '是否允许 WebView 内容延伸至状态栏下方',
  visible: '是否可见',
  topMost: '是否置于窗口最顶层',
  width: '窗口宽度（px / vp）',
  height: '窗口高度（px / vp）',
  minWidth: '最小窗口宽度',
  minHeight: '最小窗口高度',
  maxWidth: '最大窗口宽度',
  maxHeight: '最大窗口高度',
  url: '资源或接口 URL 地址',
  version: '资源包版本号',
  checksum: 'SHA-256 完整性校验摘要',
  sha256: 'SHA-256 校验值',
  reload: '切换后是否立即重新加载 WebView',
  hint: '期望识别的条码格式枚举（17 表示全部格式）',
  scanInstructions: '扫码界面提示文案',
  scanButton: '是否显示手动扫码按钮',
  cameraDirection: '摄像头方向（前置 / 后置）',
  ScanResult: '识别到的条码字符串结果',
  format: '识别到的条码格式',
  enabled: '是否启用',
  isEnabled: '当前启用状态',
  path: '沙箱内文件路径',
  directory: '沙箱目录枚举（Data / Documents / Cache 等）',
  encoding: '文本编码格式（utf8 等）',
  data: '写入或读取的数据内容',
  key: '键名',
  group: '存储分组名称',
  icon: '图标标识',
  bundles: '已下载版本列表',
  basePath: '当前激活目录路径',
  fileCount: '总文件数',
  reusedCount: '差分复用文件数',
  widthVp: '当前窗口宽度（vp）',
  heightVp: '当前窗口高度（vp）',
  breakpoint: '一多宽度断点（xs / sm / md / lg / xl）',
  deviceType: '设备形态（phone / tablet / 2in1）',
};

function yamlSafe(str) {
  return JSON.stringify(String(str ?? '').replace(/\s+/g, ' ').trim());
}

function readIfExists(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
}

function listArkTsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listArkTsFiles(full));
    } else if (entry.name.endsWith('.ets')) {
      results.push(full);
    }
  }
  return results;
}

function extractPermissions(pkgJson) {
  const perms = pkgJson?.capacitor?.ohos?.permissions;
  if (Array.isArray(perms) && perms.length > 0) {
    return perms.map((p) => (typeof p === 'string' ? p : p.name)).filter(Boolean);
  }
  return [];
}

function cleanComment(raw) {
  return raw
    .replace(/^\/\*\*?/, '')
    .replace(/\*\/$/, '')
    .replace(/^\s*\*\s?/gm, '')
    .replace(/^\/\/\s?/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTsPublicApi(tsSource) {
  const methods = [];
  const interfaces = [];
  const enums = [];
  const publicBlocks = [];

  // Extract exported enums
  const enumRe = /export\s+enum\s+(\w+)\s*\{([\s\S]*?)\n\}/g;
  let m;
  while ((m = enumRe.exec(tsSource)) !== null) {
    publicBlocks.push(m[0]);
    const name = m[1];
    const members = [];
    for (const line of m[2].split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) continue;
      const em = /^([A-Za-z0-9_]+)\s*=\s*([^,]+),?/.exec(t);
      if (em) {
        members.push({ key: em[1], value: em[2].trim() });
      }
    }
    if (members.length > 0) enums.push({ name, members });
  }

  // Extract exported type aliases
  const typeRe = /export\s+type\s+\w+[^;]+;/g;
  while ((m = typeRe.exec(tsSource)) !== null) {
    publicBlocks.push(m[0]);
  }

  // Extract exported interfaces
  const ifaceRe = /export\s+interface\s+(\w+)[^{]*\{([\s\S]*?)\n\}/g;
  while ((m = ifaceRe.exec(tsSource)) !== null) {
    publicBlocks.push(m[0]);
    const ifaceName = m[1];
    const body = m[2];
    const isPluginIface = /Plugin$/.test(ifaceName);

    const lines = body.split(/\r?\n/);
    let pendingDoc = '';

    if (isPluginIface) {
      let buffer = '';
      for (const rawLine of lines) {
        const t = rawLine.trim();
        if (!t) continue;
        if (t.startsWith('/**') || t.startsWith('*') || t.startsWith('//')) {
          pendingDoc = pendingDoc ? `${pendingDoc} ${cleanComment(t)}` : cleanComment(t);
          continue;
        }
        buffer = buffer ? `${buffer} ${t}` : t;
        if (buffer.endsWith(';')) {
          const mm = /^([a-zA-Z0-9_]+)\s*\(([\s\S]*)\)\s*:\s*([^;]+);$/.exec(buffer);
          if (mm) {
            methods.push({
              name: mm[1],
              signature: `${mm[1]}(${mm[2].replace(/\s+/g, ' ').trim()}): ${mm[3].trim()}`,
              description: pendingDoc || `调用原生 ${mm[1]} 方法`,
            });
          }
          buffer = '';
          pendingDoc = '';
        }
      }
    } else if (ifaceName !== 'PluginListenerHandle') {
      const fields = [];
      for (const rawLine of lines) {
        const t = rawLine.trim();
        if (!t) continue;
        if (t.startsWith('/**') || t.startsWith('*') || t.startsWith('//')) {
          pendingDoc = pendingDoc ? `${pendingDoc} ${cleanComment(t)}` : cleanComment(t);
          continue;
        }
        const fm = /^([a-zA-Z0-9_]+)(\?)?\s*:\s*([^;]+);?$/.exec(t);
        if (fm) {
          const fieldName = fm[1];
          fields.push({
            name: fieldName,
            required: !fm[2],
            type: fm[3].trim(),
            description: pendingDoc || PROP_DESC_FALLBACK[fieldName] || '配置或返回字段',
          });
          pendingDoc = '';
        }
      }
      if (fields.length > 0) {
        interfaces.push({ name: ifaceName, fields });
      }
    }
  }

  return {
    methods,
    interfaces,
    enums,
    publicTypesCode: publicBlocks.join('\n\n'),
  };
}

const apiCatalogForClient = {};
let generatedCount = 0;

// 1. Built-in plugins (5)
for (const bp of BUILTIN_PLUGINS) {
  apiCatalogForClient[bp.slug] = {
    name: bp.name,
    packageName: '@ohos-capacitor/runtime',
    upstream: bp.upstream,
    kit: bp.kit,
    permissions: bp.permissions,
    methods: bp.methods.map(([sig, desc]) => ({
      name: sig.split('(')[0],
      signature: sig,
      description: desc,
    })),
    interfaces: [
      {
        name: `${bp.name}Options`,
        fields: bp.props.map(([name, type, req, desc]) => ({
          name,
          type,
          required: req === '是',
          description: desc,
        })),
      },
    ],
    enums: [],
  };

  const md = `---
title: ${yamlSafe(`${bp.name} (内置核心插件)`)}
description: ${yamlSafe(bp.summary)}
---

import InlineOhosPreview from '../../../components/InlineOhosPreview.tsx';

## 交互预览与代码

<InlineOhosPreview client:load plugin="${bp.slug}" />

> **插件类型**：\`@ohos-capacitor/runtime\` 内置核心插件（随运行时自动注册）  
> **上游协议对应**：\`${bp.upstream}\`  
> **底层鸿蒙 Kit**：\`${bp.kit}\`  
> **所需权限**：${bp.permissions.map((p) => `\`${p}\``).join('、')}

## 概述

${bp.summary}

## 快速使用

\`\`\`ts
${bp.usage}
\`\`\`

## 方法（Methods）

| 方法签名 | 说明 |
| :--- | :--- |
${bp.methods.map(([sig, desc]) => `| \`${sig.replace(/\|/g, '\\|')}\` | ${desc} |`).join('\n')}

## 参数与配置（Options）

| 参数名 | 类型 | 必填 | 说明 |
| :--- | :--- | :---: | :--- |
${bp.props.map(([name, type, req, desc]) => `| \`${name}\` | \`${type.replace(/\|/g, '\\|')}\` | ${req} | ${desc} |`).join('\n')}

## 相关文档

- [查看全部 31 个纯 ArkTS 插件总览](/plugins/overview/)
- [前往交互式组件实验室](/playground/)
`;
  fs.rmSync(path.join(APIS_OUT_DIR, `${bp.slug}.md`), { force: true });
  fs.writeFileSync(path.join(APIS_OUT_DIR, `${bp.slug}.mdx`), md, 'utf8');
  generatedCount += 1;
}

// 2. Official plugins (26)
const pluginDirs = fs
  .readdirSync(PLUGINS_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

for (const slug of pluginDirs) {
  const pluginDir = path.join(PLUGINS_DIR, slug);
  const pkgPath = path.join(pluginDir, 'package.json');
  if (!fs.existsSync(pkgPath)) continue;

  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const hint = PLUGIN_HINTS[slug] || {
    upstream: `@capacitor/${slug}`,
    kit: 'HarmonyOS ArkTS Stage Model Kit',
    highlight: pkg.description || `100% Pure ArkTS ${slug} plugin for OpenHarmony / HarmonyOS.`,
  };

  const tsSource =
    readIfExists(path.join(pluginDir, 'src', 'definitions.ts')) ||
    readIfExists(path.join(pluginDir, 'src', 'index.ts'));
  const parsed = parseTsPublicApi(tsSource);
  const perms = extractPermissions(pkg);
  const arkFiles = listArkTsFiles(path.join(pluginDir, 'ohos', 'src', 'main', 'ets')).map((f) =>
    path.relative(REPO_ROOT, f).replace(/\\/g, '/'),
  );
  const className = pkg?.capacitor?.ohos?.pluginClass || slug;

  const pascalName = slug
    .split('-')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join('');

  if (INTERACTIVE_PREVIEW_SLUGS.has(slug)) {
    apiCatalogForClient[slug] = {
      name: pascalName,
      packageName: pkg.name,
      upstream: hint.upstream,
      kit: hint.kit,
      permissions: perms,
      methods: parsed.methods,
      interfaces: parsed.interfaces,
      enums: parsed.enums,
    };
  }

  const hasPreview = INTERACTIVE_PREVIEW_SLUGS.has(slug);
  const previewBlock = hasPreview
    ? `import InlineOhosPreview from '../../../components/InlineOhosPreview.tsx';

## 交互预览与代码

<InlineOhosPreview client:load plugin="${slug}" />

`
    : '';

  const methodsSection =
    parsed.methods.length > 0
      ? `## 方法（Methods）

| 方法 | 签名 | 说明 |
| :--- | :--- | :--- |
${parsed.methods
  .map(
    (m) =>
      `| \`${m.name}\` | \`${m.signature.replace(/\|/g, '\\|')}\` | ${m.description.replace(/\|/g, '\\|')} |`,
  )
  .join('\n')}
`
      : '';

  const interfacesSection =
    parsed.interfaces.length > 0
      ? `## 参数与返回类型（Options / Props / Results）

${parsed.interfaces
  .map(
    (iface) => `### \`${iface.name}\`

| 属性名 | 类型 | 必填 | 说明 |
| :--- | :--- | :---: | :--- |
${iface.fields
  .map(
    (f) =>
      `| \`${f.name}\` | \`${f.type.replace(/\|/g, '\\|')}\` | ${f.required ? '是' : '否'} | ${f.description.replace(/\|/g, '\\|')} |`,
  )
  .join('\n')}
`,
  )
  .join('\n')}`
      : '';

  const enumsSection =
    parsed.enums.length > 0
      ? `## 枚举常量（Enums）

${parsed.enums
  .map(
    (en) => `### \`${en.name}\`

| 枚举项 | 值 |
| :--- | :--- |
${en.members.map((em) => `| \`${em.key}\` | \`${em.value}\` |`).join('\n')}
`,
  )
  .join('\n')}`
      : '';

  const typesBlock = parsed.publicTypesCode.trim();
  const trimmedTypes =
    typesBlock.length > 8000
      ? `${typesBlock.slice(0, 8000)}\n// ...（完整定义见 plugins/${slug}/src/index.ts）`
      : typesBlock;

  const md = `---
title: ${yamlSafe(`${pascalName} 插件`)}
description: ${yamlSafe(hint.highlight)}
---

${previewBlock}> **包名**：\`${pkg.name}\`（\`v${pkg.version}\`）  
> **上游别名**：\`${hint.upstream}\`  
> **ArkTS 插件类**：\`${className}\`  
> **底层鸿蒙 Kit**：\`${hint.kit}\`  
> **所需权限**：${perms.length > 0 ? perms.map((p) => `\`${p}\``).join('、') : '无需额外系统权限'}

## 安装与同步

\`\`\`bash
pnpm add ${pkg.name}
npx ohos-cap sync
\`\`\`

${methodsSection}
${interfacesSection}
${enumsSection}
${
  trimmedTypes
    ? `## TypeScript 类型声明

\`\`\`ts
${trimmedTypes}
\`\`\`
`
    : ''
}
## 鸿蒙原生源码

${arkFiles.length > 0 ? arkFiles.map((f) => `- \`${f}\``).join('\n') : `- \`plugins/${slug}/ohos/\``}

## 相关链接

- [全部 31 个插件总览](/plugins/overview/)
- [交互式组件实验室](/playground/)
- [纯净 Markdown 镜像](/apis/${slug}.md)
`;

  const mdFile = path.join(APIS_OUT_DIR, `${slug}.md`);
  const mdxFile = path.join(APIS_OUT_DIR, `${slug}.mdx`);
  if (hasPreview) {
    fs.rmSync(mdFile, { force: true });
    fs.writeFileSync(mdxFile, md, 'utf8');
  } else {
    fs.rmSync(mdxFile, { force: true });
    fs.writeFileSync(mdFile, md, 'utf8');
  }
  generatedCount += 1;
}

fs.writeFileSync(
  path.join(DATA_OUT_DIR, 'plugin-apis.json'),
  JSON.stringify(apiCatalogForClient, null, 2),
  'utf8',
);

console.log(
  `[gen-content] Generated ${generatedCount} plugin API docs + src/data/plugin-apis.json`,
);
