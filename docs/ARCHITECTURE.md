# `ohos-capacitor` Master Architecture Specification

## 1. Design Principles

1. **100% Pure ArkTS Core**: Eliminate C/C++ NAPI wrappers, custom TCP/HTTP socket servers, and bundled OpenSSL dependencies. Leverage OpenHarmony ArkWeb native APIs (`WebSchemeHandler`, `customizeSchemes`, `WebMessagePort`, `javaScriptProxy`) directly.
2. **Full Capacitor 8 Protocol & Security Parity**: Drop-in compatible with upstream `@capacitor/core` v8 and standard `capacitor.config.ts` so existing Ionic / Vue / React / Angular apps migrate with zero frontend rewrites.
3. **Real End-to-End Build Engine**: Not a thin file copier—`@ohos-capacitor/cli` is a full platform engine that resolves toolchains (DevEco Studio, OpenHarmony SDK, `hvigorw`, `ohpm`, `hdc`), autolinks plugins, merges manifests/permissions, validates multi-device consistency, compiles HAP/APP artifacts, and drives live-reload device runs.
4. **Native One-Multi (一多) Architecture**: Single Universal Stage Model project targeting `phone` (including foldables), `tablet`, and `2in1` (HarmonyOS PC), embedding Huawei's official ArkTS–H5 coordination contracts directly into the core container.

---

## 2. Five-Subsystem Architecture

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    Web App Layer (Ionic 8 / Vue / React / Angular)      │
│                         @capacitor/core (v8)                            │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ Capacitor 8 Wire Protocol
                                │ (native-bridge.js + WebMessagePort)
┌───────────────────────────────▼─────────────────────────────────────────┐
│  Subsystem 1: @ohos-capacitor/runtime (Pure ArkTS HAR)                  │
│  ┌─────────────────────┐  ┌──────────────────────┐  ┌────────────────┐  │
│  │ LocalSchemeHandler  │  │   CapacitorBridge    │  │ One-Multi Host │  │
│  │ • capacitor://      │  │ • Main-frame origin  │  │ • AvoidArea    │  │
│  │ • rawfile zero-copy │  │ • WebMessagePort     │  │ • KeyboardMode │  │
│  │ • Range streaming   │  │ • Plugin Registry    │  │ • Orient Stack │  │
│  │ • SPA fallback      │  │ • Permission Engine  │  │ • 2in1 Window  │  │
│  └─────────────────────┘  └──────────────────────┘  │ • Native Embed │  │
│  Built-in Plugins: CapacitorHttp, CapacitorCookies, └────────────────┘  │
│                    SystemBars, WebView, Console                         │
└───────────────────────────────▲─────────────────────────────────────────┘
                                │ Autolinking + Sync + Build + Run
