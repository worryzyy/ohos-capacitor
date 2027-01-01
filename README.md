<div align="center">
  <a href="https://worryzyy.github.io/ohos-capacitor/">
    <img src="./docs/assets/hero-banner.svg" alt="ohos-capacitor — Pure ArkTS Capacitor 8 Runtime for HarmonyOS & OpenHarmony" width="100%" />
  </a>

  <br /><br />

  <p>
    <strong>Build native HarmonyOS &amp; OpenHarmony apps (Phone, Foldable, Tablet &amp; 2in1 PC) from any React, Vue, Angular, Svelte, or Ionic web app — with a 100% Pure ArkTS Stage Model runtime, 31 plugins, visual Studio workbench, and automated signing.</strong>
  </p>

  <p>
    <a href="https://www.npmjs.com/package/@ohos-capacitor/cli"><img src="https://img.shields.io/npm/v/@ohos-capacitor/cli?label=npm&color=0A59F7&style=flat-square" alt="npm version" /></a>
    <a href="https://github.com/worryzyy/ohos-capacitor/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/worryzyy/ohos-capacitor/ci.yml?branch=main&label=CI&style=flat-square" alt="CI Status" /></a>
    <a href="https://worryzyy.github.io/ohos-capacitor/"><img src="https://img.shields.io/badge/Docs-Live-0A59F7?style=flat-square" alt="Documentation" /></a>
    <img src="https://img.shields.io/badge/HarmonyOS-API%2012--26-0F172A?style=flat-square" alt="HarmonyOS API 12-26" />
    <img src="https://img.shields.io/badge/Runtime-100%25%20Pure%20ArkTS-059669?style=flat-square" alt="100% Pure ArkTS" />
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-475569?style=flat-square" alt="MIT License" /></a>
  </p>

  <p>
    <a href="https://worryzyy.github.io/ohos-capacitor/">Documentation</a> ·
    <a href="#quick-start">Quick Start</a> ·
    <a href="#visual-workbench--ai-skill">Studio &amp; AI Skill</a> ·
    <a href="#plugin-ecosystem-31">Plugins (31)</a> ·
    <a href="./docs/MIGRATION.md">Migration Guide</a> ·
    <a href="./README.zh-CN.md">简体中文</a>
  </p>
</div>

---

## Highlights

- **100% Pure ArkTS Runtime** — Engineered from scratch for HarmonyOS Stage Model (`@ohos-capacitor/runtime`) directly on top of official HarmonyOS Kits, keeping builds lightweight with no extra native NDK setup required.
- **Native ArkWeb Transport & Capacitor 8 Security** — Serves local assets directly via `WebSchemeHandler` + `customizeSchemes` (zero-copy `rawfile`, sandbox bundles, HTTP Byte-Range streaming) and communicates over `WebMessagePort` with a `@kit.CryptoArchitectureKit` 128-bit nonce handshake, strict main-frame origin checks, and safe-by-default TLS cancellation.
- **Drop-in `@capacitor/*` Compatibility** — Existing iOS / Android Capacitor 8 apps migrate with zero JS import rewrites. The 4-layer autolinking engine maps upstream `@capacitor/*`, `@capgo/*`, and `@capacitor-community/*` packages to pure ArkTS HARs, generates `CapacitorPluginRegistry.ets`, and merges `module.json5` permissions automatically.
- **31 Production Pure ArkTS Plugins** — 5 built-in core plugins + 26 official plugin HARs covering zero-permission system pickers (`cameraPicker`, `PhotoViewPicker`, `@kit.ScanKit`), Push Kit, Local Notifications, SHA-256 verified OTA `LiveUpdate` with automatic boot-failure rollback, Privacy Screen, and 2in1 PC `OhosWindow` controls.
- **ArkWeb `NativeEmbed` Same-Layer Rendering** — Embed real ArkUI `@Component` trees directly inside scrollable HTML `<embed type="native/..." />` nodes via `NodeRenderType.RENDER_TYPE_TEXTURE` with bidirectional JS events.
- **Automated Signing & Full Toolchain** — Real `hvigorw`, `ohpm`, and `hdc` integration with `ohos-cap sign --agc` (official Huawei AppGallery Connect Provisioning API), offline OpenHarmony SDK auto-signing, and USB reverse-proxy live reload (`hdc rport`).
- **Visual Workbench & Official AI Agent Skill** — Launch `npx ohos-cap studio` for a local web IDE (device selector, 1-click build/run/live-reload, Signing Studio, HiLog viewer, screen capture) or install `skills/ohos-capacitor/SKILL.md` for AI coding agents.

<div align="center">
  <img src="./docs/assets/showcase-real.png" alt="ohos-capacitor 5-Card Isometric HarmonyOS API 26 Showcase — Pure ArkTS, 31 Plugins, ArkWeb NativeEmbed, Ionic 8 UI & Dark Mode" width="100%" />
