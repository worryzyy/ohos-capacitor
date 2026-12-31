---
name: ohos-capacitor
description: >-
  Build, migrate, sign, debug, and ship HarmonyOS / OpenHarmony (Phone, Tablet & 2in1 PC)
  apps from any standard React, Vue, Angular, Svelte, or Ionic web project using
  ohos-capacitor (100% pure ArkTS Capacitor 8 runtime, 31 plugins, ArkWeb NativeEmbed
  same-layer rendering, ohos-cap CLI & Studio workbench). Activate whenever a user wants
  to port a web/Capacitor app to HarmonyOS, add HarmonyOS native plugins, run live-reload
  on a HarmonyOS phone/tablet/emulator, configure HarmonyOS signing (DevEco or AGC API),
  or open the visual ohos-cap studio workbench.
---

# ohos-capacitor — HarmonyOS & OpenHarmony Capacitor 8 Skill

You are assisting a developer building or porting a web application (Vue 3, React, Ionic 8, Vite, etc.) to **HarmonyOS NEXT / OpenHarmony (API 12–26, Phone / Tablet / 2in1 PC)** using **`ohos-capacitor`** — a 100% pure ArkTS Capacitor 8 runtime and build engine with **zero C++ / OpenSSL dependencies**.

## 1. Golden Rules (Never Violate)
1. **100% Pure ArkTS**: Never introduce C++ NDK, CMake, or OpenSSL wrappers into HarmonyOS runtime or plugins. Use official `@kit.*` HarmonyOS APIs directly.
2. **One-Multi `deviceTypes`**: Always declare `["phone", "tablet", "2in1"]` in `module.json5` — **never** `"foldable"` (foldables are treated as `phone` with dynamic fold state in HarmonyOS Stage Model).
3. **Always `copy` before `run` after frontend rebuilds**: When web `dist/` changes, run `ohos-cap copy` (or `ohos-cap sync`) before `ohos-cap run` so `rawfile/public` is updated.
4. **Never commit signing secrets**: Keep `ohos/.signing/` gitignored and clear `signingConfigs` (`ohos-cap sign --clear`) before committing `ohos/build-profile.json5` to public repos.
5. **Commercial HarmonyOS vs OpenHarmony signing**:
   - **OpenHarmony / Emulator**: `ohos-cap sign --auto --type OpenHarmony` works 100% offline.
   - **Commercial HarmonyOS real devices (Mate / MatePad)**: Require Huawei AGC CA-signed `.p7b` bound to `(UDID + bundleName)`. Use `ohos-cap sign --agc` (official AGC Provisioning API), `ohos-cap sign --import-from <other-build-profile.json5>`, or one-time `ohos-cap open` → DevEco Studio `Automatically generate signature`.

---

## 2. Core CLI & Visual Studio Commands

Use `npx ohos-cap ...` (or `node packages/cli/dist/bin.js ...` inside the monorepo):

| Goal | Command |
| :--- | :--- |
| **Launch visual web workbench** | `ohos-cap studio [--port 4800] [--cwd <app>]` |
| **Check DevEco / SDK / hvigorw / ohpm / hdc** | `ohos-cap doctor [--json]` |
| **Add HarmonyOS platform to web app** | `ohos-cap add [--force] [--no-ohpm]` |
| **Zero-change hook into upstream `npx cap sync`** | `ohos-cap migrate [--hooks-only] [--dry-run]` |
| **Copy web bundle + sanitized config** | `ohos-cap copy` |
| **4-layer plugin autolink + registry + manifest** | `ohos-cap update` |
| **Full sync (copy + update + ohpm)** | `ohos-cap sync` |
| **Build `.hap` (debug/release) or store `.app`** | `ohos-cap build [--mode release] [--app]` |
| **Install & launch on device/emulator** | `ohos-cap run [--target <serial>] [--logs]` |
| **USB Live-Reload against Vite dev server** | `ohos-cap run --target <serial> --live-reload http://127.0.0.1:5173` |
| **Open `ohos/` in DevEco Studio** | `ohos-cap open` |
| **Scaffold new pure ArkTS plugin** | `ohos-cap plugin:create <@scope/pkg> [--replaces <@capacitor/pkg>]` |

### Signing Engine (`ohos-cap sign`)
```bash
ohos-cap sign --discover [--target <serial>]          # Read device UDID & scan ~/.ohos/config/*.p7b
ohos-cap sign --check                                  # Validate signingConfigs & certificate files
ohos-cap sign --auto --type OpenHarmony                # 100% offline OpenHarmony debug signing
ohos-cap sign --agc --agc-credentials ./private.json   # Headless Huawei AGC Provisioning API signing
ohos-cap sign --agc --agc-client-id <id> --agc-client-secret <sec>
ohos-cap sign --gen-key --alias debugKey               # Generate ECC NIST-P-256 .p12 + .csr
ohos-cap sign --import-from <other/build-profile.json5># Reuse existing DevEco signingConfigs
ohos-cap sign --hap <unsigned.hap> [--out <signed.hap>]# Headless HAP signing via hap-sign-tool.jar
ohos-cap sign --env                                    # Inject OHOS_SIGN_* CI env vars
ohos-cap sign --clear                                  # Strip signingConfigs before git commit
```

---

## 3. Standard Workflows

