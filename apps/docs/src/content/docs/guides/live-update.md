---
title: 纯 ArkTS OTA 热更新
description: 深入了解 @ohos-capacitor/live-update 企业级 OTA 热更新插件：流式 .zip 下载、SHA-256 完整性校验、差分文件复用、静默切换与 notifyAppReady() 崩溃自动回滚。
---

对于需要高频迭代业务页面的混合应用，每次小改都重新走应用市场上架审核成本极高。`@ohos-capacitor/live-update` 提供了一套 **100% 纯 ArkTS 实现的企业级 OTA 热更新引擎**，不依赖任何第三方云厂商绑定，支持完全私有化部署。

## 核心架构与安全特性

1. **流式下载（零 OOM）**：使用 `@kit.NetworkKit` `http.requestInStream` 分块写入沙箱暂存文件，支持数十 MB 级大资源包下载，不爆内存，并实时上报 `downloadProgress` 百分比。
2. **原生高速解压**：直接调用 `@kit.BasicServicesKit` `zlib.decompressFile` 解压 `.zip` Bundle，零第三方 JS 解压开销。
3. **SHA-256 校验与差分文件复用**：基于 `@kit.CryptoArchitectureKit` 计算下载包与单文件 SHA-256 摘要，对比本地旧版本清单，未变更的静态资源直接硬链/复用，大幅节省流量与磁盘 IO。
4. **原子暂存清理**：下载中断、哈希不匹配、解压失败或包含 `../` 越权路径时，自动清除 staging 暂存目录，绝不污染当前运行版本。
5. **`notifyAppReady()` 崩溃自动回滚守卫**：切换到新 Bundle 后，若前端 JS 异常导致白屏且未在启动窗口内调用 `notifyAppReady()`，下次启动时运行时自动回滚至上一稳定版本（或内置 `rawfile` 包）。

## 完整接入代码示例

### 1. 应用启动首行确认就绪（防砖核心）

在你的 `main.tsx` / `main.ts` 成功挂载根组件后，务必调用 `notifyAppReady()`：

```ts
import { LiveUpdate } from '@ohos-capacitor/live-update';

// 告诉鸿蒙原生运行时：当前 OTA Bundle 已健康渲染，取消崩溃回滚标记
await LiveUpdate.notifyAppReady();
```

### 2. 检查、流式下载并切换新版本

```ts
import { LiveUpdate } from '@ohos-capacitor/live-update';

// 监听流式下载进度
const progressListener = await LiveUpdate.addListener('downloadProgress', (ev) => {
  console.log(`OTA 下载进度：${ev.percent}% (${ev.receivedBytes}/${ev.totalBytes})`);
});

// 下载并校验 SHA-256，支持与本地旧 Bundle 差分复用
await LiveUpdate.downloadBundle({
  bundleId: '2.4.0',
  url: 'https://cdn.example.com/ohos-bundles/app-2.4.0.zip',
  checksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
});

// 设为下次冷启动生效（静默更新）
await LiveUpdate.setNextBundle({ bundleId: '2.4.0' });

// 或立即热重载生效
await LiveUpdate.setBundle({ bundleId: '2.4.0' });
await LiveUpdate.reload();

await progressListener.remove();
```

### 3. 查询版本与手动回滚

```ts
// 查看当前激活的 Bundle 与全部已下载 Bundle
const current = await LiveUpdate.getCurrentBundle();
const all = await LiveUpdate.getBundles();

// 主动重置回内置 rawfile 出厂版本
await LiveUpdate.reset();
await LiveUpdate.reload();
```

## 状态流转机

```text
[内置 rawfile]
      │ downloadBundle() -> 流式写盘 -> SHA-256 校验 -> zlib 解压 -> 差分复用
      ▼
[Staging 暂存校验] ──(校验/解压异常)──▶ 立即删除 Staging，保持当前健康版本
      │ 校验通过
      ▼
[Pending 待确认新版本] ── reload() / 冷启动 ──▶ 加载新 Bundle
      │
      ├─ 前端正常调用 notifyAppReady() ──▶ [Confirmed 稳定版本]
      └─ 崩溃/白屏未调用 notifyAppReady() ──▶ 下次启动自动回滚至上一稳定版本
```

前往 **[LiveUpdate 完整 API 文档](/apis/live-update/)** 或在 **[交互式实验室 — LiveUpdate OTA](/playground/)** 模拟完整热更新与崩溃回滚流程。
