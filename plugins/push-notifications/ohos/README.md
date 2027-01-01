# @ohos-capacitor/push-notifications

Pure ArkTS OpenHarmony Capacitor 8 PushNotifications plugin (Huawei Push Kit).

## Overview

- **Drop-in replacement for**: `@capacitor/push-notifications`
- **Required OpenHarmony permissions**: `ohos.permission.INTERNET`
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/push-notifications
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/push-notifications
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { PushNotificationsPlugin } from '@ohos-capacitor/push-notifications';

export function createPlugins(): CapacitorPlugin[] {
  return [new PushNotificationsPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { PushNotifications } from '@ohos-capacitor/push-notifications';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
