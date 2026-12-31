# @ohos-capacitor/browser

Pure ArkTS OpenHarmony Capacitor 8 Browser plugin (replaces @capacitor/browser).

## Overview

- **Drop-in replacement for**: `@capacitor/browser`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/browser
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/browser
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { BrowserPlugin } from '@ohos-capacitor/browser';

export function createPlugins(): CapacitorPlugin[] {
  return [new BrowserPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { Browser } from '@ohos-capacitor/browser';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
