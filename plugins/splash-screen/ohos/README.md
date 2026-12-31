# @ohos-capacitor/splash-screen

Pure ArkTS OpenHarmony Capacitor 8 SplashScreen plugin (replaces @capacitor/splash-screen).

## Overview

- **Drop-in replacement for**: `@capacitor/splash-screen`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/splash-screen
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/splash-screen
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { SplashScreenPlugin } from '@ohos-capacitor/splash-screen';

export function createPlugins(): CapacitorPlugin[] {
  return [new SplashScreenPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { SplashScreen } from '@ohos-capacitor/splash-screen';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
