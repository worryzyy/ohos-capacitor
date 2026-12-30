# ohos-capacitor

> **Pure ArkTS Capacitor 8 runtime, complete `hvigor`/`ohpm`/`hdc` build engine, and official plugin ecosystem for OpenHarmony (Phone, Foldable, Tablet & 2in1 PC).**

[简体中文](./README.zh-CN.md) | [Architecture Spec](./docs/ARCHITECTURE.md) | [Contributing](./CONTRIBUTING.md)

## Why `ohos-capacitor`?

Legacy hybrid OpenHarmony ports carry heavy Cordova/C++ baggage (custom local TCP/HTTP servers, bundled OpenSSL 3.5, forked legacy CLIs, and dozens of fragmented repositories).

`ohos-capacitor` is built from the ground up to match—and extend—the modern **Capacitor 8** architecture natively on **OpenHarmony / HarmonyOS**:

| Capability | Legacy Cordova-derived Ports | `ohos-capacitor` |
| --- | --- | --- |
| **Native Runtime** | C/C++ + custom Socket/HTTP + OpenSSL 3.5 | **100% Pure ArkTS HAR**, zero C++/OpenSSL dependency |
| **Asset Serving & CORS** | Local TCP server | Native ArkWeb `WebSchemeHandler` + `customizeSchemes` (zero-copy `rawfile` + Range streaming) |
| **Bridge Security** | String eval / Cordova bridge | **Capacitor 8 security model**: main-frame origin check + `WebMessagePort` + `cryptoFramework` handshake nonce |
| **Build & Sync Engine** | Forked legacy `@ionic/cli` | Standards-compliant `capacitor.config.ts` + full **`hvigorw`/`ohpm`/`hdc`** build/sync/autolink/run engine |
| **Multi-Device (One-Multi)** | Phone-centric | **Single Universal Stage Model project** supporting `phone`, `tablet`, and `2in1` PC, with automatic `deviceTypes` & `build-profile.json5` HAR sync |
| **Plugin Ecosystem** | Fragmented repos, mixed languages | Unified Monorepo + **4-layer autolinking** (drop-in `@capacitor/*` aliases, npm manifests, local ArkTS plugins) |

## Included Pure ArkTS Plugins

- **5 Built-in Capacitor 8 Core Plugins** (`@ohos-capacitor/runtime`): `CapacitorHttp`, `CapacitorCookies`, `SystemBars`, `WebView`, `Console`
- **14 Tier 1 + Tier 2 Drop-in Official Plugins** (auto-aliased from `@capacitor/*`):
  - **Tier 1 Core**: `@ohos-capacitor/app`, `@ohos-capacitor/device`, `@ohos-capacitor/preferences`, `@ohos-capacitor/filesystem`, `@ohos-capacitor/network`, `@ohos-capacitor/keyboard`, `@ohos-capacitor/status-bar`, `@ohos-capacitor/splash-screen`
  - **Tier 2 Hardware & System**: `@ohos-capacitor/clipboard`, `@ohos-capacitor/haptics`, `@ohos-capacitor/browser`, `@ohos-capacitor/share`, `@ohos-capacitor/geolocation`, `@ohos-capacitor/camera` (HarmonyOS zero-permission privacy-first system camera & photo pickers)
- **HarmonyOS 2in1 PC & Multi-Window Superpower**:
  - `@ohos-capacitor/ohos-window` (`getWindowInfo`, `setTitle`, `setDecorVisible`, `maximize`, `minimize`, `recover`, `resize`, `setFullScreen`, `windowStateChange`)

## CLI Commands (`ohos-cap` / `cap-ohos`)

```bash
ohos-cap doctor                         # Auto-detect DevEco Studio, OHOS SDK, hvigorw, ohpm, hdc
ohos-cap add [--force]                  # Scaffold Universal One-Multi Stage Model ohos/ project
ohos-cap copy                           # Copy webDir + sanitized capacitor.config.json into rawfile
ohos-cap update [--no-ohpm]             # 4-layer plugin autolinking, registry codegen, module.json5 & ohpm
ohos-cap sync [--no-ohpm]               # Run copy + update + ohpm install --all (with root runtime overrides)
ohos-cap build [--mode debug|release] [--app]  # Invoke real hvigorw assembleHap / assembleApp
ohos-cap run [--target <id>] [--live-reload <url>] [--logs]  # Install & launch via hdc + rport + hilog
ohos-cap open                           # Open ohos/ in DevEco Studio
ohos-cap plugin:create <pkg-name>       # Generate a Pure ArkTS + TypeScript Capacitor 8 plugin scaffold
```

## Monorepo Layout

```text
ohos-capacitor/
├── packages/
│   ├── core-types/      # @ohos-capacitor/types — shared config, bridge wire protocol & plugin manifest schemas
│   ├── ohos-runtime/    # @ohos-capacitor/runtime — pure ArkTS HAR (WebSchemeHandler, Bridge, Plugins, One-Multi)
│   ├── cli/             # @ohos-capacitor/cli (`ohos-cap` / `cap-ohos`) — add/copy/update/sync/build/run/doctor
│   └── templates/       # @ohos-capacitor/templates — Universal OpenHarmony Stage Model templates
├── plugins/             # 15 Pure ArkTS official Capacitor 8 & HarmonyOS 2in1 PC plugins
├── apps/
│   ├── ionic-vue/       # Ionic 8 + Vue 3 native-feel showcase app (all 15 plugins, real API 26 HAP verified)
│   ├── ionic-react/     # Ionic 8 + React 18 native-feel showcase app (all 15 plugins, real API 26 HAP verified)
│   └── kitchen-sink/    # Zero-dependency smoke verification app
├── docs/                # Architecture & engineering specifications
└── scripts/             # Repository maintenance utilities
```

## Quick Start & Real HAP Build

```bash
pnpm install
pnpm run check
pnpm run doctor

# Build Kitchen Sink web bundle & compile a real OpenHarmony .hap via DevEco hvigorw
pnpm --filter @ohos-capacitor/kitchen-sink build
node packages/cli/dist/bin.js add --cwd apps/kitchen-sink --force
node packages/cli/dist/bin.js build --cwd apps/kitchen-sink --mode debug
```

## License

[MIT](./LICENSE)
