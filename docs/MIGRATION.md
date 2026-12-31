# 60-Second Migration & Production Deployment Guide

## 1. Migrating an Existing iOS / Android Capacitor 8 App (Zero JS Rewrite)

If your app already uses standard `@capacitor/*` plugins (`@capacitor/app`, `@capacitor/camera`, `@capacitor/dialog`, `@capacitor/filesystem`, `@capgo/capacitor-updater`, etc.), **`ohos-cap` automatically maps them to pure ArkTS `@ohos-capacitor/*` HAR modules** during `sync` via Layer 1 drop-in aliases:

```bash
# 1. Build your existing web app (Vite / Vue / React / Angular / Ionic)
npm run build

# 2. Check your local DevEco Studio / OpenHarmony toolchain
npx ohos-cap doctor

# 3. Generate the Universal Stage Model OpenHarmony project (phone + tablet + 2in1)
npx ohos-cap add

# 4. Copy webDir, autolink all plugins, merge permissions & install OHPM dependencies
npx ohos-cap sync

# 5. Build a real .hap and launch on your connected HarmonyOS device or emulator
npx ohos-cap build --mode debug
npx ohos-cap run
```

> **Important for Ionic 8 SPA Apps**: Bridge HarmonyOS single-source safe-area variables directly into Ionic's CSS custom properties so you get native edge-to-edge immersion with zero double-padding:
> ```css
> :root {
>   --ion-safe-area-top: var(--native-safe-top, 0px);
>   --ion-safe-area-right: var(--native-safe-right, 0px);
>   --ion-safe-area-bottom: var(--native-safe-bottom, 0px);
>   --ion-safe-area-left: var(--native-safe-left, 0px);
> }
> ```

---

## 2. Production `CapacitorWebView` Hooks, Multi-WebView & Preload Pool

### Custom Lifecycle & Security Hooks

```ts
import { CapacitorHost, CapacitorWebView, CapacitorWebViewHooks } from '@ohos-capacitor/runtime';

const hooks: CapacitorWebViewHooks = {
  onProgressChange: (progress: number) => console.info(`Load progress: ${progress}%`),
  onRenderExited: (_reason, controller) => {
    controller.refresh();
    return true;
  },
  // Note: If onSslErrorEvent is omitted, invalid TLS certificates are strictly cancelled by default!
};

CapacitorWebView({
  host: this.host,
  textZoomRatio: 100, // Lock font scaling for elder-mode / accessibility stability
  hooks
});
```

### Multi-WebView in a Single ArkUI Page

Create separate `CapacitorHost` instances with unique `webId` values and pass `initialUrl`:

```ts
const localHost = new CapacitorHost(this.context, config, plugins, 'local_pane');
const remoteHost = new CapacitorHost(this.context, config, [], 'docs_pane');

// Render side-by-side (Tablet / 2in1 PC split view)
Row() {
  CapacitorWebView({ host: localHost }).width('50%').height('100%')
  CapacitorWebView({ host: remoteHost, initialUrl: 'https://developer.huawei.com' }).width('50%').height('100%')
}
```

### Offscreen WebView Pre-Warming (`CapacitorPreloadPool`)

```ts
// In EntryAbility.onWindowStageCreate:
const uiCtx = windowStage.getMainWindowSync().getUIContext();
CapacitorPreloadPool.preload('main', uiCtx, { host: this.host });

// In Index.ets (instant paint):
NodeContainer(CapacitorPreloadPool.get('main'))
  .width('100%')
  .height('100%')
```

---

## 3. Enterprise OTA Hot Updates (`@ohos-capacitor/live-update`)

Host a JSON manifest over HTTPS with per-file SHA-256 digests:

```json
{
  "version": "1.2.0",
  "baseUrl": "https://cdn.example.com/ota/1.2.0",
  "files": [
    { "path": "index.html", "sha256": "..." },
    { "path": "assets/index.js", "sha256": "..." }
  ]
}
```

Then in your web app:

```ts
import { LiveUpdate } from "@ohos-capacitor/live-update";

// Always confirm boot success on startup (if skipped and app crashes, next cold launch auto-rolls back!)
await LiveUpdate.notifyAppReady();

// Download, SHA-256 verify, atomically activate & reload
await LiveUpdate.downloadManifest({ url: "https://cdn.example.com/ota/1.2.0/manifest.json" });
await LiveUpdate.set({ version: "1.2.0", reload: true });
```

---

## 4. Publishing to npm & OHPM Central (`ohpm.openharmony.cn`)

```bash
# 1. Verify all 30 npm packages, 27 OHPM HARs, and dry-run tarballs
pnpm run check
pnpm run release:check

# 2. Publish npm packages (via pnpm workspace or GitHub Actions release workflow on git tag v*)
pnpm -r publish --access public --no-git-checks

# 3. Prepare, build & verify all 27 Release .har archives into dist-ohpm/
pnpm run ohpm:prepare
pnpm run ohpm:pack

# 4. Publish to OHPM Central in two stages (runtime must be approved before dependent plugins)
pnpm run ohpm:publish -- --runtime-only
pnpm run ohpm:publish -- --plugins-only
```
