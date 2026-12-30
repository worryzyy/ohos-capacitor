---
title: 31 个纯 ArkTS 插件总览与兼容矩阵
description: ohos-capacitor 全部 31 个纯 ArkTS 插件（5 个内置核心插件 + 26 个官方插件 HAR）完整清单、上游 Capacitor 8 包名映射、底层鸿蒙 Kit 与权限说明。
---

`ohos-capacitor` 目前内置 **5 个运行时核心插件** + **26 个官方纯 ArkTS 插件 HAR**，合计 **31 个纯 ArkTS 插件**，全部基于 HarmonyOS 原生 ArkTS Kit 1:1 对齐 Capacitor v8 官方文档协议，零 C++ / 零 OpenSSL，并已在 HarmonyOS 7.0.0（API 26）完成 28 模块真实 `.hap` 编包验证。

:::tip[自动别名映射]
在你的前端项目中，直接安装或保留标准 `@capacitor/*` 包名即可；执行 `ohos-cap sync` 时，CLI 会自动将其映射链接到对应的 `@ohos-capacitor/*` 纯 ArkTS HAR。
:::

## 一、内置核心插件（5 个，随运行时自动激活）

| 插件名 | 说明 | 底层鸿蒙 Kit | 文档 |
| :--- | :--- | :--- | :--- |
| **CapacitorHttp** | 原生 HTTP 客户端（绕过 CORS、支持表单/JSON/流） | `@kit.NetworkKit` (`http`) | [查看 API](/apis/http/) |
| **CapacitorCookies** | 原生 Cookie 管理与 ArkWeb 同步 | `@kit.ArkWeb` (`WebCookieManager`) | [查看 API](/apis/cookies/) |
| **SystemBars** | 状态栏/导航栏显隐与深浅色样式 | `@kit.ArkUI` (`window`) | [查看 API](/apis/system-bars/) |
| **WebView** | 动态切换托管目录（支持 OTA 路径切换） | `@kit.ArkWeb` + `LocalSchemeHandler` | [查看 API](/apis/webview/) |
| **Console** | Web 控制台日志桥接至鸿蒙 `hilog` | `@kit.PerformanceAnalysisKit` (`hilog`) | [查看 API](/apis/console/) |

## 二、核心与生命周期插件（8 个）

| 插件名 | 上游包名 | 底层鸿蒙实现 | 权限需求 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| **App** | `@capacitor/app` | `UIAbility` 生命周期、`backButton`、`appUrlOpen` | 无 | [App](/apis/app/) |
| **Device** | `@capacitor/device` | `deviceInfo`、`batteryInfo`、`i18n`、持久安全 UUID | 无 | [Device](/apis/device/) |
| **Preferences** | `@capacitor/preferences` | `@kit.ArkData` `preferences` 键值持久化 | 无 | [Preferences](/apis/preferences/) |
| **Filesystem** | `@capacitor/filesystem` | `@kit.CoreFileKit` `fs` + 沙箱 `realpath` 防穿越 | 无（应用沙箱） | [Filesystem](/apis/filesystem/) |
| **Network** | `@capacitor/network` | `@kit.NetworkKit` `connection` 实时网络状态监听 | `GET_NETWORK_INFO` | [Network](/apis/network/) |
| **Keyboard** | `@capacitor/keyboard` | `window.on('keyboardHeightChange')` + 软键盘控制 | 无 | [Keyboard](/apis/keyboard/) |
| **StatusBar** | `@capacitor/status-bar` | `window.setWindowSystemBarProperties` 沉浸式控制 | 无 | [StatusBar](/apis/status-bar/) |
| **SplashScreen** | `@capacitor/splash-screen` | 原生启动屏显隐与淡出控制 | 无 | [SplashScreen](/apis/splash-screen/) |

## 三、硬件与零权限选择器插件（8 个）

