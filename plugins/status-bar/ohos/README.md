# @ohos-capacitor/status-bar

Pure ArkTS OpenHarmony Capacitor 8 StatusBar plugin (replaces @capacitor/status-bar).

## Overview

- **Drop-in replacement for**: `@capacitor/status-bar`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/status-bar
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/status-bar
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { StatusBarPlugin } from '@ohos-capacitor/status-bar';

export function createPlugins(): CapacitorPlugin[] {
  return [new StatusBarPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { StatusBar } from '@ohos-capacitor/status-bar';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
