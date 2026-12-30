---
title: 60 秒零改造迁移
description: 将现有的 React、Vue、Ionic 8 或上游 Capacitor 8（iOS/Android）项目快速迁移至 OpenHarmony / HarmonyOS，5 条命令自动链接 31 个纯 ArkTS 插件并编出真实 .hap。
---

无论是全新的前端项目，还是已经拥有 `ios/` 与 `android/` 的上游 Capacitor 8 生产项目，都可以在 **60 秒内、几乎不修改业务代码** 的前提下编译出纯血鸿蒙 `.hap` 安装包。

## 环境前置要求

| 工具 | 推荐版本 | 作用 |
| :--- | :--- | :--- |
| **Node.js & pnpm** | Node `>= 20`，pnpm `>= 9` | 运行 `ohos-cap` CLI 与前端构建 |
| **DevEco Studio / Command Line Tools** | API 12 – API 26（已在 HarmonyOS 7.0.0 API 26 实测） | 提供 `ohpm`、`hvigorw`、`hdc` 与 ArkTS SDK |
| **鸿蒙设备或模拟器** | 真机或 DevEco Local Emulator（如 `NaviTap_API26`） | 真机/模拟器安装与调试 |

运行环境体检确认工具链状态：

```bash
npx ohos-cap doctor
```

## 5 条命令完成迁移与真机运行

假设你已经有一个标准的 Capacitor 8 项目（包含 `capacitor.config.ts` 与前端构建产物目录 `dist/`）：

### 第 1 步：安装 `ohos-capacitor` 平台与 CLI

```bash
pnpm add @ohos-capacitor/core
pnpm add -D @ohos-capacitor/cli
```

### 第 2 步：初始化通用鸿蒙 Stage Model 工程

```bash
npx ohos-cap add
```

该命令会自动生成符合华为“一次开发、多端部署”规范的 `ohos/` 原生目录（默认覆盖 `phone`、`tablet`、`2in1` 设备类型，并预置沉浸式单源安全区与 `CapacitorWebView` 容器）。

### 第 3 步：构建前端产物

```bash
pnpm run build
```

### 第 4 步：执行同步与 4 层插件自动链接

```bash
npx ohos-cap sync
```

`ohos-cap sync` 会自动完成以下 4 件硬核工作（无需手工改一行原生代码）：
1. **静态资源同步**：将 `webDir`（如 `dist/`）同步至 `ohos/entry/src/main/resources/rawfile/public/`，并写出 `capacitor.config.json`。
2. **上游包别名自动映射**：扫描 `package.json` 中的 `@capacitor/*` 与 `@ohos-capacitor/*` 依赖，自动映射为对应的纯 ArkTS HAR 插件包。
3. **自动生成 ArkTS 注册表与 `oh-package.json5`**：写入 `GeneratedPluginRegistry.ets`，并调用 `ohpm install` 完成原生依赖链接。
4. **权限智能合并**：自动汇总所有已安装插件所需的鸿蒙权限（如 `ohos.permission.INTERNET`、`ohos.permission.VIBRATE`、`ohos.permission.APPROXIMATELY_LOCATION`），无损合并至 `entry/src/main/module.json5`。

### 第 5 步：真实 `hvigorw` 编包并推送至设备/模拟器

```bash
# 方式 A：构建 Debug/Release .hap 并通过 hdc 安装启动
npx ohos-cap run

# 方式 B：局域网热重载开发模式（自动设置 hdc rport 反向端口映射）
npx ohos-cap live-reload --url http://127.0.0.1:5173
```

## 前端代码零改动示例

上游 Capacitor 8 代码完全不需要改为鸿蒙专用 API：

```ts
import { App } from '@capacitor/app';
import { Device } from '@capacitor/device';
import { Dialog } from '@capacitor/dialog';
import { BarcodeScanner } from '@capacitor/barcode-scanner';

// 在鸿蒙上自动路由至纯 ArkTS 原生实现
const info = await Device.getInfo();
const { value, cancelled } = await Dialog.prompt({
  title: '鸿蒙原生输入框',
  message: `当前设备：${info.model} (${info.osVersion})`,
  inputPlaceholder: '使用 ArkUI ComponentContent + TextInput 渲染',
});

if (!cancelled && value) {
  // 零权限拉起华为官方 @kit.ScanKit
  const { ScanResult } = await BarcodeScanner.scanBarcode({ hint: 17 });
  console.log('扫码结果：', ScanResult);
}
```

:::note[自动回退与双包名兼容]
针对部分社区惯用双包名插件（例如 `@capacitor/privacy-screen` 与 `@capacitor-community/privacy-screen`），`ohos-cap sync` 均已内置双向别名映射，无需更改 `package.json`。
:::

## 验证是否已接入原生桥

在应用启动后，打开 DevTools 或执行：

```ts
import { Capacitor } from '@capacitor/core';

console.log(Capacitor.getPlatform()); // 'ohos'
console.log(Capacitor.isNativePlatform()); // true
console.log(Capacitor.isPluginAvailable('BarcodeScanner')); // true
```

## 常见问题排查

- **`hvigorw` 找不到 SDK？** 运行 `npx ohos-cap doctor` 检查 `DEVECO_SDK_HOME` 与 `OHPM_HOME` 环境变量。
- **底部或顶部出现白边？** 参阅 **[一多适配与安全区指南](/guides/one-multi/)**，使用内置 `--native-safe-top` / `--native-safe-bottom` CSS 变量替代无效的 `env(safe-area-inset-*)`。
- **Ionic 8 React/Vue 切换 Tab 整页刷新？** 确保使用 SPA 内部路由状态切换 Tab，避免触碰原生 `window.location` 重载。
