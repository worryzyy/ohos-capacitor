<div align="center">
  <a href="https://worryzyy.github.io/ohos-capacitor/">
    <img src="./docs/assets/hero-banner.svg" alt="ohos-capacitor — 100% 纯 ArkTS 鸿蒙 Capacitor 8 运行时与构建引擎" width="100%" />
  </a>

  <br /><br />

  <p>
    <strong>100% 纯 ArkTS 实现的 Capacitor 8 鸿蒙运行时、构建与自动链接引擎，支持将任意 React、Vue、Angular、Svelte 或 Ionic Web 应用一键构建为 HarmonyOS / OpenHarmony 原生应用（覆盖手机、折叠屏、平板与 2in1 电脑）。</strong>
  </p>

  <p>
    <a href="https://www.npmjs.com/package/@ohos-capacitor/cli"><img src="https://img.shields.io/npm/v/@ohos-capacitor/cli?label=npm&color=0A59F7&style=flat-square" alt="npm version" /></a>
    <a href="https://github.com/worryzyy/ohos-capacitor/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/worryzyy/ohos-capacitor/ci.yml?branch=main&label=CI&style=flat-square" alt="CI Status" /></a>
    <a href="https://worryzyy.github.io/ohos-capacitor/"><img src="https://img.shields.io/badge/文档站-在线访问-0A59F7?style=flat-square" alt="文档站" /></a>
    <img src="https://img.shields.io/badge/HarmonyOS-API%2012--26-0F172A?style=flat-square" alt="HarmonyOS API 12-26" />
    <img src="https://img.shields.io/badge/运行时-100%25%20纯%20ArkTS-059669?style=flat-square" alt="100% 纯 ArkTS" />
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-475569?style=flat-square" alt="MIT License" /></a>
  </p>

  <p>
    <a href="https://worryzyy.github.io/ohos-capacitor/">在线文档</a> ·
    <a href="#快速开始">快速开始</a> ·
    <a href="#可视化工作台与-ai-agent-skill">Studio 与 AI Skill</a> ·
    <a href="#31-个纯-arkts-插件生态">插件生态 (31)</a> ·
    <a href="./docs/MIGRATION.md">迁移指南</a> ·
    <a href="./README.md">English</a>
  </p>
</div>

---

## 核心特性

- **100% 纯 ArkTS 原生运行时** — 面向鸿蒙 Stage Model 从零设计的 `@ohos-capacitor/runtime` HAR，直接基于官方 HarmonyOS Kits 构建，架构轻量、接入便捷，无需额外配置外部 NDK 工具链。
- **原生 ArkWeb 通道与 Capacitor 8 安全模型** — 基于 `WebSchemeHandler` + `customizeSchemes` 提供零拷贝 `rawfile` 与沙箱资源托管（支持 HTTP Range 流式播放），桥接层采用 `WebMessagePort` + `@kit.CryptoArchitectureKit` 128-bit Nonce 握手、严格主帧 Origin 校验及 SSL 异常默认安全拦截。
- **无缝接管上游 `@capacitor/*` 依赖** — 已有 iOS / Android Capacitor 8 项目无需改写业务 JS 导入路径。四层自动链接引擎自动将 `@capacitor/*`、`@capgo/*`、`@capacitor-community/*` 映射为纯 ArkTS HAR，生成 `CapacitorPluginRegistry.ets` 并合并 `module.json5` 权限。
- **31 个纯 ArkTS 插件生态** — 5 个内置核心插件 + 26 个官方纯 ArkTS HAR，原生接入鸿蒙零权限系统选择器（`cameraPicker`、`PhotoViewPicker`、`@kit.ScanKit`）、Push Kit、本地通知、SHA-256 强校验 OTA 热更新（启动失败自动回滚）、防截屏保护及 2in1 PC 多窗控制。
- **ArkWeb `NativeEmbed` 同层渲染** — 通过 `NodeRenderType.RENDER_TYPE_TEXTURE` 将原生 ArkUI `@Component` 直接嵌入可滚动的 HTML `<embed type="native/..." />` 节点，支持原生与 Web 双向事件通信。
- **自动化签名与全链路工程引擎** — 直接驱动 `hvigorw`、`ohpm` 与 `hdc`，内置华为 AGC 云端自动签名（`ohos-cap sign --agc`）、离线 OpenHarmony SDK 自动签名以及 USB 反向代理热重载（`hdc rport`）。
- **可视化工作台与官方 AI Agent Skill** — 提供零依赖本地可视化工作台 `npx ohos-cap studio`（设备选择、一键构建/运行/热重载、签名中心、实时 HiLog、真机截屏），并提供开箱即用的 [`skills/ohos-capacitor/SKILL.md`](./skills/ohos-capacitor/SKILL.md) 供 AI 编程助手直接调用。

<div align="center">
  <img src="./docs/assets/showcase-real.png" alt="ohos-capacitor 五联等距 HarmonyOS API 26 实机全景展示 — 纯 ArkTS、31 插件、ArkWeb 同层渲染、Ionic 8 组件与深色模式" width="100%" />
</div>

---

## 系统架构

