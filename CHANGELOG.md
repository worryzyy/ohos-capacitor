# Changelog

All notable changes to `ohos-capacitor` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2027-01-02

Initial public beta release of `ohos-capacitor` — a 100% pure ArkTS Capacitor 8 runtime, CLI build engine, and 31-plugin ecosystem for OpenHarmony and HarmonyOS (Phone, Foldable, Tablet & 2in1 PC).

### Added

- **Pure ArkTS Capacitor 8 Runtime (`@ohos-capacitor/runtime`)**:
  - `LocalSchemeHandler` custom ArkWeb scheme serving (`rawfile` + sandbox files + HTTP Byte-Range streaming without buffering entire large files in memory).
  - `CapacitorBridge` over `WebMessagePort` with `@kit.CryptoArchitectureKit` 128-bit nonce handshake and full upstream `@capacitor/core` (`CapacitorCustomPlatform`) compatibility.
  - 5 built-in core plugins: `CapacitorHttp` (including `fetch`/`XHR` patch with binary `Uint8Array` support and `@kit.RemoteCommunicationKit` support for `disableRedirects` & custom HTTP methods), `CapacitorCookies`, `SystemBars`, `WebView`, and `Console`.
  - Universal One-Multi container (`phone`, `tablet`, `2in1`), safe-area CSS variable injection, `CapacitorPreloadPool`, and ArkWeb `NativeEmbed` same-layer rendering registry.
- **26 Pure ArkTS Official & Extended HAR Plugins (`@ohos-capacitor/*`)**:
  - `action-sheet`, `app`, `app-launcher`, `barcode-scanner`, `browser`, `camera`, `clipboard`, `device`, `dialog`, `file-transfer`, `filesystem`, `geolocation`, `haptics`, `keyboard`, `live-update`, `local-notifications`, `network`, `ohos-window`, `preferences`, `privacy-screen`, `push-notifications`, `screen-orientation`, `share`, `splash-screen`, `status-bar`, `toast`.
  - Drop-in autolinking alias map for upstream `@capacitor/*` packages.
- **Full CLI Engine & Studio Workbench (`@ohos-capacitor/cli`, `@ohos-capacitor/templates`, `@ohos-capacitor/types`)**:
  - `ohos-cap doctor`, `add`, `sync`, `copy`, `update`, `build`, `run`, `open`, `live-reload`, `migrate`, `plugin-create`, `sign`, and `studio`.
  - Automated incremental staging of `node_modules`-sourced HARs into gitignored `ohos/capacitor_modules/` for reliable cross-platform `hvigorw` / `ets-loader` compilation (Windows, macOS, Linux; npm, pnpm, yarn).
  - Automated signing via Huawei AppGallery Connect (AGC) Connect API (`--agc`), OpenHarmony SDK debug auto-signing (`--auto --type OpenHarmony`), local ECC keystore/CSR generation (`--gen-key`), and headless `.hap` signing.
  - Strict cross-module One-Multi `deviceTypes` verification and automatic permission merge/pruning on plugin install/uninstall.
- **Verification & CI**:
  - Mandatory Linux `hvigorw` ArkTS compilation gate in GitHub Actions CI.
  - Release readiness checks (`release:check`, `release:pack`, `ohpm:pack`) auditing all 30 npm packages and 27 OHPM HARs for metadata completeness and zero artifact/workspace leaks.
  - Reference apps (`apps/ionic-react`, `apps/ionic-vue`) and Starlight documentation site (`apps/docs`).

### Known Platform Boundaries

- **Clipboard read (`ohos.permission.READ_PASTEBOARD`)**: Restricted (`system_basic` / ACL) on HarmonyOS API 12+. Not auto-declared by default so standard debug installs succeed across phones and tablets; apps requiring clipboard read must request ACL approval in AGC and declare the permission explicitly.
- **Push Notifications & Scheduled Local Notifications**: Push token/message delivery requires Huawei Push Kit enablement in AGC; scheduled background reminders require `ohos.permission.PUBLISH_AGENT_REMINDER` approval on HarmonyOS.
- **Commercial HarmonyOS NEXT Devices**: Enforce Huawei AGC CA trust chains. Use `ohos-cap sign --agc` or DevEco Studio automatic signing for commercial HarmonyOS devices; `ohos-cap sign --auto --type OpenHarmony` targets OpenHarmony devices and emulators.
- **HTTP `disableRedirects` & Custom Methods (API < 23)**: Powered by `@kit.RemoteCommunicationKit` (`rcp`), guarded by `canIUse('SystemCapability.Collaboration.RemoteCommunication')`.
- **`Browser.close()`**: Opening external URLs delegates to the system browser Ability (`openLink`), which cannot be programmatically dismissed by third-party apps; calling `Browser.close()` reports an explicit unsupported error instead of emitting a false `browserFinished` event.
