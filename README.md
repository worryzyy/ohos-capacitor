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
| **Bridge Security** | String eval / Cordova bridge | **Capacitor 8 security model**: main-frame origin check + `WebMessagePort` structured replies |
| **Build & Sync Engine** | Forked legacy `@ionic/cli` | Standards-compliant `capacitor.config.ts` + full **`hvigorw`/`ohpm`/`hdc`** build/sync/autolink/run engine |
| **Multi-Device (One-Multi)** | Phone-centric | **Single Universal Stage Model project** supporting `phone`, `tablet`, and `2in1` PC, with automatic `deviceTypes` sync across all HARs & HAPs |
| **Plugin Ecosystem** | Fragmented repos, mixed languages | Unified Monorepo + **4-layer autolinking** (including drop-in `@capacitor/*` alias resolution) |

## Monorepo Layout

```text
ohos-capacitor/
├── packages/
│   ├── core-types/      # @ohos-capacitor/types — shared config, bridge wire protocol & plugin manifest schemas
│   ├── ohos-runtime/    # @ohos-capacitor/runtime — pure ArkTS HAR (WebSchemeHandler, Bridge, Plugins, One-Multi)
│   ├── cli/             # @ohos-capacitor/cli (`ohos-cap` / `cap-ohos`) — add/copy/update/sync/build/run/doctor
│   └── templates/       # @ohos-capacitor/templates — Universal OpenHarmony Stage Model templates
├── plugins/             # Pure ArkTS official Capacitor 8 & HarmonyOS PC/Embed plugins
├── apps/                # End-to-end Ionic 8 + Capacitor 8 Kitchen Sink verification app
├── docs/                # Architecture & engineering specifications
└── scripts/             # Repository maintenance utilities
```

## Quick Start (Development)

```bash
pnpm install
pnpm run check
pnpm run doctor
```

## License

[MIT](./LICENSE)
