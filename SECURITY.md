# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `0.1.x` | Yes |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately via:
- **GitHub Security Advisories**: https://github.com/worryzyy/ohos-capacitor/security/advisories/new

Include as much of the following as possible:
- Affected package(s) (`@ohos-capacitor/runtime`, `@ohos-capacitor/cli`, or specific plugin) and version
- Minimal reproduction steps or proof-of-concept
- Potential impact and suggested mitigation (if known)

We aim to acknowledge reports within **3 business days** and provide a remediation plan or coordinated disclosure timeline within **7 business days**.

## Security Architecture Overview

`ohos-capacitor` implements defense-in-depth across the ArkTS runtime, plugins, and developer CLI:

1. **Origin & Asset Isolation (`LocalSchemeHandler`)**:
   - Serves bundled `rawfile` and sandbox assets over a custom ArkWeb scheme (`capacitor://localhost` by default) with canonical path containment checks preventing directory traversal (`..`, URL-encoded escapes, symlink escapes).
   - Enforces origin checks on subresource and bridge requests.
2. **Authenticated JS-to-Native Bridge (`CapacitorBridge`)**:
   - Establishes a dedicated `WebMessagePort` channel guarded by a per-session 128-bit cryptographic nonce generated via `@kit.CryptoArchitectureKit`.
   - Restricts ArkWeb sensitive permission requests (camera, microphone, geolocation) strictly to the application's own trusted origin.
3. **Config Secret Redaction (`@ohos-capacitor/cli`)**:
   - Strips signing credentials, API keys, tokens, passwords, and URL credentials before writing `capacitor.config.json` into packaged `rawfile` assets.
4. **Signing Material Isolation (`ohos-cap sign` / `build`)**:
   - Stores keystore and key passwords outside `ohos/build-profile.json5` in gitignored `ohos/.signing/*.credentials.json` (`0600` permissions) and writes `${OHOS_SIGN_*}` placeholders into `build-profile.json5`.
   - Refuses to produce silently unsigned `.app` release bundles when placeholder passwords are unresolved unless `--allow-unsigned` is explicitly passed.
5. **OTA Integrity & Anti-Downgrade (`@ohos-capacitor/live-update`)**:
   - Enforces SHA-256 verification on downloaded bundles and supports asymmetric public-key signature verification over the canonical `{"version","sha256"}` payload to prevent bundle tampering and version-downgrade replay attacks.
   - Rejects unsafe version identifiers (`.`, `..`, path separators) and verifies extraction paths remain inside `ota_bundles`.
6. **Local Studio Workbench (`ohos-cap studio`)**:
   - Binds exclusively to `127.0.0.1`, validates `Host` and `Origin` headers, and requires a per-session CSRF token for mutating API endpoints.
7. **Supply Chain & Build Hygiene**:
   - GitHub Actions workflows pin third-party actions to full commit SHAs and run npm provenance (`--provenance`) on release tags.
   - Automated `release:check` audits packed tarballs to verify zero `workspace:*` leaks and zero local build/signing artifact leaks.
