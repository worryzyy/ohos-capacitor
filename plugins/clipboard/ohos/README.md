# @ohos-capacitor/clipboard

Pure ArkTS OpenHarmony Capacitor 8 Clipboard plugin (replaces @capacitor/clipboard).

## Overview

- **Drop-in replacement for**: `@capacitor/clipboard`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/clipboard
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/clipboard
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { ClipboardPlugin } from '@ohos-capacitor/clipboard';

export function createPlugins(): CapacitorPlugin[] {
  return [new ClipboardPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { Clipboard } from '@ohos-capacitor/clipboard';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
