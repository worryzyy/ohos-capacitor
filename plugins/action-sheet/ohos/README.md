# @ohos-capacitor/action-sheet

Pure ArkTS OpenHarmony Capacitor 8 ActionSheet plugin (replaces @capacitor/action-sheet).

## Overview

- **Drop-in replacement for**: `@capacitor/action-sheet`
- **Required OpenHarmony permissions**: None (zero extra permissions)
- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: `@ohos-capacitor/runtime`

## Installation

### OHPM (Native HarmonyOS HAR)

```bash
ohpm install @ohos-capacitor/action-sheet
```

### npm (TypeScript / Web Bridge)

```bash
npm install @ohos-capacitor/action-sheet
```

> When using `@ohos-capacitor/cli`, running `npx ohos-cap sync` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

```ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { ActionSheetPlugin } from '@ohos-capacitor/action-sheet';

export function createPlugins(): CapacitorPlugin[] {
  return [new ActionSheetPlugin()];
}
```

## Web Usage (TypeScript)

```ts
import { ActionSheet } from '@ohos-capacitor/action-sheet';
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
