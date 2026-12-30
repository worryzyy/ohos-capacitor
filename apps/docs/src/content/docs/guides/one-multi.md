---
title: 一多适配与 2in1 电脑
description: 使用 ohos-capacitor 单一通用 Stage Model 工程实现华为“一次开发、多端部署”（手机、折叠屏、平板、2in1 PC），解决沉浸式安全区白边、响应式断点与桌面多窗控制。
---

鸿蒙生态的核心设计哲学是 **“一次开发、多端部署（一多）”**。`ohos-capacitor` 从工程模板到运行时插件，原生对齐华为官方 `harmonyos-one-multi` 规范，让你用同一套前端代码与同一个 `ohos/` 工程同时交付 **手机、折叠屏、平板与 2in1 电脑** 应用。

## 1. 单一通用工程设备声明

通过 `ohos-cap add` 创建的 `ohos/entry/src/main/module.json5` 默认声明全形态 `deviceTypes`：

```json
{
  "module": {
    "name": "entry",
    "type": "entry",
    "deviceTypes": ["phone", "tablet", "2in1"]
  }
}
```

无需拆分多个鸿蒙工程，单次 `ohos-cap build` 即可输出适配全端形态的 `.hap`。

## 2. 单源安全区（彻底告别上下白边）

在全屏沉浸式窗口（`setWindowLayoutFullScreen(true)`）下，原生 `CapacitorWebView` 会监听鸿蒙 `window.on('avoidAreaChange')`，并把状态栏（`TYPE_SYSTEM`）与底部导航条（`TYPE_NAVIGATION_INDICATOR`）的真实 `vp` 高度实时同步给前端：

```css
/* 在你的全局样式中直接消费单源安全区变量 */
.app-header {
  padding-top: var(--native-safe-top, 0px);
}

.app-tab-bar {
  padding-bottom: var(--native-safe-bottom, 0px);
}
```

同时，运行时会在 `<html>` 上自动维护：
- `data-ohos-breakpoint="xs | sm | md | lg | xl"`（严格对齐华为官方 `320 / 600 / 840 / 1440 vp` 宽度断点）
- `data-ohos-device="phone | tablet | 2in1"`

## 3. 响应式多端断点对照表

| 断点 | 窗口宽度（vp） | 典型鸿蒙设备形态 | 推荐布局策略 |
| :--- | :--- | :--- | :--- |
| **`sm`** | `< 600 vp` | 手机直板 / 折叠屏外屏 | 单栏 + 底部原生感 Tab 栏 |
| **`md`** | `600 – 840 vp` | 折叠屏展开态 / 竖屏平板 | 侧边可折叠导航 + 双栏列表详情 |
| **`lg`** | `840 – 1440 vp` | 横屏平板 / 2in1 标准窗口 | 常驻左侧导航栏 + 多卡片网格 |
| **`xl`** | `>= 1440 vp` | 2in1 宽屏全屏 / 外接显示器 | 三栏工作台 + 桌面级快捷键 |

## 4. 独享 2in1 电脑桌面窗口能力（`OhosWindow`）

在 2in1 鸿蒙电脑上，Web 应用不应只是一个“被拉大的手机网页”。通过内置的 `@ohos-capacitor/ohos-window` 插件，你可以直接控制桌面级窗口行为：

```ts
import { OhosWindow } from '@ohos-capacitor/ohos-window';

// 1. 获取当前窗口状态、断点、安全区与设备形态
const metrics = await OhosWindow.getWindowMetrics();
console.log(metrics.deviceType, metrics.breakpoint, metrics.widthVp, metrics.heightVp);

// 2. 控制 2in1 桌面窗口标题栏（沉浸式自定义标题栏）
await OhosWindow.setWindowDecorVisible({ visible: false });

// 3. 窗口最大化 / 还原 / 最小化 / 置顶
await OhosWindow.maximize();
await OhosWindow.setWindowTopMost({ topMost: true });

// 4. 调整窗口尺寸与最小尺寸限制
await OhosWindow.resize({ width: 1280, height: 800 });
await OhosWindow.setWindowLimits({ minWidth: 960, minHeight: 640 });

// 5. 监听窗口尺寸变化与折叠屏展开/合盖
const handle = await OhosWindow.addListener('windowMetricsChange', (state) => {
  console.log('最新断点：', state.breakpoint, state.widthVp);
});
```

你也可以在 **[交互式组件实验室 — 2in1 电脑窗口标签页](/playground/)** 中直接体验 `OhosWindow` 的实时窗口控制效果。
