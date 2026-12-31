# @ohos-capacitor/ohos-window

Pure ArkTS HarmonyOS 2in1 PC & Multi-Window control plugin for ohos-capacitor.

## Overview

- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/ohos-window
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/ohos-window
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { OhosWindowPlugin } from '@ohos-capacitor/ohos-window';

export function createPlugins(): CapacitorPlugin[] {
  return [new OhosWindowPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { OhosWindow } from '@ohos-capacitor/ohos-window';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
