# @ohos-capacitor/haptics

Pure ArkTS OpenHarmony Capacitor 8 Haptics & Vibration plugin (replaces @capacitor/haptics).

## Overview

- **Drop-in replacement for**: `@capacitor/haptics`
- **Required OpenHarmony permissions**: `ohos.permission.VIBRATE`
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/haptics
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/haptics
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { HapticsPlugin } from '@ohos-capacitor/haptics';

export function createPlugins(): CapacitorPlugin[] {
  return [new HapticsPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { Haptics } from '@ohos-capacitor/haptics';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
