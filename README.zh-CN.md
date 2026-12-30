# ohos-capacitor

> **面向 OpenHarmony / 鸿蒙全场景（手机、折叠屏、平板、2in1 PC）的 100% 纯 ArkTS Capacitor 8 原生运行时、完整 `hvigor`/`ohpm`/`hdc` 构建引擎与官方插件生态。**

[English](./README.md) | [架构设计文档](./docs/ARCHITECTURE.md) | [贡献与提交规范](./CONTRIBUTING.md)

## 为什么做 `ohos-capacitor`？

现有的部分鸿蒙混合容器方案仍沿用早期 Cordova 架构（C/C++ 内核 + 自建本地 Socket/HTTP 服务 + 强绑 OpenSSL 3.5 + 魔改老旧 CLI + 几十个割裂仓库），体积重、编译复杂、社区难参与，且缺少对鸿蒙 PC（2in1）与最新 Capacitor 8 安全模型的原生支持。

`ohos-capacitor` 从零按现代 **Capacitor 8** 标准设计，充分释放 OpenHarmony ArkWeb 原生能力：

- **100% 纯血 ArkTS 运行时**：零 C++、零 OpenSSL 依赖，基于 ArkWeb `WebSchemeHandler` + `customizeSchemes` 直接零拷贝加载 `rawfile` 资源（完整支持 Range 音视频流、SPA 回退与 Live Reload）。
- **严格遵循 Capacitor 8 安全模型**：仅允许主 Frame 授权 Origin 访问原生桥，采用 `WebMessagePort` 结构化消息回传与 `cryptoFramework` 真随机握手防劫持，杜绝 JS 字符串拼接注入风险。
- **完整构建与自动链接引擎（`ohos-cap`）**：原生解析标准 `capacitor.config.ts`，自动探测本地 DevEco Studio / SDK / `hvigorw` / `ohpm` / `hdc`，全自动完成资源同步、4 层插件 Autolinking、静态 `CapacitorPluginRegistry.ets` 生成、`oh-package.json5` / `build-profile.json5` 本地 HAR 同步、`module.json5` 权限/DeepLink 合并、跨模块 `deviceTypes` 一致性强制校验、一键 `hvigorw` 出包与 `hdc` 真机/热重载调试。
- **原生“一多”全场景支持**：采用华为官方推荐的单一 Universal Stage Model 工程，默认覆盖 `phone`（含折叠屏）、`tablet` 与 `2in1`（鸿蒙 PC），内置单一来源安全区/软键盘避让、栈式方向管理器、同层渲染（Native Embed）与全屏悬浮窗联动。

## 内置与官方纯 ArkTS 插件矩阵

- **5 大 Capacitor 8 内置核心插件**（`@ohos-capacitor/runtime`）：`CapacitorHttp`、`CapacitorCookies`、`SystemBars`、`WebView`、`Console`
- **14 个 Tier 1 + Tier 2 官方 Drop-in 插件**（自动映射替换 `@capacitor/*`）：
  - **Tier 1 基础能力**：`@ohos-capacitor/app`、`@ohos-capacitor/device`、`@ohos-capacitor/preferences`、`@ohos-capacitor/filesystem`、`@ohos-capacitor/network`、`@ohos-capacitor/keyboard`、`@ohos-capacitor/status-bar`、`@ohos-capacitor/splash-screen`
  - **Tier 2 硬件与系统能力**：`@ohos-capacitor/clipboard`、`@ohos-capacitor/haptics`、`@ohos-capacitor/browser`、`@ohos-capacitor/share`、`@ohos-capacitor/geolocation`、`@ohos-capacitor/camera`（基于鸿蒙隐私优先零权限系统相机/图库选择器）
- **鸿蒙 2in1 PC / 多窗口专属增强插件**：
  - `@ohos-capacitor/ohos-window`（窗口信息、标题设置、标题栏显隐、最大化/最小化/还原、vp 缩放、全屏与窗口状态事件）

## CLI 命令一览（`ohos-cap` / `cap-ohos`）

```bash
ohos-cap doctor                         # 自动探测 DevEco Studio、OpenHarmony SDK、hvigorw、ohpm、hdc
ohos-cap add [--force]                  # 生成 Universal 一多 Stage Model 原生工程
ohos-cap copy                           # 同步 webDir 与脱敏后的 capacitor.config.json 到 rawfile
ohos-cap update [--no-ohpm]             # 4 层插件自动发现、注册表代码生成、清单合并与 ohpm 安装
ohos-cap sync [--no-ohpm]               # 执行 copy + update + ohpm install --all
ohos-cap build [--mode debug|release] [--app]  # 调用真实 hvigorw assembleHap / assembleApp 出包
ohos-cap run [--target <id>] [--live-reload <url>] [--logs]  # hdc 安装启动、rport 热重载与 hilog 日志
ohos-cap open                           # 直接使用 DevEco Studio 打开 ohos/ 工程
ohos-cap plugin:create <pkg-name>       # 生成标准纯 ArkTS + TS 插件脚手架
```

## 目录结构

```text
ohos-capacitor/
├── packages/
│   ├── core-types/      # @ohos-capacitor/types — 共享配置、Bridge 通信协议与插件清单类型
│   ├── ohos-runtime/    # @ohos-capacitor/runtime — 纯 ArkTS 核心运行时 HAR
│   ├── cli/             # @ohos-capacitor/cli（ohos-cap / cap-ohos）— 完整构建/同步/运行引擎
│   └── templates/       # @ohos-capacitor/templates — Universal 一多 Stage Model 工程模板
├── plugins/             # 15 个纯 ArkTS 官方插件与鸿蒙 2in1 PC 增强插件
├── apps/
│   ├── ionic-vue/       # Ionic 8 + Vue 3 原生手感完整案例（集成全部 15 插件，已通过 API 26 实测）
│   ├── ionic-react/     # Ionic 8 + React 18 原生手感完整案例（集成全部 15 插件，已通过 API 26 实测）
│   └── kitchen-sink/    # 零依赖端到端冒烟验证应用
├── docs/                # 架构与接口规范文档
└── scripts/             # 仓库维护与双远端同步脚本
```

## 快速验证与真实 HAP 编译

```bash
pnpm install
pnpm run check
pnpm run doctor

# 构建 Kitchen Sink 前端产物并调用本机 hvigorw 编译出真实 .hap 包
pnpm --filter @ohos-capacitor/kitchen-sink build
node packages/cli/dist/bin.js add --cwd apps/kitchen-sink --force
node packages/cli/dist/bin.js build --cwd apps/kitchen-sink --mode debug
```

## 开源协议

[MIT](./LICENSE)
