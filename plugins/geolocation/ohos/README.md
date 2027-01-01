# @ohos-capacitor/geolocation

Pure ArkTS OpenHarmony Capacitor 8 Geolocation plugin (replaces @capacitor/geolocation).

## Overview

- **Drop-in replacement for**: `@capacitor/geolocation`
- **Required OpenHarmony permissions**: `ohos.permission.APPROXIMATELY_LOCATION`, `ohos.permission.LOCATION`
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/geolocation
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/geolocation
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { GeolocationPlugin } from '@ohos-capacitor/geolocation';

export function createPlugins(): CapacitorPlugin[] {
  return [new GeolocationPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { Geolocation } from '@ohos-capacitor/geolocation';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
