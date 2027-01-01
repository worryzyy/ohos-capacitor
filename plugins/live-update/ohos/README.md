# @ohos-capacitor/live-update

Pure ArkTS OpenHarmony Capacitor 8 Enterprise OTA LiveUpdate plugin with SHA-256 verification and automatic rollback.

## Overview

- **Upstream API note**: Implements core OTA bundle management (`download`, `set`, `reload`, `reset`, `notifyAppReady`, `current`, `list`, `delete`, `getLatest`, `sync`) with SHA-256 and asymmetric public-key anti-downgrade verification. Not auto-aliased as a full drop-in for `@capgo/capacitor-updater`.
- **Required OpenHarmony permissions**: `ohos.permission.INTERNET`
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/live-update
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/live-update
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { LiveUpdatePlugin } from '@ohos-capacitor/live-update';

export function createPlugins(): CapacitorPlugin[] {
  return [new LiveUpdatePlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { LiveUpdate } from '@ohos-capacitor/live-update';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
