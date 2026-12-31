# @ohos-capacitor/barcode-scanner

Pure ArkTS OpenHarmony Capacitor 8 BarcodeScanner plugin (zero-permission HarmonyOS Scan Kit).

## Overview

- **Drop-in replacement for**: `@capacitor/barcode-scanner`, `@capacitor-mlkit/barcode-scanning`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/barcode-scanner
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/barcode-scanner
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { BarcodeScannerPlugin } from '@ohos-capacitor/barcode-scanner';

export function createPlugins(): CapacitorPlugin[] {
  return [new BarcodeScannerPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { BarcodeScanner } from '@ohos-capacitor/barcode-scanner';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
