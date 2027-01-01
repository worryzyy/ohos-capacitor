# @ohos-capacitor/local-notifications

Pure ArkTS OpenHarmony Capacitor 8 LocalNotifications plugin (replaces @capacitor/local-notifications).

## Overview

- **Drop-in replacement for**: `@capacitor/local-notifications`
- **Required OpenHarmony permissions**: `ohos.permission.PUBLISH_AGENT_REMINDER` (automatically merged by `ohos-cap sync` for scheduled/repeating reminders; on commercial HarmonyOS devices, apply for the **Agent-Powered Reminder / 代理提醒** capability in Huawei AppGallery Connect before signing/release)
- **Repeating intervals**: OS-backed native repeating supports `day`, `week`, `month`, `year` (and `two-weeks` on API 26+). Sub-day repeating (`second`, `minute`, `hour`) is explicitly rejected (`OS-PLUG-LNOT-0007`) because HarmonyOS `reminderAgentManager` enforces a minimum 24-hour repeat interval.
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
