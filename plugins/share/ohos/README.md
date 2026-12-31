# @ohos-capacitor/share

Pure ArkTS OpenHarmony Capacitor 8 System Share plugin (replaces @capacitor/share).

## Overview

- **Drop-in replacement for**: `@capacitor/share`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/share
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/share
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { SharePlugin } from '@ohos-capacitor/share';

export function createPlugins(): CapacitorPlugin[] {
  return [new SharePlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { Share } from '@ohos-capacitor/share';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