```mermaid
flowchart LR
  subgraph Web["Web 应用层 (React · Vue · Angular · Svelte · Ionic)"]
    App["Web 前端 · capacitor://localhost"]
    Embed["<embed type='native/*' />"]
  end

  subgraph Bridge["ArkWeb 通信与安全桥"]
    Scheme["WebSchemeHandler\n(rawfile / OTA 沙箱 / Range)"]
    Port["WebMessagePort\n(128-bit Nonce · Origin 校验)"]
    Tex["NativeEmbed\n(RENDER_TYPE_TEXTURE)"]
  end

  subgraph Runtime["@ohos-capacitor/runtime (100% 纯 ArkTS HAR)"]
    Host["CapacitorHost & CapacitorWebView\n(一多适配 · 安全区 · 离线预渲染池)"]
    Plugins["5 个内置 + 26 个官方纯 ArkTS 插件"]
  end

  subgraph OS["HarmonyOS / OpenHarmony Stage Model (API 12–26)"]
    Kits["ArkUI · ArkWeb · CameraKit · ScanKit\nPushKit · CryptoArchitectureKit · Window"]
  end

  App <--> Scheme
  App <--> Port
  Embed <--> Tex
  Scheme --> Host
  Port --> Host
  Tex --> Host
  Host --> Plugins
  Plugins --> Kits
```

---

## 快速开始

### 新建或接入已有 Web 项目

```bash
# 1. 安装 CLI（已发布至 npmjs）
npm install -D @ohos-capacitor/cli

# 2. 检查本机 DevEco Studio、OpenHarmony SDK、hvigorw、ohpm 与 hdc
npx ohos-cap doctor

# 3. 生成“一次开发多端部署” Stage Model 工程（phone · tablet · 2in1）
npx ohos-cap add

# 4. 构建前端产物、同步资源、自动链接纯 ArkTS 插件并合并权限
npm run build
npx ohos-cap sync

# 5. 编译 .hap 并直接安装启动到鸿蒙真机或模拟器
npx ohos-cap run
```

### 已有 Capacitor 8 iOS / Android 仓库无缝接入

一条命令将鸿蒙同步挂载到官方 `npx cap sync / copy / update` 生命周期钩子：

```bash
npx ohos-cap migrate
npx cap sync
```

### 真机 / 模拟器 USB 热重载

```bash
# 启动 Vite / React / Vue 开发服务器后，通过 hdc rport 反向代理实时刷新真机
npx ohos-cap live-reload --url http://127.0.0.1:5173
```

---

## 可视化工作台与 AI Agent Skill

### `ohos-cap studio` — 本地可视化工作台

无需记忆命令行参数，一键拉起本地可视化工作台：

```bash
npx ohos-cap studio
```

- **工程与设备控制台** — 自动识别已连接的鸿蒙物理真机与模拟器，支持一键 `sync` / `build` / `run` / `live-reload`，SSE 实时流式输出日志。
- **签名中心** — 查看 `build-profile.json5` 签名状态、一键读取真机 UDID、离线 OpenHarmony 自动签名或对接华为 AGC 云端接口自动申领真机调试证书。
- **插件总览、HiLog 与实时截屏** — 浏览全部 31 个纯 ArkTS 插件、查看实时原生日志并抓取设备画面。

### 官方 AI Agent Skill

仓库内置 [`skills/ohos-capacitor/SKILL.md`](./skills/ohos-capacitor/SKILL.md)，可安装至 Antigravity、Claude Code、Cursor 或 OpenCode，让 AI 助手直接完成鸿蒙工程迁移、签名、编译与真机联调：

```bash
mkdir -p ~/.agents/skills/ohos-capacitor
cp skills/ohos-capacitor/SKILL.md ~/.agents/skills/ohos-capacitor/SKILL.md
```

---

## ArkWeb `NativeEmbed` 同层渲染

在可滚动的 HTML 页面中直接嵌入原生 ArkUI 组件，告别浮层覆盖与滚动错位：

```html
<!-- 在 React / Vue / Ionic 页面中直接声明 -->
<embed
  id="hero-card"
  type="native/card"
  data-title="HarmonyOS ArkUI"
  data-subtitle="嵌入 Web DOM 的原生同层纹理组件"
  style="width: 100%; height: 148px; display: block;"
/>
```

```ts
// 在前端监听来自原生 ArkUI 组件的双向交互事件
window.addEventListener("nativeEmbedEvent", (e: Event) => {
  console.log("ArkUI 原生组件回调:", (e as CustomEvent).detail);
});
```

运行时内置 `native/card` 与 `native/video` 同层组件工厂，可通过 `host.getNativeEmbedRegistry().registerFactory(...)` 扩展自定义原生 ArkUI 组件。

---

## 自动化签名（命令行与华为 AGC 云端 API）

