# @ohos-capacitor/screen-orientation

Pure ArkTS OpenHarmony Capacitor 8 ScreenOrientation plugin (replaces @capacitor/screen-orientation).

## Overview

- **Drop-in replacement for**: `@capacitor/screen-orientation`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/screen-orientation
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/screen-orientation
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { ScreenOrientationPlugin } from '@ohos-capacitor/screen-orientation';

export function createPlugins(): CapacitorPlugin[] {
  return [new ScreenOrientationPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { ScreenOrientation } from '@ohos-capacitor/screen-orientation';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
