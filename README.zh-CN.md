# ohos-capacitor

> **100% 纯 ArkTS 实现的 Capacitor 8 运行时、完整 `hvigor`/`ohpm`/`hdc` 构建与自动链接引擎，以及 31 插件全场景生态（5 个内置 + 26 个官方纯 ArkTS 插件），原生支持 OpenHarmony / HarmonyOS 手机、折叠屏、平板与 2in1 电脑。**

[English](./README.md) | [60 秒零改造迁移指南](./docs/MIGRATION.md) | [API 与 31 插件兼容矩阵](./docs/COMPATIBILITY.md) | [架构设计文档](./docs/ARCHITECTURE.md)

## 为什么选择 `ohos-capacitor`？

传统鸿蒙混合框架移植方案（如基于 `cordova-openharmony` 演进的 `CPF-Ionic`）背负着沉重的 C/C++ 与 Cordova 历史包袱：自研本地 TCP/HTTP 代理、手动编译外部 OpenSSL 3.5（`libcapacitor.so`）、默认放行无效 SSL 证书、手动维护 `oh-package.json5` 与分散的 50 个独立仓库。

`ohos-capacitor` 从零以 **Capacitor 8 现代安全与插件架构** 原生重构：

| 核心维度 | 传统 Cordova 衍生方案（`CPF-Ionic`） | `ohos-capacitor` |
| --- | --- | --- |
| **原生运行时** | C/C++ + 自研 Socket/HTTP + 外部 OpenSSL 3.5 | **100% 纯 ArkTS HAR**，零 C++、零 OpenSSL |
| **本地资源服务** | 本地 C++ TCP/HTTP 代理 | 鸿蒙原生 ArkWeb `WebSchemeHandler` + `customizeSchemes`（零拷贝 `rawfile` + Range 流式传输） |
| **通信与 TLS 安全** | C++/Cordova 桥；SSL 错误默认 `handleConfirm()` | **Capacitor 8 安全模型**：主帧 Origin 校验 + `WebMessagePort` + `cryptoFramework` 128-bit Nonce + SSL 错误默认安全拦截 `handleCancel()` |
| **生产级 WebView 容器** | `MainPage.ets` 回调 | `CapacitorWebView` 完整支持 `onShowFileSelector`（`<input type="file">`）、`onPermissionRequest`（WebRTC）、原生 `alert/confirm`、沙箱下载代理、`onRenderExited` 渲染进程崩溃自愈、`textZoomRatio` 适老化缩放、`onBackPress` 侧滑返回、`CapacitorPreloadPool` 离线预渲染秒开、`px2vp` 同层渲染精确定位 |
| **构建与自动链接引擎** | 二改旧版 `@ionic/cli`（`hionic`）+ 手动拷贝 `assets` | 真实 **`hvigorw` / `ohpm` / `hdc`** 构建引擎（`ohos-cap`）：4 层插件自动发现、`@capacitor/*` 无缝别名接管、自动生成 `CapacitorPluginRegistry.ets`、自动合并 `module.json5` 与 `build-profile.json5` |
| **企业级热更新（OTA）** | C++ CHCP 插件 | 纯 ArkTS **`@ohos-capacitor/live-update`**：HTTPS Manifest 差量/全量更新、`@kit.CryptoArchitectureKit` SHA-256 强校验、原子切换、`notifyAppReady()` **启动失败自动回滚** |
| **鸿蒙一多与 2in1 电脑** | 偏重手机端 | 单一通用 Stage Model 工程（`phone` / `tablet` / `2in1`）、单源安全区 `--native-safe-*`、全屏沉浸、断点与方向栈、`@ohos-capacitor/ohos-window` 桌面多窗控制 |

## 31 个纯 ArkTS 插件全景（5 内置 + 26 官方）

- **5 个内置 Capacitor 8 核心插件**（`@ohos-capacitor/runtime`）：
  `CapacitorHttp`、`CapacitorCookies`、`SystemBars`、`WebView`、`Console`
- **26 个官方纯 ArkTS 插件 HAR**（支持直接沿用上游 `@capacitor/*` / `@capgo/*` / `@capacitor-community/*` 包名自动映射）：
  - **核心与生命周期（8）**：`app`、`device`、`preferences`、`filesystem`、`network`、`keyboard`、`status-bar`、`splash-screen`
  - **硬件、相机与鸿蒙零权限系统选择器（8）**：`camera`（零权限 `cameraPicker` / `PhotoViewPicker`）、`barcode-scanner`（零权限 `@kit.ScanKit` 扫码）、`geolocation`、`haptics`、`clipboard`、`share`、`browser`、`app-launcher`
  - **原生交互、通知与隐私保护（7）**：`dialog`、`toast`、`action-sheet`、`screen-orientation`、`privacy-screen`（防截屏防录屏）、`local-notifications`、`push-notifications`（华为 Push Kit）
  - **文件传输、热更新与 2in1 PC 多窗（3）**：`file-transfer`、`live-update`（纯 ArkTS SHA-256 校验 OTA + 自动回滚）、`ohos-window`（2in1 PC 窗口标题/最大化/还原/缩放控制）

完整 API 12–26 兼容矩阵见 [docs/COMPATIBILITY.md](./docs/COMPATIBILITY.md)。

## 60 秒零改造上手（已有 Capacitor 8 项目直接出鸿蒙包）

```bash
# 1. 检测本机 DevEco Studio、OpenHarmony SDK、hvigorw、ohpm 与 hdc
npx ohos-cap doctor

# 2. 生成鸿蒙一多通用 Stage Model 工程（ohos/）
npx ohos-cap add

# 3. 同步前端资源 + 自动映射 @capacitor/* 到纯 ArkTS 插件 + 合并权限
npx ohos-cap sync

# 4. 调用真实 hvigorw 编译 .hap 并安装启动到鸿蒙真机/模拟器
npx ohos-cap build --mode debug
npx ohos-cap run
```

详细迁移、多 WebView 混合研发、预渲染池与 npm/OHPM 发包流程见 [docs/MIGRATION.md](./docs/MIGRATION.md)。

## 本地开发与验证

```bash
pnpm install
pnpm run check          # 全仓 34 个包类型检查 + 构建 + Runtime/Template/CLI/端到端迁移测试
pnpm run release:check  # 校验全部 30 个 npm 包、27 个 OHPM HAR 元数据与 npm pack --dry-run
```

## 开源协议

[MIT](./LICENSE)
