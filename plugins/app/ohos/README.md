# @ohos-capacitor/app

Pure ArkTS OpenHarmony Capacitor 8 App lifecycle & deep-link plugin (replaces @capacitor/app).

## Overview

- **Drop-in replacement for**: `@capacitor/app`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/app
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/app
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { AppPlugin } from '@ohos-capacitor/app';

export function createPlugins(): CapacitorPlugin[] {
  return [new AppPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { App } from '@ohos-capacitor/app';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
