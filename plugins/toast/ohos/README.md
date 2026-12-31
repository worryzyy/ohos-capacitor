# @ohos-capacitor/toast

Pure ArkTS OpenHarmony Capacitor 8 Toast plugin (replaces @capacitor/toast).

## Overview

- **Drop-in replacement for**: `@capacitor/toast`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/toast
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/toast
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { ToastPlugin } from '@ohos-capacitor/toast';

export function createPlugins(): CapacitorPlugin[] {
  return [new ToastPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { Toast } from '@ohos-capacitor/toast';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
