# Code Review Checklist (`ohos-capacitor`)

Every PR and cross-agent review pass (Codex / DeepSeek Harness / Claude) MUST verify the following invariants. Any violation of P0 items blocks merge.

## P0 — Security & Capacitor 8 Protocol Compliance
- [ ] **Main-Frame & Origin Isolation**: Native bridge calls MUST only be accepted from the main frame of authorized origins (`capacitor://localhost` or explicitly configured `server.url` / allowed origins). Never allow untrusted iframes or arbitrary `http` `allowNavigation` origins to access native bridge APIs.
- [ ] **Zero JS Eval Injection**: Bridge responses and events MUST use structured transport (`WebMessagePort` / JSON serialization with strict escaping); never interpolate untrusted request/callback values into raw JS evaluation strings.
- [ ] **Zero Secrets / Signing Leakage**: No `.p12`, `.p7b`, `.cer`, tokens, API keys, private paths, or personal identifiers in committed files.
- [ ] **Path Traversal Prevention**: Local asset/file scheme handlers (`/_capacitor_file_/`, `rawfile`) and CLI copy/sync routines MUST normalize and verify path boundaries.

## P0 — Pure ArkTS & OpenHarmony Runtime Correctness
- [ ] **Zero C++ / OpenSSL Dependency**: Core runtime (`packages/ohos-runtime`) and standard plugins MUST remain 100% pure ArkTS without C++ NAPI or OpenSSL native libraries.
- [ ] **Strict ArkTS Compliance**: No disallowed `any`, dynamic property indexing on arbitrary objects, untyped object literals where explicit classes/interfaces are required by ArkTS compiler, or unhandled rejected promises.
- [ ] **Lifecycle & Resource Cleanup**: Every registered window listener, fold-status listener, `WebMessagePort`, `WebSchemeHandler`, and timer MUST be cleanly unregistered/released on `aboutToDisappear` / `onWindowStageDestroy` / `onDestroy`.

## P0 — Official HarmonyOS One-Multi (一多) & Multi-Device Contracts
- [ ] **`deviceTypes` Consistency Across All Modules**: Every HAP, HAR, and HSP `module.json5` (not just `entry`) MUST declare consistent `deviceTypes` (`phone`, `tablet`, `2in1` per config; never invalid `"foldable"`).
- [ ] **Single-Source Avoidance (Safe Area & Keyboard)**: Never stack container offset + WebView resize; default to window-level `KeyboardAvoidMode.RESIZE` + Web-level `WebKeyboardAvoidMode.RESIZE_CONTENT`. Safe-area CSS variables (`--native-safe-*`) must not double-pad with ArkUI container padding.
- [ ] **Stack-Based Orientation Manager**: Orientation locks MUST use token-based request/release and restore the original `getPreferredOrientation()` (never hardcode `PORTRAIT`), releasing on `onFullScreenExit`, `onPageHide`, and `aboutToDisappear`.
- [ ] **No Reload on Resize/Fold/Rotate**: Window/fold/orientation changes MUST dispatch idempotent semantic events without reloading the WebView.

## P1 — Build Engine & Engineering Quality
- [ ] **Deterministic Autolinking**: Generated `CapacitorPluginRegistry.ets`, `oh-package.json5`, and merged `module.json5` outputs must be deterministic and idempotent across repeated `ohos-cap sync` runs.
- [ ] **Cross-Platform Shell Safety**: CLI subprocess calls (`hvigorw`, `ohpm`, `hdc`) must work cleanly on Windows, macOS, and Linux without requiring manual `PATH` edits when DevEco Studio is installed.
- [ ] **Tests & Typecheck**: `pnpm run check` passes with meaningful unit/integration tests covering edge cases.
