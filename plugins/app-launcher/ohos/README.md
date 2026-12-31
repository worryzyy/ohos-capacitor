# @ohos-capacitor/app-launcher

Pure ArkTS OpenHarmony Capacitor 8 AppLauncher plugin (replaces @capacitor/app-launcher).

## Overview

- **Drop-in replacement for**: `@capacitor/app-launcher`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/app-launcher
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/app-launcher
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { AppLauncherPlugin } from '@ohos-capacitor/app-launcher';

export function createPlugins(): CapacitorPlugin[] {
  return [new AppLauncherPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { AppLauncher } from '@ohos-capacitor/app-launcher';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
