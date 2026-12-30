# ohos-capacitor

> **面向 OpenHarmony / 鸿蒙全场景（手机、折叠屏、平板、2in1 PC）的 100% 纯 ArkTS Capacitor 8 原生运行时、完整 `hvigor`/`ohpm`/`hdc` 构建引擎与官方插件生态。**

[English](./README.md) | [架构设计文档](./docs/ARCHITECTURE.md) | [贡献与提交规范](./CONTRIBUTING.md)

## 为什么做 `ohos-capacitor`？

现有的部分鸿蒙混合容器方案仍沿用早期 Cordova 架构（C/C++ 内核 + 自建本地 Socket/HTTP 服务 + 强绑 OpenSSL 3.5 + 魔改老旧 CLI + 几十个割裂仓库），体积重、编译复杂、社区难参与，且缺少对鸿蒙 PC（2in1）与最新 Capacitor 8 安全模型的原生支持。

`ohos-capacitor` 从零按现代 **Capacitor 8** 标准设计，充分释放 OpenHarmony ArkWeb 原生能力：

- **100% 纯血 ArkTS 运行时**：零 C++、零 OpenSSL 依赖，基于 ArkWeb `WebSchemeHandler` + `customizeSchemes` 直接零拷贝加载 `rawfile` 资源（完整支持 Range 音视频流、SPA 回退与 Live Reload）。
- **严格遵循 Capacitor 8 安全模型**：仅允许主 Frame 授权 Origin 访问原生桥，采用 `WebMessagePort` 结构化消息回传，杜绝 JS 字符串拼接注入风险。
- **完整构建与自动链接引擎（`ohos-cap`）**：原生解析标准 `capacitor.config.ts`，自动探测本地 DevEco Studio / SDK / `hvigor` / `ohpm` / `hdc`，全自动完成资源同步、插件 Autolinking、静态 `CapacitorPluginRegistry.ets` 生成、`module.json5` 权限/DeepLink 合并、全模块 `deviceTypes` 一致性同步、一键 `hvigorw` 出包与 `hdc` 真机/模拟器运行调试。
- **原生“一多”全场景支持**：采用华为官方推荐的单一 Universal Stage Model 工程，默认覆盖 `phone`（含折叠屏）、`tablet` 与 `2in1`（鸿蒙 PC），内置单一来源安全区/软键盘避让、栈式方向管理器与全屏悬浮窗联动。
- **4 层无限扩展插件体系**：支持官方 `@capacitor/*` Drop-in 自动映射、去中心化社区插件自动发现、项目私有插件与可选扩展。

## 目录结构

```text
ohos-capacitor/
├── packages/
│   ├── core-types/      # @ohos-capacitor/types — 共享配置、Bridge 通信协议与插件清单类型
│   ├── ohos-runtime/    # @ohos-capacitor/runtime — 纯 ArkTS 核心运行时 HAR
│   ├── cli/             # @ohos-capacitor/cli（ohos-cap / cap-ohos）— 完整构建/同步/运行引擎
│   └── templates/       # @ohos-capacitor/templates — Universal 一多 Stage Model 工程模板
├── plugins/             # 纯 ArkTS 官方插件与鸿蒙专属增强插件
├── apps/                # Ionic 8 + Capacitor 8 端到端全功能验证应用
├── docs/                # 架构与接口规范文档
└── scripts/             # 仓库维护与双远端同步脚本
```

## 快速开发验证

```bash
pnpm install
pnpm run check
pnpm run doctor
```

## 开源协议

[MIT](./LICENSE)