### A. Port an Existing Vue / React / Ionic Project to HarmonyOS
1. Ensure `capacitor.config.ts` or `capacitor.config.json` defines `appId`, `appName`, and `webDir` (e.g. `dist`).
2. Run `ohos-cap doctor` to verify DevEco Studio & SDK.
3. Run `ohos-cap migrate` (wires `capacitor:copy/update/sync:after` hooks + scaffolds `ohos/`).
4. Build the web app (`pnpm run build`), then `ohos-cap sync`.
5. For real device testing: run `ohos-cap sign --discover` → sign via `--agc` / `--import-from` / `ohos-cap open`, then `ohos-cap run --target <serial>`.
6. For daily UI iteration: start `pnpm run dev` and run `ohos-cap run --target <serial> --live-reload http://127.0.0.1:5173`.

### B. Safe-Area & One-Multi Responsive Styling in Web UI
The runtime automatically injects single-source safe-area CSS variables and dispatches semantic events:
- CSS vars: `--ohos-safe-top`, `--ohos-safe-bottom`, `--ohos-safe-left`, `--ohos-safe-right` (in `px`/vp-aligned units).
- Window events:
  - `window.addEventListener("ohosWindowChange", (ev) => { /* detail: { deviceType, breakpoint: 'sm'|'md'|'lg', widthVp, heightVp } */ })`
  - `window.addEventListener("ohosSafeAreaChange", (ev) => { /* detail: { top, right, bottom, left } */ })`

### C. Using the 31 Pure ArkTS Plugins (Zero-Modification Drop-In Aliases)
Upstream `@capacitor/*` packages are automatically mapped by the 4-layer autolinker to `@ohos-capacitor/*`:
- **Built-in (5)**: `CapacitorHttp` (incl. `formData` & `urlencoded`), `CapacitorCookies`, `SystemBars`, `WebView`, `Console`
- **UI & Feedback (7)**: `action-sheet`, `dialog`, `toast`, `status-bar`, `splash-screen`, `keyboard`, `screen-orientation`
- **Hardware & Media (6)**: `camera` (`@kit.CameraKit`/`@kit.MediaLibraryKit`/`@kit.ImageKit`), `barcode-scanner` (`@kit.ScanKit`, zero permission), `geolocation` (`@kit.LocationKit`), `haptics` (`@kit.SensorServiceKit`, graceful no-op on vibrator-less tablets/PCs), `device` (`@kit.PerformanceAnalysisKit`), `network` (`@kit.NetworkKit`)
- **Storage & Transfer (4)**: `preferences` (`@kit.ArkData`), `filesystem` (`@kit.CoreFileKit`, UTF8/ASCII/UTF16, `downloadFile`, recursive `copy`/`rmdir`), `file-transfer` (streaming disk upload/download + progress), `clipboard` (`@kit.BasicServicesKit`, string/url/image)
- **System, Sharing & Notifications (6)**: `app`, `app-launcher`, `browser`, `share` (`@kit.ShareKit`), `local-notifications` (`@kit.NotificationKit` + `@kit.BackgroundTasksKit`), `push-notifications` (`@kit.PushKit`)
- **HarmonyOS Exclusive & Enterprise (3)**: `ohos-window` (2in1 PC multi-window), `privacy-screen` (screenshot protection), `live-update` (atomic OTA bundle & auto-rollback)

### D. ArkWeb Native Same-Layer Rendering (`NativeEmbed`)
Embed genuine hardware-accelerated ArkUI components inline inside scrollable HTML DOM:
```html
<!-- Built-in interactive ArkUI card -->
<embed type="native/card" title="Native Card" subtitle="ArkUI BuilderNode" badge="SAME-LAYER" accent="#0A84FF" style="width:100%;height:148px;display:block" />

<!-- Built-in hardware-decoded ArkUI Video player -->
<embed type="native/video" src="https://example.com/demo.mp4" controls="true" style="width:100%;height:220px;display:block" />
```
Listen to native embed interactions in JS via `window.addEventListener("ohosNativeEmbedEvent", (ev) => console.log(ev.detail))`.

When registering custom `NativeEmbedFactory` components in ArkTS (`host.nativeEmbed.registerFactory('native/map', ...)`):
- Always wrap the `BuilderNode` (`NodeRenderType.RENDER_TYPE_TEXTURE`) root in a dedicated **`@Component` struct** (required by ArkUI texture export).
- Read `params.params` defensively as either `Map` or plain `Record<string, Object>` (ArkWeb passes a plain object at runtime).
- Keep `NodeContainer` mounted behind `Web` inside `Stack` and forward touch via `builderNode.postTouchEvent(event)`.

---

## 4. Troubleshooting Quick Reference
- **`9568322` on `hdc install`**: Physical HarmonyOS device rejected an unsigned or mismatched `.p7b`. Run `ohos-cap sign --discover --target <serial>` to check UDID/bundle match, then sign with `--agc`, `--import-from`, or `ohos-cap open`.
- **Emulator/Tablet Haptics `14600101`**: Wi-Fi tablets (e.g. MatePad 11.5"S) and 2in1 PCs have no vibrator motor; `@ohos-capacitor/haptics` treats `14600101` as a graceful no-op.
- **Changes in `dist/` not appearing on device**: Run `ohos-cap copy` before `ohos-cap run` (or use `--live-reload`).
- **Plugin lifecycle hook not firing in custom ArkTS plugin**: Override `protected load(): void` and `onDestroy(): void` (calling `super.onDestroy()`), NOT `onLoadInternal`.