</div>

---

## Architecture

```mermaid
flowchart LR
  subgraph Web["Web Layer (React · Vue · Angular · Svelte · Ionic)"]
    App["Web App · capacitor://localhost"]
    Embed["<embed type='native/*' />"]
  end

  subgraph Bridge["ArkWeb Transport & Security"]
    Scheme["WebSchemeHandler\n(rawfile / OTA sandbox / Range)"]
    Port["WebMessagePort\n(128-bit Nonce · Origin Guard)"]
    Tex["NativeEmbed\n(RENDER_TYPE_TEXTURE)"]
  end

  subgraph Runtime["@ohos-capacitor/runtime (100% Pure ArkTS HAR)"]
    Host["CapacitorHost & CapacitorWebView\n(One-Multi · Safe Area · PreloadPool)"]
    Plugins["5 Core + 26 Official Pure ArkTS Plugins"]
  end

  subgraph OS["HarmonyOS / OpenHarmony Stage Model (API 12–26)"]
    Kits["ArkUI · ArkWeb · CameraKit · ScanKit\nPushKit · CryptoArchitectureKit · Window"]
  end

  App <--> Scheme
  App <--> Port
  Embed <--> Tex
  Scheme --> Host
  Port --> Host
  Tex --> Host
  Host --> Plugins
  Plugins --> Kits
```

---

## Quick Start

### New or Existing Web App

```bash
# 1. Install the CLI (published on npm)
npm install -D @ohos-capacitor/cli

# 2. Verify local DevEco Studio, OpenHarmony SDK, hvigorw, ohpm & hdc
npx ohos-cap doctor

# 3. Scaffold a Universal One-Multi Stage Model ohos/ project (phone · tablet · 2in1)
npx ohos-cap add

# 4. Build your web app, sync assets, autolink plugins & merge permissions
npm run build
npx ohos-cap sync

# 5. Build and run on a connected HarmonyOS device or emulator
npx ohos-cap run
```

### Existing Capacitor 8 iOS / Android Repo

Wire `ohos-cap` into standard `npx cap sync / copy / update` hooks with one command:

```bash
npx ohos-cap migrate
npx cap sync
```

### Live Reload on Physical Device or Emulator

```bash
# Start your Vite / React / Vue dev server, then tunnel it over USB via hdc rport
npx ohos-cap live-reload --url http://127.0.0.1:5173
```

---

## Visual Workbench & AI Skill

### `ohos-cap studio` — Local Visual Workbench

Prefer a GUI over CLI flags? Start the zero-dependency local workbench:

```bash
npx ohos-cap studio
```

- **Device & Build Console** — Switch between physical HarmonyOS devices and emulators, run `sync` / `build` / `run` / `live-reload`, and stream live SSE build output.
- **Signing Studio** — Inspect `build-profile.json5`, auto-discover connected device UDIDs, configure offline OpenHarmony SDK signing, or provision real HarmonyOS debug certs via Huawei AppGallery Connect (`--agc`).
- **31-Plugin Inspector & HiLog** — Browse linked ArkTS plugins, permissions, and real-time `hilog` streams, plus one-click device screenshots.

### Official AI Agent Skill

Let coding agents (Antigravity, Claude Code, Cursor, OpenCode) scaffold, sign, build, and debug HarmonyOS Capacitor apps autonomously using the bundled skill at [`skills/ohos-capacitor/SKILL.md`](./skills/ohos-capacitor/SKILL.md):

```bash
# Install into your global agent skills directory
mkdir -p ~/.agents/skills/ohos-capacitor
cp skills/ohos-capacitor/SKILL.md ~/.agents/skills/ohos-capacitor/SKILL.md
```

---

## ArkWeb `NativeEmbed` Same-Layer Rendering

Render native ArkUI components inline inside scrollable web DOM with zero z-index overlay hacks:

```html
<!-- Inside your React / Vue / Ionic page -->
<embed
  id="hero-card"
  type="native/card"
  data-title="HarmonyOS ArkUI"
  data-subtitle="Same-layer texture inside Web DOM"
  style="width: 100%; height: 148px; display: block;"
/>
```

```ts
// Receive bidirectional events from ArkUI back in JavaScript
window.addEventListener("nativeEmbedEvent", (e: Event) => {
  console.log("ArkUI tapped:", (e as CustomEvent).detail);
});
```

Built-in `native/card` and `native/video` factories ship ready to use; register custom ArkUI components via `host.getNativeEmbedRegistry().registerFactory(...)`.

---

## Automated Signing (CLI & AGC Cloud API)

