# @ohos-capacitor/keyboard

Pure ArkTS OpenHarmony Capacitor 8 IME Keyboard plugin (replaces @capacitor/keyboard).

## Overview

- **Drop-in replacement for**: `@capacitor/keyboard`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/keyboard
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/keyboard
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { KeyboardPlugin } from '@ohos-capacitor/keyboard';

export function createPlugins(): CapacitorPlugin[] {
  return [new KeyboardPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { Keyboard } from '@ohos-capacitor/keyboard';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
