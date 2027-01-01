# @ohos-capacitor/network

Pure ArkTS OpenHarmony Capacitor 8 Network status plugin (replaces @capacitor/network).

## Overview

- **Drop-in replacement for**: `@capacitor/network`
- **Required OpenHarmony permissions**: `ohos.permission.GET_NETWORK_INFO`
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/network
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/network
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { NetworkPlugin } from '@ohos-capacitor/network';

export function createPlugins(): CapacitorPlugin[] {
  return [new NetworkPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { Network } from '@ohos-capacitor/network';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
