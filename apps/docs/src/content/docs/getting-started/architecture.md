---
title: 纯 ArkTS 架构深度解析
description: 深入剖析 ohos-capacitor 的三层纯 ArkTS 架构：WebSchemeHandler 本地托管、WebMessagePort + 128-bit Nonce 双向通信桥、4 层插件自动链接与生产级安全边界。
---

`ohos-capacitor` 在架构设计阶段即确立了一条铁律：**绝不引入任何 C++ / N-API / OpenSSL 外部编译依赖**，完全基于 OpenHarmony / HarmonyOS 原生 ArkTS Stage Model 构建现代化 Capacitor 8 运行时。

## 三层纯 ArkTS 架构总览

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Layer 1 · 现代 Web 应用层 (React 18 / Vue 3 / Ionic 8 / Vite / SPA)      │
│   标准 @capacitor/* API · window.Capacitor · 单源安全区 --native-safe-*  │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ WebMessagePort (PostMessage + 128-bit Nonce)
                                │ WebSchemeHandler (https://localhost / 自定义 Scheme)
┌───────────────────────────────▼─────────────────────────────────────────┐
│ Layer 2 · 纯 ArkTS 核心运行时 (@ohos-capacitor/runtime HAR)              │
│   • LocalSchemeHandler    : 拦截 rawfile/public/ 与 OTA bundle 目录      │
│   • CapacitorBridge       : Origin 校验 · Nonce 握手 · PluginCall 路由   │
│   • CapacitorWebView      : 完整生产级 Hooks + 多 WebView + NativeEmbed  │
│   • CapacitorPreloadPool  : BuilderNode / NodeController 后台预热池      │
│   • 5 个内置核心插件       : Http / Cookies / SystemBars / WebView / Console│
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ GeneratedPluginRegistry.ets (ohos-cap sync 生成)
┌───────────────────────────────▼─────────────────────────────────────────┐
│ Layer 3 · 26 个官方纯 ArkTS 插件 HAR + HarmonyOS 系统 Kit                │
│   @kit.ArkUI · @kit.ScanKit · @kit.CameraKit · @kit.PushKit             │
│   @kit.LocationKit · @kit.CoreFileKit · @kit.CryptoArchitectureKit      │
│   @kit.NetworkKit · @kit.SensorServiceKit · @kit.BasicServicesKit       │
└─────────────────────────────────────────────────────────────────────────┘
```

## 1. 零端口占用资源托管：`LocalSchemeHandler`

传统 Cordova 鸿蒙方案通常在 App 内部用 C++ 起一个 `http://127.0.0.1:xxxx` 代理服务，不仅带来端口冲突、应用退后台断连与 OpenSSL 编译地狱，还增加了攻击面。

`ohos-capacitor` 直接使用 `@kit.ArkWeb` 的 **`WebSchemeHandler`**：
- 默认以安全上下文 Origin（如 `https://localhost`）拦截所有 Web 请求，**无端口占用、无 TCP 握手开销**。
- 自动解析 `rawfile/public/` 静态资源、MIME Type、HTTP Range 流式切片以及 SPA History API 路由回退（`index.html`）。
- 与 **`LiveUpdate` OTA 引擎**深度集成：当 OTA 切换到新的持久化 Bundle 目录时，`LocalSchemeHandler` 无需重启进程即可将请求切换至已校验的 OTA 沙箱目录，并对所有路径执行 `realpath` 防穿越拦截。

## 2. 双向高性能安全桥：`WebMessagePort` + 128-bit Nonce

每次 ArkWeb 主帧加载完成时，`CapacitorBridge` 与前端注入脚本之间执行一次性加密握手：
1. **128-bit 真随机 Nonce**：使用 `@kit.CryptoArchitectureKit`（`cryptoFramework.createRandom()`）生成 16 字节十六进制会话令牌。
2. **主帧 Origin 严格校验**：仅允许配置的受信 Origin（`allowNavigation` / `server.url` / 本地 `https://localhost`）建立桥接端口，第三方 iframe 或不受信任外链默认无法调用任何原生插件。
3. **全双工 `WebMessagePort`**：插件调用（`PluginCall`）与原生事件推送（`notifyListeners`）全部走独立消息端口，支持高并发、大数据载荷与节流回调（如 `FileTransfer` 100ms 进度流与 `Geolocation` 持续定位）。

## 3. 4 层插件自动链接引擎

当你运行 `ohos-cap sync` 时，CLI 中的 `autolink` 引擎会按以下 4 层流水线自动完成全部配置：

1. **依赖发现层**：遍历 `package.json`（含 Monorepo workspace），识别所有声明了 `capacitor.ohos` 清单的插件包，同时将上游 `@capacitor/*` 自动别名映射到本地 `@ohos-capacitor/*` 纯 ArkTS HAR。
2. **OHPM 依赖同步层**：更新 `ohos/entry/oh-package.json5` 中的原生 HAR 依赖映射并调用真实 `ohpm install`。
3. **注册表代码生成层**：自动生成 `ohos/entry/src/main/ets/capacitor/GeneratedPluginRegistry.ets`，在应用冷启动时零反射静态注册全部插件类。
4. **Manifest 权限合并层**：聚合每个插件声明的 `requestPermissions`（含 `reason` 与 `usedScene`），幂等合并到 `ohos/entry/src/main/module.json5`，同时保留开发者手动添加的自定义权限。

## 4. 默认开启的生产级安全边界

| 安全防线 | 实现机制 | 默认行为 |
| :--- | :--- | :--- |
| **SSL/TLS 证书校验** | `CapacitorWebView.onSslErrorEvent` | **默认严格拦截（`handleCancel()`）**，仅在显式开启调试白名单时允许自签名 |
| **文件系统防穿越** | `Filesystem` / `LocalSchemeHandler` 路径规范化 | 严禁 `../` 越权逃逸出应用沙箱目录（`filesDir / cacheDir / tempDir`） |
| **桥接防 CSRF / 注入** | 主帧 Origin 白名单 + 128-bit `cryptoFramework` Nonce | 非主帧或未知域名调用原生桥直接丢弃并告警 |
| **敏感页面防截屏/录屏** | `PrivacyScreen` 调用 `window.setWindowPrivacyMode(true)` | 同时支持隐私遮罩层与后台多任务模糊 |
| **OTA 防变砖机制** | `LiveUpdate` SHA-256 校验 + `notifyAppReady()` 启动守卫 | 新包校验失败立即清理暂存目录；启动未确认就绪自动回滚至上一健康版本 |

## 延伸阅读

- **[生产级 WebView 与预渲染池指南](/guides/webview-hooks/)**
- **[纯 ArkTS OTA 热更新与防砖回滚机制](/guides/live-update/)**
- **[CLI 构建引擎完整参考](/cli/reference/)**
