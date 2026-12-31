# @ohos-capacitor/preferences

Pure ArkTS OpenHarmony Capacitor 8 Preferences key-value store plugin (replaces @capacitor/preferences).

## Overview

- **Drop-in replacement for**: `@capacitor/preferences`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/preferences
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/preferences
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { PreferencesPlugin } from '@ohos-capacitor/preferences';

export function createPlugins(): CapacitorPlugin[] {
  return [new PreferencesPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { Preferences } from '@ohos-capacitor/preferences';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
