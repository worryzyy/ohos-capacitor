# @ohos-capacitor/local-notifications

Pure ArkTS OpenHarmony Capacitor 8 LocalNotifications plugin (replaces @capacitor/local-notifications).

## Overview

- **Drop-in replacement for**: `@capacitor/local-notifications`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/local-notifications
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/local-notifications
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { LocalNotificationsPlugin } from '@ohos-capacitor/local-notifications';

export function createPlugins(): CapacitorPlugin[] {
  return [new LocalNotificationsPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { LocalNotifications } from '@ohos-capacitor/local-notifications';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
