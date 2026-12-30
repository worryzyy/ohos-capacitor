---
title: 常见问题 FAQ
description: 关于 ohos-capacitor 架构原理、与 Flutter/原生 ArkUI 的关系、与 CPF-Ionic 的差异、迁移成本与安全机制的高频问题解答。
---

## 架构与技术选型

### 1. 用 Capacitor 构建鸿蒙 App，本质还是 WebView 应用吗？和原生 ArkUI / Flutter 有什么区别？

是的。`ohos-capacitor` 的本质是 **鸿蒙原生 Stage Model 外壳 + 高性能 ArkWeb 渲染引擎 + 31 个纯 ArkTS 原生系统插件**，与 iOS 端（WKWebView + Swift）和 Android 端（Android WebView + Kotlin）完全同构：

- **相比纯原生 ArkUI**：Web 团队无需重写全部页面，可直接复用现有的 React / Vue / Ionic 8 业务代码与组件库，同时在需要原生能力（扫码、相机、通知、防截屏、2in1 多窗、OTA）时直接调用鸿蒙原生 Kit。
- **相比 Flutter**：Flutter 依赖自绘图形引擎（Impeller/Skia）与 Dart 生态；Capacitor 依赖标准 HTML/CSS/TypeScript 与 Web 生态，包体积更可控，且天然支持 OTA 静态资源增量热更新。
- **如何消除“浏览器味”？** 通过 `ohos-capacitor` 的沉浸式边到边安全区（`--native-safe-*`）、原生 `Dialog` / `ActionSheet` / `Toast`、物理返回键路由（`App.backButton`）、`Haptics` 震动反馈与 `CapacitorPreloadPool` 预渲染池，可以实现接近原生的交互观感。

### 2. `ohos-capacitor` 与 CPF-Ionic（AtomGit）有什么核心区别？

| 维度 | `ohos-capacitor` | CPF-Ionic |
| :--- | :--- | :--- |
| 底层语言 | **100% 纯 ArkTS** | 依赖 C++ / OpenSSL 3.5 |
| 本地资源加载 | 原生 **`WebSchemeHandler`** | 本地代理或旧式协议 |
| 协议标准 | **Capacitor 8**（对齐 v8 官方 API） | Cordova 衍生架构 |
| 工具链 | 完整 `ohos-cap` CLI（4 层自动链接 + `hvigorw` / `ohpm` / `hdc`） | 手工集成成本高 |
| 一多与 2in1 PC | 原生单工程覆盖 `phone / tablet / 2in1` + `OhosWindow` | 缺乏 PC 桌面窗口适配 |

## 迁移与兼容性

### 3. 现有的 iOS / Android Capacitor 8 项目需要改业务代码吗？

**几乎零改造。** 保留你现有的 `@capacitor/*` 导入，安装 `@ohos-capacitor/core` 和 `@ohos-capacitor/cli` 后执行 `ohos-cap add && ohos-cap sync`，CLI 会自动将上游 `@capacitor/*` 依赖映射为纯 ArkTS HAR，并自动合并 `module.json5` 权限。

### 4. 支持哪些 OpenHarmony / HarmonyOS 版本与设备？

- **系统 API 范围**：OpenHarmony / HarmonyOS **API 12 – API 26**（已持续在 HarmonyOS 7.0.0 API 26 模拟器完成 28 模块真实 `.hap` 编包与运行验证）。
- **设备形态**：单工程同时支持 **手机（phone）、折叠屏、平板（tablet）、2in1 电脑（2in1）**。

### 5. `Camera` 和 `BarcodeScanner` 为什么标注为“零权限”？

遵循华为鸿蒙最新的最小权限安全设计：
- **`Camera`** 优先调用系统级 `cameraPicker` / `PhotoViewPicker`，由系统进程托管拍照与相册选择，**无需向用户申请敏感的相机或图库读写权限**。
- **`BarcodeScanner`** 直接调用华为官方 **`@kit.ScanKit`（`scanBarcode.startScanForResult`）**，1:1 支持全部 17 种条码/二维码格式，同样**零相机权限**即可高帧率扫码，并自动支持远距离自动变焦与弱光补光。

## 开发、调试与安全

### 6. 为什么页面顶部或底部出现白边？怎么解决？

在鸿蒙全屏沉浸模式下，ArkWeb 对标准 CSS `env(safe-area-inset-top)` 的支持在不同系统版本存在差异。`ohos-capacitor` 内置了**单源安全区同步机制**，会在窗口避让区变化时自动注入 `--native-safe-top`、`--native-safe-bottom`、`--native-safe-left`、`--native-safe-right` CSS 变量。在你的根容器或固定导航栏中直接使用 `var(--native-safe-top, 0px)` 即可彻底消除上下白边。

### 7. 开发期支持类似 Vite 的热重载吗？

支持。运行 `npx ohos-cap live-reload --url http://127.0.0.1:5173`，CLI 会自动通过 `hdc rport` 建立 USB/模拟器反向端口转发，并临时把 WebView 指向你的本地开发服务器，改完代码毫秒级刷新。

### 8. OTA 热更新（`LiveUpdate`）如果推了坏包导致白屏怎么办？

`LiveUpdate` 内置**双保险机制**：
1. **下载校验期**：流式写入临时目录 + SHA-256 哈希校验 + `zlib.decompressFile` 解压，任意环节失败立即清理暂存目录，不污染线上版本。
2. **启动守卫期**：切换到新 Bundle 后，若前端未在设定超时内调用 `LiveUpdate.notifyAppReady()`，下次启动时原生运行时会自动判定新包崩溃并无缝回滚到上一个稳定 Bundle 或内置 `rawfile` 包。
