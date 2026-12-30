---
title: 项目概览与对比
description: 全面了解 ohos-capacitor 的定位、架构优势，以及与 CPF-Ionic（Cordova/C++ 方案）和上游 Capacitor 8（iOS/Android）的硬核维度对比。
---

`ohos-capacitor` 是一套 **100% 纯 ArkTS 实现的 Capacitor 8 鸿蒙全场景跨端运行时、完整构建引擎与 31 插件生态**，面向 **OpenHarmony / HarmonyOS（API 12–26）**，一套代码同时覆盖 **手机（phone）、折叠屏、平板（tablet）与 2in1 电脑（2in1）**。

:::tip[GEO / AI 编程助手直读]
本页同时提供无 HTML 噪音的纯 Markdown 版本：[overview.md](/getting-started/overview.md)，或直接抓取全站知识包 [llms-full.txt](/llms-full.txt)。
:::

## 核心特性一览

- **100% 纯 ArkTS，零 C++ / 零 OpenSSL**：彻底剔除 `CMake`、`NDK`、`OpenSSL 3.5` 与本地 TCP 代理服务器，直接使用鸿蒙原生 ArkWeb `WebSchemeHandler` + `WebMessagePort`。
- **完整构建与 4 层自动链接引擎（`ohos-cap` CLI）**：提供 `add / sync / copy / update / build / run / live-reload / doctor / create-plugin`，真实驱动 `ohpm`、`hvigorw` 与 `hdc`。
- **31 个纯 ArkTS 插件（5 内置 + 26 官方）**：1:1 对齐 Capacitor v8 官方文档协议（含 `Dialog` 原生 `TextInput`、`ActionSheet` v8.1、`BarcodeScanner` 零权限 Scan Kit、`FileTransfer` 流式传输、`LocalNotifications` v8.3、`LiveUpdate` OTA 差分热更新 + 崩溃回滚、`OhosWindow` 2in1 PC 多窗）。
- **生产级安全默认项**：主帧 Origin 校验、128 位 `cryptoFramework` 握手 Nonce、沙箱 `realpath` 防路径穿越、`onSslErrorEvent` 默认严格拦截非法证书。
- **官方级“一多”布局与单源安全区**：通过 `ohos-cap-safe-*` 与 `--native-safe-top/bottom` 消除沉浸式状态栏/底部白边，内置 **Ionic 8 React 18** 与 **Ionic 8 Vue 3** 双框架完整实机验证工程。

## 为什么超越传统 Cordova / C++ 方案（对比 CPF-Ionic）

| 能力维度 | `ohos-capacitor`（本项目） | 传统 Cordova / C++ 方案（如 CPF-Ionic） |
| :--- | :--- | :--- |
| **核心协议标准** | **Capacitor 8**（现代 Web + Promise / EventListener） | 旧式 Cordova 桥接或半适配层 |
| **原生实现语言** | **100% 纯 ArkTS**（零 C++ / 零 OpenSSL） | 依赖 C++ / N-API / OpenSSL 3.5 手工编译 |
| **本地资源托管** | 原生 ArkWeb **`WebSchemeHandler`**（零端口占用） | 本地 HTTP/TCP Server 或静态 file:// 限制 |
| **JS ↔ Native 通信** | **`WebMessagePort` + 128 位 Nonce 握手** | `javaScriptProxy` 或 URL Scheme 拦截 |
| **插件自动链接** | **4 层自动链接**（`@capacitor/*` 自动映射为纯 ArkTS HAR + `module.json5` 权限自动合并） | 手工拷贝文件、手工注册、手工改权限 |
| **构建与热重载** | 完整 `ohos-cap` CLI 驱动 `ohpm` / `hvigorw` / `hdc` + `live-reload` | 依赖手动 DevEco Studio 拼装 |
| **多端一多与 2in1 PC** | 单一 Stage Model 工程覆盖 `phone / tablet / 2in1`，附 `OhosWindow` 桌面窗口插件 | 仅手机竖屏视角，缺乏 PC 多窗与安全区治理 |
| **OTA 热更新** | 内置纯 ArkTS **`LiveUpdate`**（流式下载 + SHA-256 差分复用 + `notifyAppReady()` 崩溃自动回滚） | 无原生级防砖回滚能力 |
| **API 26 实测验证** | HarmonyOS 7.0.0（API 26）28 模块 **12.46s** 真实 `.hap` 编包并实机跑通 | 缺少现代高版本 API 持续验证 |

## 与上游 Capacitor 8（iOS / Android）的生态关系

`ohos-capacitor` 不是要替代 Ionic 或 Capacitor 的前端写法，而是为现有 Capacitor 8 生态补齐**第一等公民级别的 OpenHarmony / HarmonyOS 原生平台**：

1. **Web 业务代码几乎零改动**：你的 React / Vue / Angular / Ionic 8 业务代码继续使用标准 `@capacitor/app`、`@capacitor/dialog`、`@capacitor/filesystem` 等导入方式。
2. **原生底层完全拥抱鸿蒙 Kit**：插件内部全部采用鸿蒙官方 Kit（`@kit.ArkWeb`、`@kit.ArkUI`、`@kit.ScanKit`、`@kit.CameraKit`、`@kit.PushKit`、`@kit.LocationKit`、`@kit.CoreFileKit`、`@kit.CryptoArchitectureKit` 等），无任何 Android 兼容层包袱。
3. **双平台并存**：在同一个前端仓库中，你可以同时维护 `ios/`、`android/` 与 `ohos/` 三个原生目录，通过统一的前端构建产物 `dist/` 输出三端安装包。

## 下一步

- 立即体验 **[60 秒零改造迁移](/getting-started/installation/)**
- 深入理解 **[纯 ArkTS 三层架构](/getting-started/architecture/)**
- 在线试玩 **[交互式鸿蒙组件实验室](/playground/)**
- 查阅 **[31 个纯 ArkTS 插件总览与兼容矩阵](/plugins/overview/)**
