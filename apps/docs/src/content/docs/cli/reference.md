---
title: CLI 构建引擎参考
description: ohos-cap CLI 全套命令参考：add、sync、copy、update、build、run、live-reload、doctor 与 create-plugin 的参数与底层执行机制。
---

`@ohos-capacitor/cli` 提供命令行工具 `ohos-cap`，完整封装了 OpenHarmony / HarmonyOS 原生工程生成、4 层插件自动链接、`ohpm` 包管理、`hvigorw` 编译打包与 `hdc` 真机调试流程。

## 命令速查表

| 命令 | 典型用法 | 核心动作 |
| :--- | :--- | :--- |
| **`ohos-cap doctor`** | `npx ohos-cap doctor` | 检查 Node、pnpm、DevEco SDK、`ohpm`、`hvigorw`、`hdc` 与已连接鸿蒙设备 |
| **`ohos-cap add`** | `npx ohos-cap add` | 初始化通用一多 Stage Model `ohos/` 原生工程 |
| **`ohos-cap copy`** | `npx ohos-cap copy` | 将 `webDir` 构建产物复制至 `ohos/entry/src/main/resources/rawfile/public/` 并生成 `capacitor.config.json` |
| **`ohos-cap update`** | `npx ohos-cap update` | 执行 4 层插件自动链接：别名映射、生成 `GeneratedPluginRegistry.ets`、合并 `module.json5` 权限、执行 `ohpm install` |
| **`ohos-cap sync`** | `npx ohos-cap sync` | 依次执行 `copy` + `update`（最常用） |
| **`ohos-cap build`** | `npx ohos-cap build [--release]` | 调用真实 `hvigorw assembleHap` 构建可安装 `.hap` 包 |
| **`ohos-cap run`** | `npx ohos-cap run [--target <id>]` | 执行 `sync` + `build` + `hdc install` + `hdc shell aa start` 真机/模拟器一键运行 |
| **`ohos-cap live-reload`** | `npx ohos-cap live-reload --url http://127.0.0.1:5173` | 自动建立 `hdc rport` 反向代理并将 WebView 指向本地热更新开发服务器 |
| **`ohos-cap create-plugin`** | `npx ohos-cap create-plugin my-plugin` | 脚手架生成一个标准纯 ArkTS 插件包（含 TS 定义 + OHOS HAR + 测试模板） |

## 常用配置项（`capacitor.config.ts`）

```ts
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.example.ohosapp',
  appName: 'MyOhosApp',
  webDir: 'dist',
  server: {
    // 生产环境默认使用安全上下文 https://localhost
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 1500,
    },
    PrivacyScreen: {
      enable: true,
    },
  },
};

export default config;
```

## 常见工作流

### 日常开发调试

```bash
# 终端 1：启动前端 Vite 开发服务器
pnpm run dev

# 终端 2：启动鸿蒙热重载
npx ohos-cap live-reload --url http://127.0.0.1:5173
```

### 发布 Release 构建

```bash
pnpm run build
npx ohos-cap sync
npx ohos-cap build --release
```

### 自动化 CI / 发行校验

在 `ohos-capacitor` Monorepo 根目录，你可以直接运行仓库自带的全量健康与发版检查：

```bash
pnpm run check          # TypeScript 编译 + 34 项单元与 E2E 迁移测试
pnpm run release:check  # 校验全部 30 个 npm 包 + 27 个 OHPM HAR + npm pack dry-run
```
