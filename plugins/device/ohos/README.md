# @ohos-capacitor/device

Pure ArkTS OpenHarmony Capacitor 8 Device info & battery plugin (replaces @capacitor/device).

## Overview

- **Drop-in replacement for**: `@capacitor/device`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/device
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/device
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { DevicePlugin } from '@ohos-capacitor/device';

export function createPlugins(): CapacitorPlugin[] {
  return [new DevicePlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { Device } from '@ohos-capacitor/device';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