| 插件名 | 上游包名 | 底层鸿蒙实现 | 权限需求 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| **Camera** | `@capacitor/camera` | `cameraPicker` / `PhotoViewPicker` 拍照与选图 | **零权限** | [Camera](/apis/camera/) |
| **BarcodeScanner** | `@capacitor/barcode-scanner` | `@kit.ScanKit`（1:1 映射 17 种格式 + `ALL`） | **零权限** | [BarcodeScanner](/apis/barcode-scanner/) |
| **Geolocation** | `@capacitor/geolocation` | `@kit.LocationKit` `geoLocationManager` 单次/持续定位 | `APPROXIMATELY_LOCATION` / `LOCATION` | [Geolocation](/apis/geolocation/) |
| **Haptics** | `@capacitor/haptics` | `@kit.SensorServiceKit` `vibrator` 触觉震动反馈 | `VIBRATE` | [Haptics](/apis/haptics/) |
| **Clipboard** | `@capacitor/clipboard` | `@kit.BasicServicesKit` `pasteboard` 系统剪贴板 | 按需系统安全弹窗 | [Clipboard](/apis/clipboard/) |
| **Share** | `@capacitor/share` | `@kit.ShareKit` `systemShare` 原生系统分享面板 | 无 | [Share](/apis/share/) |
| **Browser** | `@capacitor/browser` | `UIAbilityContext.openLink` / 系统浏览器 | 无 | [Browser](/apis/browser/) |
| **AppLauncher** | `@capacitor/app-launcher` | `bundleManager.canOpenLink` + `openLink` 唤起三方应用 | 按需 `querySchemes` | [AppLauncher](/apis/app-launcher/) |

## 四、原生 UI、隐私与通知插件（7 个）

| 插件名 | 上游包名 | 底层鸿蒙实现 | 权限需求 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| **Dialog** | `@capacitor/dialog` | ArkUI `ComponentContent` + 真 `TextInput` `prompt()` | 无 | [Dialog](/apis/dialog/) |
| **Toast** | `@capacitor/toast` | `uiContext.getPromptAction().showToast()` | 无 | [Toast](/apis/toast/) |
| **ActionSheet** | `@capacitor/action-sheet` | v8.1 无限项可滚动 `ComponentContent` 底部菜单 | 无 | [ActionSheet](/apis/action-sheet/) |
| **ScreenOrientation** | `@capacitor/screen-orientation` | `window.setPreferredOrientation` + 方向变更事件 | 无 | [ScreenOrientation](/apis/screen-orientation/) |
| **PrivacyScreen** | `@capacitor/privacy-screen` & `@capacitor-community/privacy-screen` | `window.setWindowPrivacyMode(true)` 防截屏/防录屏 | `PRIVACY_WINDOW` | [PrivacyScreen](/apis/privacy-screen/) |
| **LocalNotifications** | `@capacitor/local-notifications` | v8.3 20 个方法：`reminderAgentManager` 定时提醒 + `WantAgent` 点击回调 | 系统通知授权 | [LocalNotifications](/apis/local-notifications/) |
| **PushNotifications** | `@capacitor/push-notifications` | `@kit.PushKit` `pushService.getToken` + `handleOnNewWant` 10 方法 4 事件 | 系统通知授权 | [PushNotifications](/apis/push-notifications/) |

## 五、传输、OTA 与 2in1 电脑插件（3 个）

| 插件名 | 上游包名 | 底层鸿蒙实现 | 权限需求 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| **FileTransfer** | `@capacitor/file-transfer` | `http.requestInStream` 零 OOM 流式下载 + `multipart/form-data` 上传 + 官方错误码 | `INTERNET` | [FileTransfer](/apis/file-transfer/) |
| **LiveUpdate** | `@ohos-capacitor/live-update` | 纯 ArkTS 企业级 OTA（流式下载 + `zlib` + SHA-256 差分复用 + `notifyAppReady()` 崩溃回滚） | `INTERNET` | [LiveUpdate](/apis/live-update/) |
| **OhosWindow** | `@ohos-capacitor/ohos-window` | 鸿蒙 2in1 电脑桌面窗口控制（最大化、置顶、标题栏、最小尺寸、断点监听） | 无 | [OhosWindow](/apis/ohos-window/) |
