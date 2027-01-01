# @ohos-capacitor/privacy-screen

Pure ArkTS OpenHarmony Capacitor 8 PrivacyScreen plugin (anti-screenshot & screen-recording).

## Overview

- **Drop-in replacement for**: `@capacitor/privacy-screen`, `@capacitor-community/privacy-screen`
- **Required OpenHarmony permissions**: `ohos.permission.PRIVACY_WINDOW`
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/privacy-screen
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/privacy-screen
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { PrivacyScreenPlugin } from '@ohos-capacitor/privacy-screen';

export function createPlugins(): CapacitorPlugin[] {
  return [new PrivacyScreenPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { PrivacyScreen } from '@ohos-capacitor/privacy-screen';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
