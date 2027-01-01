# @ohos-capacitor/cli

Complete OpenHarmony & HarmonyOS Capacitor 8 CLI engine for building, autolinking, syncing, signing, live-reloading, and diagnosing pure ArkTS Capacitor apps.

## Installation

```bash
npm install -D @ohos-capacitor/cli
```

`@ohos-capacitor/cli` automatically brings in `@ohos-capacitor/runtime`, `@ohos-capacitor/templates`, and `@ohos-capacitor/types`.

## Quick Start

```bash
npx ohos-cap doctor
npx ohos-cap add
npx ohos-cap sync
npx ohos-cap sign --auto --type OpenHarmony
npx ohos-cap run
```

## Key Commands

- `ohos-cap doctor` — Verify DevEco Studio / Command Line Tools (`hvigorw`, `ohpm`, `hdc`) and connected HarmonyOS devices/emulators.
- `ohos-cap add` — Scaffold the universal One-Multi (`phone`, `tablet`, `2in1`) `ohos/` Stage Model project.
- `ohos-cap sync` — Copy built web assets, autolink `@capacitor/*` and `@ohos-capacitor/*` plugins, merge permissions, and run `ohpm install --all`.
- `ohos-cap sign` — Automated signing via Huawei AGC Connect API (`--agc`), OpenHarmony debug auto-signing (`--auto --type OpenHarmony`), or local keystore generation (`--gen-key`).
- `ohos-cap build` / `ohos-cap run` — Compile signed `.hap` / `.app` bundles with `hvigorw` and deploy to device or emulator.
- `ohos-cap live-reload` — Run your Vite/Webpack dev server with `hdc rport` live reload on HarmonyOS.
- `ohos-cap studio` — Launch the visual local workbench in your browser.

## Documentation

- Docs: https://worryzyy.github.io/ohos-capacitor/
- Repository: https://github.com/worryzyy/ohos-capacitor

## License

MIT