┌───────────────────────────────┴─────────────────────────────────────────┐
│  Subsystem 2: @ohos-capacitor/cli (`ohos-cap` / `cap-ohos`)             │
│  • Config Loader (`capacitor.config.ts/.js/.json` + `ohos` schema)      │
│  • Toolchain Resolver (DevEco Studio 6.x/26.x, SDK, hvigor, ohpm, hdc)  │
│  • 4-Layer Plugin Discovery & Drop-in `@capacitor/*` Alias Resolver     │
│  • Deterministic Codegen: CapacitorPluginRegistry.ets + oh-package.json5│
│  • Manifest Merger: module.json5 permissions, skills, deviceTypes sync  │
│  • Commands: add | copy | update | sync | build | run | open | doctor   │
└─────────────────────────────────────────────────────────────────────────┘
```

### Subsystem 1: `@ohos-capacitor/runtime` (Pure ArkTS HAR)

- **Protocol & Local Asset Engine (`LocalSchemeHandler.ets`)**:
  - Registers custom schemes (`capacitor`, `capacitor-file`, configurable `ohosScheme`) via `WebviewController.customizeSchemes` with `isStandard: true`, `isSecure: true`, `isCorsEnabled: true`, `isFetchEnabled: true`.
  - Serves `rawfile/public` assets directly via `resourceManager.getRawFileContent`, supports `/_capacitor_file_/` sandbox paths with strict boundary validation, HTTP `Range` byte serving (206 Partial Content) for `<video>`/`<audio>`, MIME lookup, SPA `index.html` fallback, `allowNavigation` enforcement, and `errorPath`.
  - Injects `native-bridge.js`, runtime config, and registered plugin method headers at `documentStart`.
- **Capacitor 8 Bridge (`CapacitorBridge.ets`, `MessageHandler.ets`)**:
  - Accepts calls only from main frame + authorized origin.
  - Uses `javaScriptProxy` for JS → ArkTS request dispatch and `WebMessagePort` for ArkTS → JS replies & event delivery (zero raw JS string eval).
  - Supports `nativePromise`, persistent `keepAlive` callbacks, `notifyListeners`, `saveCall`/`getSavedCall`/`releaseCall`, and binary/base64 payloads.
- **Plugin Host & Lifecycle (`CapacitorPlugin.ets`, `PluginCall.ets`, `PermissionManager.ets`)**:
  - Full `UIAbility` & `WindowStage` lifecycle hooks (`onCreate`, `onNewWant`, `onForeground`, `onBackground`, `onBackPress`, `onConfigurationUpdate`, `onDestroy`).
  - Unified `@ohos.abilityAccessCtrl` permission check/request engine.
  - Async `startAbilityForResult` bridge for pickers/system flows.
- **One-Multi Container Engine (`OneMultiController.ets`, `OrientationManager.ets`, `CapacitorWebView.ets`)**:
  - Window-level `KeyboardAvoidMode.RESIZE` + Web-level `WebKeyboardAvoidMode.RESIZE_CONTENT` (single avoidance point).
  - Automatic `getWindowAvoidArea` → `--native-safe-{top,right,bottom,left}` CSS variable injection when `env()` is zero.
  - Token-based orientation request stack restoring original `getPreferredOrientation()` + `enableLandscapeMultiWindow`/`disableLandscapeMultiWindow` paired with `onFullScreenEnter/Exit`.
  - Semantic window/fold/breakpoint event bus (no WebView reload on resize/fold/rotate).
  - `NativeEmbedRegistry` for ArkWeb `NodeController` inline native components.
- **Built-in Capacitor 8 Core Plugins**:
  - `CapacitorHttp` (`@kit.NetworkKit`)
  - `CapacitorCookies` (`webview.WebCookieManager`)
  - `SystemBars` (Edge-to-Edge insets & bar styling)
  - `WebView` (`setServerBasePath` / `persistServerBasePath`)
  - `Console` (HiLog bridge)

### Subsystem 2: `@ohos-capacitor/cli` (Complete Build & Sync Engine)

- **Toolchain Auto-Detection**: Discovers DevEco Studio (`26.x` / `6.x`), OpenHarmony SDK API level, bundled `hvigor`, `ohpm`, `hdc`, and Java runtime across Windows/macOS/Linux even when not in `PATH`.
- **Autolinking & Manifest Merger**:
  - Resolves plugins from `package.json` / `node_modules` across 4 layers:
    1. Official `@ohos-capacitor/*` drop-in replacements for `@capacitor/*`
    2. Third-party community npm plugins declaring `package.json#capacitor.ohos`
    3. Local project plugins under `ohos/entry/src/main/ets/plugins/`
    4. Optional extension adapters
  - Generates deterministic `ohos/entry/oh-package.json5`, `ohos/entry/src/main/ets/generated/CapacitorPluginRegistry.ets`, `ohos/entry/src/main/resources/rawfile/capacitor.config.json`.
  - Merges `requestPermissions`, DeepLink `skills`, and enforces `deviceTypes` consistency across `entry` HAP and every linked HAR module.
- **Real Build & Device Runner**:
  - `ohos-cap build` executes `hvigorw assembleHap` / `assembleApp` with `--mode`, `--product`, and signing verification.
  - `ohos-cap run` discovers targets via `hdc list targets`, installs HAP via `hdc install`, launches Ability via `hdc shell aa start`, sets up `hdc rport` reverse port forwarding for Live Reload, and streams filtered `hdc hilog`.

### Subsystem 3: `@ohos-capacitor/templates`

- Single Universal OpenHarmony Stage Model template targeting API 26 (`26.0.0`, DevEco Studio 26.0) / API 23 (`6.1`) with configurable `compatibleSdkVersion` (API 12+ / 5.0+ or API 20+ / 6.0+) and default `deviceTypes: ["phone", "tablet", "2in1"]`.

### Subsystem 4: `plugins/*` (Official & HarmonyOS Exclusive Plugins)

- **Tier 1 (Core System)**: `app`, `device`, `preferences`, `filesystem`, `network`, `keyboard`, `status-bar`, `splash-screen`
- **Tier 2 (UI & System)**: `dialog`, `toast`, `clipboard`, `share`, `haptics`, `browser`, `action-sheet`, `screen-orientation`, `app-launcher`
- **Tier 3 (Hardware & Media)**: `camera`, `geolocation`, `motion`, `local-notifications`, `push-notifications`, `barcode-scanner`
- **Tier 4 (HarmonyOS Superpowers)**: `ohos-window` (2in1 PC multi-window, titlebar, drag/drop), `ohos-embed` (ArkWeb native embed bridge)

### Subsystem 5: `apps/kitchen-sink`

- End-to-end Ionic 8 + Capacitor 8 verification app compiled into a real `.hap` via `ohos-cap sync && ohos-cap build`.
