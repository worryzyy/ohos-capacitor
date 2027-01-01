# @ohos-capacitor/file-transfer

Pure ArkTS OpenHarmony Capacitor 8 FileTransfer plugin (downloadFile & uploadFile with progress).

## Overview

- **Drop-in replacement for**: `@capacitor/file-transfer`
- **Required OpenHarmony permissions**: `ohos.permission.INTERNET`
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/file-transfer
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/file-transfer
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { FileTransferPlugin } from '@ohos-capacitor/file-transfer';

export function createPlugins(): CapacitorPlugin[] {
  return [new FileTransferPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { FileTransfer } from '@ohos-capacitor/file-transfer';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
