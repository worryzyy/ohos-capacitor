# Changelog

All notable changes to `ohos-capacitor` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.1] - 2027-01-02

Comprehensive stability, HarmonyOS Kit alignment, security hardening, and external packaging patch release across `@ohos-capacitor/runtime`, `@ohos-capacitor/cli`, and all 26 `@ohos-capacitor/*` HAR plugins.

### Fixed & Improved

- **Upstream `@capacitor/core` & Bridge Compatibility**:
  - Injected `CapacitorCustomPlatform` (`name: "ohos"`) and per-plugin listener methods (`addListener` with `callback` return type, `removeListener`, `removeAllListeners`) so apps bundling real `@capacitor/core` report `Capacitor.getPlatform() === "ohos"` and `isNativePlatform() === true`.
  - Fixed cold-start subresource `403` in `LocalSchemeHandler` when ArkWeb reports an empty initial `getFrameUrl()`, and switched `rawfile`/sandbox serving to chunked streaming instead of reading large media files into memory.
  - Added binary `Uint8Array` response support for patched `fetch` and native `XMLHttpRequest` pass-through for non-string (`FormData`, `Blob`, `ArrayBuffer`) bodies when `CapacitorHttp` is enabled.
  - Unified `file://<bundle>` URI normalization and URL-decoding (Chinese, space, and `%` filenames) across `Filesystem`, `FileTransfer`, `Camera`, and `convertFileSrc`.
- **Official HarmonyOS Kit Alignment**:
  - Adopted `@kit.RemoteCommunicationKit` (`rcp.createSession` with `autoRedirect: false` and `canIUse` guard) in `CapacitorHttp` and `FileTransfer` for `disableRedirects: true` and custom HTTP methods on API < 23.
  - Handled compressed (`Content-Encoding: gzip/deflate/br`) download streams in `Filesystem`, `FileTransfer`, and `LiveUpdate` without false truncation errors while preserving strict `dataEnd` timeout checks.
  - Added graceful coarse-location (`APPROXIMATELY_LOCATION`) fallback and `call.callbackId` watch tracking in `Geolocation`, default network re-query in `Network`, long-text notification title/body parsing & weekday mapping in `LocalNotifications`, cold-start `want` retention in `PushNotifications` & `App`, and `Clipboard` restricted-permission removal (`READ_PASTEBOARD` no longer blocks debug installs on commercial HarmonyOS phones/tablets).
- **CLI, Signing & Packaging**:
  - Stage `node_modules`-sourced and cross-drive HARs incrementally into gitignored `ohos/capacitor_modules/` during `ohos-cap sync`, fixing Windows `ets-loader` `00306062 EINVAL` failures in external projects and keeping `node_modules/` clean.
  - Bundled `@ohos-capacitor/runtime` as a direct dependency of `@ohos-capacitor/cli` with `createRequire` fallback for pnpm strict mode.
  - Tightened all 26 plugin `package.json` `files` allowlists so local `ohos/build/` and `BuildProfile.ets` artifacts never leak into published npm tarballs.
  - Updated `ohos-cap sign --auto --type OpenHarmony` to build a full 3-certificate PEM chain from `OpenHarmony.p12` and store credentials outside `build-profile.json5` in gitignored `ohos/.signing/` (`0600`).
  - Added asymmetric public-key signature verification over canonical `{"version","sha256"}` payloads in `LiveUpdate` (anti-downgrade), localhost CSRF/Origin protection in `ohos-cap studio`, and hardened Windows `cmd.exe` argument escaping.

## [0.1.0] - 2026-12-31

Initial public beta preview release of `ohos-capacitor` — a 100% pure ArkTS Capacitor 8 runtime, CLI build engine, and 31-plugin ecosystem for OpenHarmony and HarmonyOS (Phone, Foldable, Tablet & 2in1 PC).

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
