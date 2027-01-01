# @ohos-capacitor/runtime

Pure ArkTS Capacitor 8 core runtime HAR for OpenHarmony & HarmonyOS (Phone, Foldable, Tablet & 2in1 PC).

## Features

- **100% Pure ArkTS** — built directly on official HarmonyOS ArkTS Kits and Stage Model APIs.
- **ArkWeb `WebSchemeHandler`** — zero-copy `rawfile` and sandbox asset serving with HTTP Byte-Range streaming.
- **Capacitor 8 Security Bridge** — `WebMessagePort` + `@kit.CryptoArchitectureKit` 128-bit nonce handshake and strict main-frame origin verification.
- **5 Built-in Core Plugins** — `CapacitorHttp`, `CapacitorCookies`, `SystemBars`, `WebView`, and `Console`.
- **One-Multi & NativeEmbed** — universal `phone` / `tablet` / `2in1` safe-area CSS variables, `CapacitorPreloadPool`, and ArkWeb `NativeEmbed` same-layer rendering.

## Installation

```bash
ohpm install @ohos-capacitor/runtime
```

## Quick Usage (ArkTS)

```ts
import { CapacitorHost, CapacitorWebView } from '@ohos-capacitor/runtime';

@Entry
@Component
struct Index {
  private host?: CapacitorHost;

  build() {
    Column() {
      if (this.host) {
        CapacitorWebView({ host: this.host })
          .width('100%')
          .height('100%')
      }
    }
    .width('100%')
    .height('100%')
  }
}
```

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor.git

## License

MIT
