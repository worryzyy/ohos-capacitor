# ohos-capacitor

> **100% Pure ArkTS Capacitor 8 runtime, full `hvigor`/`ohpm`/`hdc` build & autolinking engine, and 31-plugin ecosystem (5 built-in + 26 official pure ArkTS plugins) for OpenHarmony & HarmonyOS (Phone, Foldable, Tablet & 2in1 PC).**

[简体中文](./README.zh-CN.md) | [60-Second Migration Guide](./docs/MIGRATION.md) | [API & Plugin Compatibility Matrix](./docs/COMPATIBILITY.md) | [Architecture Spec](./docs/ARCHITECTURE.md)

## Why `ohos-capacitor`?

Legacy OpenHarmony hybrid ports (`cordova-openharmony` / `CPF-Ionic`) carry heavy C/C++ & Cordova baggage—custom local TCP/HTTP servers, manual external OpenSSL 3.5 compilation (`libcapacitor.so`), auto-confirming invalid SSL certificates by default, manual `oh-package.json5` wiring, and fragmented repositories.

`ohos-capacitor` is engineered from scratch to bring the modern **Capacitor 8** architecture natively to **OpenHarmony / HarmonyOS**:

| Capability | Legacy Cordova-derived Ports (`CPF-Ionic`) | `ohos-capacitor` |
| --- | --- | --- |
| **Native Runtime** | C/C++ + custom Socket/HTTP + external OpenSSL 3.5 | **100% Pure ArkTS HAR**, zero C++ / zero OpenSSL |
| **Asset Serving & CORS** | Custom C++ TCP/HTTP proxy | Native ArkWeb `WebSchemeHandler` + `customizeSchemes` (zero-copy `rawfile` + Range streaming) |
| **Bridge & TLS Security** | Cordova/C++ bridge; defaults to `handleConfirm()` on SSL errors | **Strict Capacitor 8 security**: main-frame origin check + `WebMessagePort` + 128-bit `cryptoFramework` nonce + secure default `handleCancel()` on SSL errors |
| **Production WebView Hooks** | `MainPage.ets` callbacks | `CapacitorWebView` with `onShowFileSelector` (`<input type="file">`), `onPermissionRequest` (WebRTC), native `alert/confirm`, `WebDownloadDelegate`, `onRenderExited` crash auto-recovery, `textZoomRatio`, `onBackPress` history & `App.backButton`, `CapacitorPreloadPool`, `px2vp` Same-Layer Render |
| **Build & Sync Engine** | Forked legacy `@ionic/cli` (`hionic`) + manual `assets` copy | Real **`hvigorw` / `ohpm` / `hdc`** engine (`ohos-cap`): 4-layer autolinking, `@capacitor/*` drop-in aliases, deterministic ArkTS registry codegen, automatic `module.json5` & `build-profile.json5` merge |
| **OTA Hot Update** | C++ CHCP plugin | Pure ArkTS **`@ohos-capacitor/live-update`**: HTTPS manifest, SHA-256 verification via `@kit.CryptoArchitectureKit`, atomic sandbox switching, **automatic boot-failure rollback** |
| **Multi-Device (One-Multi)** | Phone-centric | Universal Stage Model project (`phone`, `tablet`, `2in1`), edge-to-edge `--native-safe-*`, breakpoints, orientation stack, and `@ohos-capacitor/ohos-window` 2in1 PC controls |

## 31 Pure ArkTS Plugins (5 Built-in + 26 Official)

- **5 Built-in Capacitor 8 Core Plugins** (`@ohos-capacitor/runtime`):
  `CapacitorHttp`, `CapacitorCookies`, `SystemBars`, `WebView`, `Console`
- **26 Official Pure ArkTS Plugin HARs** (auto-aliased from upstream `@capacitor/*` / `@capgo/*` / `@capacitor-community/*`):
  - **Core & Lifecycle (8)**: `app`, `device`, `preferences`, `filesystem`, `network`, `keyboard`, `status-bar`, `splash-screen`
  - **Hardware, Camera & Privacy-First System Pickers (8)**: `camera` (zero-permission `cameraPicker`/`PhotoViewPicker`), `barcode-scanner` (zero-permission `@kit.ScanKit`), `geolocation`, `haptics`, `clipboard`, `share`, `browser`, `app-launcher`
  - **Native UI, Notifications & Windowing (7)**: `dialog`, `toast`, `action-sheet`, `screen-orientation`, `privacy-screen` (anti-screenshot/screen-recording), `local-notifications`, `push-notifications` (`@kit.PushKit`)
  - **Enterprise Transfer, OTA & 2in1 PC (3)**: `file-transfer`, `live-update` (SHA-256 verified OTA + auto-rollback), `ohos-window` (HarmonyOS 2in1 PC multi-window control)

See [docs/COMPATIBILITY.md](./docs/COMPATIBILITY.md) for the complete API 12–26 & device-type matrix.

## 60-Second Drop-in Migration (Zero JS Import Rewrites)

Already have an iOS / Android **Capacitor 8** app using `@capacitor/app`, `@capacitor/camera`, `@capacitor/dialog`, `@capgo/capacitor-updater`, etc.?

```bash
# 1. Verify local DevEco Studio, SDK, hvigorw, ohpm & hdc
npx ohos-cap doctor

# 2. Scaffold Universal One-Multi Stage Model ohos/ project
npx ohos-cap add

# 3. Copy web bundle + auto-map @capacitor/* to pure ArkTS HARs + merge permissions
npx ohos-cap sync

# 4. Compile real .hap via hvigorw & launch on HarmonyOS device/emulator
npx ohos-cap build --mode debug
npx ohos-cap run
```

See [docs/MIGRATION.md](./docs/MIGRATION.md) for full migration, Multi-WebView, Preload Pool, and npm/OHPM publishing instructions.

## Monorepo Layout

```text
ohos-capacitor/
├── packages/
│   ├── core-types/      # @ohos-capacitor/types — shared config, bridge wire protocol & manifest schemas
│   ├── ohos-runtime/    # @ohos-capacitor/runtime — 100% Pure ArkTS HAR (SchemeHandler, Bridge, Hooks, Preload, One-Multi)
│   ├── cli/             # @ohos-capacitor/cli (`ohos-cap` / `cap-ohos`) — add/copy/update/sync/build/run/doctor/plugin:create
│   └── templates/       # @ohos-capacitor/templates — Universal OpenHarmony Stage Model templates
├── plugins/             # 26 Pure ArkTS official Capacitor 8 & HarmonyOS plugins
├── apps/
│   ├── ionic-react/     # Ionic 8 + React 18 showcase app (all 26 official plugins, verified on API 26 emulator)
│   ├── ionic-vue/       # Ionic 8 + Vue 3 showcase app (all 26 official plugins, verified on API 26 emulator)
│   └── kitchen-sink/    # Zero-dependency smoke verification app
├── docs/                # Architecture, Compatibility Matrix & Migration guides
├── .github/workflows/   # Automated CI & npm/OHPM release verification pipelines
└── scripts/             # Release readiness check (`release:check`) & dual-remote sync utilities
```

## Development & Verification

```bash
pnpm install
pnpm run check          # Typecheck + build all 34 workspace packages + run runtime/template/CLI/E2E migration tests
pnpm run release:check  # Validate all 30 publishable npm packages, 27 OHPM HARs & npm pack --dry-run
```

## License

[MIT](./LICENSE)
