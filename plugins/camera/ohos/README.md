# @ohos-capacitor/camera

Pure ArkTS OpenHarmony Capacitor 8 Camera & Photo Picker plugin (replaces @capacitor/camera).

## Overview

- **Drop-in replacement for**: `@capacitor/camera`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/camera
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/camera
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { CameraPlugin } from '@ohos-capacitor/camera';

export function createPlugins(): CapacitorPlugin[] {
  return [new CameraPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { Camera } from '@ohos-capacitor/camera';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