```bash
# 查看当前签名配置与已连接真机 UDID
npx ohos-cap sign --check

# 方式一：对接华为 AppGallery Connect 官方云端接口（鸿蒙商业真机调试证书自动申领）
npx ohos-cap sign --agc --client-id <ID> --client-secret <SECRET>

# 方式二：100% 离线调用 OpenHarmony SDK 自动签名（OpenHarmony 真机与模拟器）
npx ohos-cap sign --auto --type OpenHarmony

# 方式三：复用本机其他 DevEco 工程已签好的 signingConfigs
npx ohos-cap sign --import-from ../other-app/ohos/build-profile.json5
```

---

## 31 个纯 ArkTS 插件生态

**5 个内置核心插件**（随 `@ohos-capacitor/runtime` 内置）：`CapacitorHttp`、`CapacitorCookies`、`SystemBars`、`WebView`、`Console`。

**26 个官方纯 ArkTS 插件 HAR**（同时面向 **npm** 与 **OHPM 中心仓** 分发）：

| 分类 | 包名（`@ohos-capacitor/*`） | 自动接管上游包 | 底层 HarmonyOS Kit |
| --- | --- | --- | --- |
| **核心与存储** | `app`、`device`、`preferences`、`filesystem`、`network`、`keyboard`、`status-bar`、`splash-screen` | `@capacitor/*` | `AbilityKit`、`BasicServicesKit`、`ArkData`、`CoreFileKit`、`NetworkKit`、`IMEKit`、`ArkUI` |
| **硬件与零权限系统选择器** | `camera`、`barcode-scanner`、`geolocation`、`haptics`、`clipboard`、`share`、`browser`、`app-launcher` | `@capacitor/*`、`@capacitor-mlkit/barcode-scanning` | `CameraKit` (`cameraPicker`)、`MediaLibraryKit`、`ScanKit`、`LocationKit`、`SensorServiceKit`、`ShareKit` |
| **原生交互与通知** | `dialog`、`toast`、`action-sheet`、`screen-orientation`、`privacy-screen`、`local-notifications`、`push-notifications` | `@capacitor/*`、`@capacitor-community/privacy-screen` | `ArkUI` (`promptAction` / `window`)、`NotificationKit`、`PushKit` |
| **传输、热更新与 2in1 电脑** | `file-transfer`、`live-update`、`ohos-window` | `@capacitor/file-transfer`、`@capgo/capacitor-updater` | `NetworkKit`、`CryptoArchitectureKit` (SHA-256)、`ArkUI` 桌面多窗 |

完整 API 12–26 与多设备兼容矩阵见 [`docs/COMPATIBILITY.md`](./docs/COMPATIBILITY.md)。

---

## 包分发与仓库生态

| 分发源 | 作用域 | 包数量 | 安装命令 |
| --- | --- | --- | --- |
| **npm** | `@ohos-capacitor/*` | 30 个包（`cli`、`types`、`templates`、26 个插件） | `npm i -D @ohos-capacitor/cli` |
| **OHPM 中心仓** | `@ohos-capacitor/*` | 27 个纯 ArkTS `.har`（`runtime` + 26 个插件） | `ohpm install @ohos-capacitor/runtime` |

---

## 仓库目录结构

```text
ohos-capacitor/
├── packages/
│   ├── core-types/      # @ohos-capacitor/types — 桥接协议、配置与插件清单类型定义
│   ├── ohos-runtime/    # @ohos-capacitor/runtime — 100% 纯 ArkTS 核心运行时 HAR
│   ├── cli/             # @ohos-capacitor/cli — add/sync/build/run/sign/studio/live-reload/migrate
│   └── templates/       # @ohos-capacitor/templates — 鸿蒙一多通用 Stage Model 模板
├── plugins/             # 26 个纯 ArkTS 官方 Capacitor 8 与鸿蒙原生插件
├── apps/
│   ├── docs/            # Astro Starlight 文档站（https://worryzyy.github.io/ohos-capacitor/）
│   ├── ionic-react/     # Ionic 8 + React 18 全插件展示应用
│   ├── ionic-vue/       # Ionic 8 + Vue 3 全插件展示应用（已在 MatePad 真机与 API 26 模拟器验证）
│   └── kitchen-sink/    # 零依赖运行时冒烟验证应用
├── skills/              # 官方 AI Agent Skill（skills/ohos-capacitor/SKILL.md）
├── docs/                # 架构设计、兼容矩阵与迁移指南
└── scripts/             # 发包检查、npm 打包与 OHPM HAR 构建发布编排脚本
```

---

## 本地开发与发包校验

```bash
pnpm install
pnpm run check          # 全仓构建、类型检查与单元/端到端测试
pnpm run release:check  # 校验 30 个 npm 包与 27 个 OHPM HAR 元数据及必备文档
pnpm run ohpm:pack      # 调用 hvigorw assembleHar 编译并校验全部 27 个 Release .har 包
```

## 相关文档

- **在线文档站**：[https://worryzyy.github.io/ohos-capacitor/](https://worryzyy.github.io/ohos-capacitor/)
- [架构设计规范](./docs/ARCHITECTURE.md)
- [60 秒迁移与生产部署指南](./docs/MIGRATION.md)
- [API 12–26 与 31 插件兼容矩阵](./docs/COMPATIBILITY.md)

## 开源协议

[MIT](./LICENSE) © 2026 ohos-capacitor contributors