```bash
# Inspect signing status & connected device UDID
npx ohos-cap sign --check

# Option A: Official Huawei AppGallery Connect Provisioning API (real HarmonyOS devices)
npx ohos-cap sign --agc --agc-client-id <ID> --agc-client-secret <SECRET>

# Option B: 100% offline OpenHarmony SDK auto-signing (OpenHarmony devices & emulators)
npx ohos-cap sign --auto --type OpenHarmony

# Option C: Import an existing signingConfig from another DevEco project
npx ohos-cap sign --import-from ../other-app/ohos/build-profile.json5
```

---

## Plugin Ecosystem (31)

**5 Built-in Core Plugins** (`@ohos-capacitor/runtime`): `CapacitorHttp`, `CapacitorCookies`, `SystemBars`, `WebView`, `Console`.

**26 Official Pure ArkTS Plugin HARs** (published to both **npm** and **OHPM**):

| Category | Packages (`@ohos-capacitor/*`) | Upstream Drop-in Alias | HarmonyOS Kit |
| --- | --- | --- | --- |
| **Core & Storage** | `app`, `device`, `preferences`, `filesystem`, `network`, `keyboard`, `status-bar`, `splash-screen` | `@capacitor/*` | `AbilityKit`, `BasicServicesKit`, `ArkData`, `CoreFileKit`, `NetworkKit`, `IMEKit`, `ArkUI` |
| **Hardware & System Pickers** | `camera`, `barcode-scanner`, `geolocation`, `haptics`, `clipboard`, `share`, `browser`, `app-launcher` | `@capacitor/*` | `CameraKit` (`cameraPicker`), `MediaLibraryKit`, `ScanKit`, `LocationKit`, `SensorServiceKit`, `ShareKit` |
| **Native UI & Notifications** | `dialog`, `toast`, `action-sheet`, `screen-orientation`, `privacy-screen`, `local-notifications`, `push-notifications` | `@capacitor/*`, `@capacitor-community/privacy-screen` | `ArkUI` (`promptAction`, `window`), `NotificationKit`, `PushKit` |
| **Transfer, OTA & 2in1 PC** | `file-transfer`, `live-update`, `ohos-window` | `@capacitor/file-transfer` (`live-update` & `ohos-window` are first-party HarmonyOS plugins) | `NetworkKit`, `CryptoArchitectureKit` (SHA-256), `ArkUI` Multi-Window |

See the full API 12–26 & device-type matrix in [`docs/COMPATIBILITY.md`](./docs/COMPATIBILITY.md).

---

## Registries & Distribution

| Registry | Scope | Packages | Install |
| --- | --- | --- | --- |
| **npm** | `@ohos-capacitor/*` | 30 packages (`cli`, `types`, `templates`, 26 plugins) | `npm i -D @ohos-capacitor/cli` |
| **OHPM Central** | `@ohos-capacitor/*` | 27 Pure ArkTS `.har` modules (`runtime` + 26 plugins) | `ohpm install @ohos-capacitor/runtime` |

---

## Monorepo Layout

```text
ohos-capacitor/
├── packages/
│   ├── core-types/      # @ohos-capacitor/types — wire protocol, config & manifest schemas
│   ├── ohos-runtime/    # @ohos-capacitor/runtime — 100% Pure ArkTS HAR
│   ├── cli/             # @ohos-capacitor/cli — add/sync/build/run/sign/studio/live-reload/migrate
│   └── templates/       # @ohos-capacitor/templates — Universal One-Multi Stage Model templates
├── plugins/             # 26 Pure ArkTS official Capacitor 8 & HarmonyOS plugin packages
├── apps/
│   ├── docs/            # Astro Starlight documentation site (https://worryzyy.github.io/ohos-capacitor/)
│   ├── ionic-react/     # Ionic 8 + React 18 showcase app (all 31 plugins)
│   ├── ionic-vue/       # Ionic 8 + Vue 3 showcase app (all 31 plugins, verified on physical MatePad & API 26 emulator)
│   └── kitchen-sink/    # Zero-dependency runtime verification harness
├── skills/              # Official AI Agent Skill (skills/ohos-capacitor/SKILL.md)
├── docs/                # Architecture, Compatibility Matrix & Migration guides
└── scripts/             # Release verification, npm pack & OHPM HAR build/publish orchestrators
```

---

## Development & Release Commands

```bash
pnpm install
pnpm run check          # Build all workspace packages, typecheck & run unit/E2E tests
pnpm run release:check  # Validate all 30 npm packages & 27 OHPM HAR metadata/files
pnpm run ohpm:pack      # Compile & verify all 27 Release .har archives via hvigorw assembleHar
```

## Documentation

- **Live Documentation Site**: [https://worryzyy.github.io/ohos-capacitor/](https://worryzyy.github.io/ohos-capacitor/)
- [Architecture Specification](./docs/ARCHITECTURE.md)
- [60-Second Migration & Production Guide](./docs/MIGRATION.md)
- [API 12–26 & 31-Plugin Compatibility Matrix](./docs/COMPATIBILITY.md)

## License

[MIT](./LICENSE) © 2026 ohos-capacitor contributors
