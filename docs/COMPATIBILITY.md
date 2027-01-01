# OpenHarmony / HarmonyOS API & Plugin Compatibility Matrix

## Runtime & SDK Support

| Target Environment | Compatible SDK | Target SDK | Status |
| --- | --- | --- | --- |
| **HarmonyOS 7.0.0 / OpenHarmony API 26** | `5.0.0(12)`+ | `7.0.0(26)` | **Live-verified on `NaviTap_API26` emulator** (28 Hvigor modules, Ionic 8 Vue 3 & React 18 `.hap`) |
| **OpenHarmony 6.0 / API 20** | `5.0.0(12)` | `6.0.0(20)` | Supported (default template target) |
| **OpenHarmony 5.0–5.1 / API 12–17** | `5.0.0(12)` | `5.0.5(17)` | Supported (all core ArkWeb `WebSchemeHandler`, `WebMessagePort`, `cryptoFramework`, `fileIo`, `preferences`, `window` APIs introduced in API 12) |

> **2in1 PC Notes**: APIs such as `setWindowSystemBarEnable` (`StatusBar`) and `setPreferredOrientation` (`ScreenOrientation`) are gracefully guarded for `2in1` desktop windows where window chrome is managed by the OS window manager.

## Complete 31-Plugin Matrix (5 Built-in + 26 Official Pure ArkTS)

### Built-in Core Plugins (`@ohos-capacitor/runtime`)

| Plugin | JS Name | HarmonyOS Kit / Mechanism | Min API | Phone | Foldable | Tablet | 2in1 PC |
| --- | --- | --- | :---: | :---: | :---: | :---: | :---: |
| HTTP | `CapacitorHttp` | `@kit.NetworkKit` (`http`) + cleartext/SSRF guard | 12 | ✅ | ✅ | ✅ | ✅ |
| Cookies | `CapacitorCookies` | `@kit.ArkWeb` (`WebCookieManager`) | 12 | ✅ | ✅ | ✅ | ✅ |
| SystemBars | `SystemBars` | `@kit.ArkUI` (`window` avoid areas + `TYPE_CUTOUT`) | 12 | ✅ | ✅ | ✅ | ⚠️ |
| WebView | `WebView` | `LocalSchemeHandler` sandbox base path switching | 12 | ✅ | ✅ | ✅ | ✅ |
| Console | `Console` | `@kit.PerformanceAnalysisKit` (`hilog`) | 12 | ✅ | ✅ | ✅ | ✅ |

### Official Pure ArkTS Plugin HARs (`plugins/*`)

| Package (`@ohos-capacitor/*`) | Drop-in Replaces | HarmonyOS Kit | Extra Permissions | Min API | Verified |
| --- | --- | --- | --- | :---: | :---: |
| `app` | `@capacitor/app` | `@kit.AbilityKit` (`bundleManager`, `UIAbilityContext`) | None | 12 | ✅ Live |
| `device` | `@capacitor/device` | `@kit.BasicServicesKit` (`deviceInfo`, `batteryInfo`), `@kit.LocalizationKit` | None | 12 | ✅ Live |
| `preferences` | `@capacitor/preferences` | `@kit.ArkData` (`preferences`) | None | 12 | ✅ Live |
| `filesystem` | `@capacitor/filesystem` | `@kit.CoreFileKit` (`fileIo`) + sandbox path guard | None | 12 | ✅ Live |
| `network` | `@capacitor/network` | `@kit.NetworkKit` (`connection`) | `GET_NETWORK_INFO` | 12 | ✅ Live |
| `keyboard` | `@capacitor/keyboard` | `@kit.ArkUI` (`window` keyboardHeightChange) + `@kit.IMEKit` | None | 12 | ✅ Live |
| `status-bar` | `@capacitor/status-bar` | `@kit.ArkUI` (`window.setWindowSystemBarProperties`) | None | 12 | ✅ Live |
| `splash-screen` | `@capacitor/splash-screen` | Native ArkUI overlay in `CapacitorWebView` | None | 12 | ✅ Live |
| `ohos-window` | *(HarmonyOS 2in1 PC)* | `@kit.ArkUI` (`window` title, maximize, minimize, recover, resize) | None | 12 | ✅ Live |
| `clipboard` | `@capacitor/clipboard` | `@kit.BasicServicesKit` (`pasteboard`) | Write: none. Read (API 12+): restricted ACL `ohos.permission.READ_PASTEBOARD` (must be requested in Huawei AGC & declared manually; NOT auto-merged) | 12 | ✅ API 26 |
| `haptics` | `@capacitor/haptics` | `@kit.SensorServiceKit` (`vibrator`) | `VIBRATE` | 12 | ✅ API 26 |
| `browser` | `@capacitor/browser` | `@kit.AbilityKit` (`startAbility` VIEW_DATA) | None | 12 | ✅ API 26 |
| `share` | `@capacitor/share` | `@kit.ShareKit` (`systemShare`) | None | 12 | ✅ API 26 |
| `geolocation` | `@capacitor/geolocation` | `@kit.LocationKit` (`geoLocationManager`) | `APPROXIMATELY_LOCATION`, `LOCATION` | 12 | ✅ API 26 |
| `camera` | `@capacitor/camera` | `@kit.CameraKit` (`cameraPicker`) + `@kit.MediaLibraryKit` (`PhotoViewPicker`) | **Zero permission** | 12 | ✅ API 26 |
| `dialog` | `@capacitor/dialog` | `@kit.ArkUI` (`promptAction.showDialog`) | None | 12 | ✅ API 26 |
| `toast` | `@capacitor/toast` | `@kit.ArkUI` (`promptAction.showToast`) | None | 12 | ✅ API 26 |
| `action-sheet` | `@capacitor/action-sheet` | `@kit.ArkUI` (`promptAction.showActionMenu`) | None | 12 | ✅ API 26 |
| `screen-orientation` | `@capacitor/screen-orientation` | `@kit.ArkUI` (`display`, `window.setPreferredOrientation`) | None | 12 | ✅ API 26 |
| `privacy-screen` | `@capacitor-community/privacy-screen` | `@kit.ArkUI` (`window.setWindowPrivacyMode`) | `PRIVACY_WINDOW` | 12 | ✅ API 26 |
| `app-launcher` | `@capacitor/app-launcher` | `@kit.AbilityKit` (`bundleManager.canOpenLink`, `openLink`) | None | 12 | ✅ API 26 |
| `local-notifications` | `@capacitor/local-notifications` | `@kit.NotificationKit` + `@kit.BackgroundTasksKit` (`reminderAgentManager`) | User prompt + `PUBLISH_AGENT_REMINDER` (scheduled reminders require Huawei AGC agent-reminder capability approval) | 12 | ✅ API 26 |
| `push-notifications` | `@capacitor/push-notifications` | `@kit.PushKit` (`pushService.getToken`, `receiveMessage`) | `INTERNET` | 12 | ✅ API 26 |
| `barcode-scanner` | `@capacitor/barcode-scanner` | `@kit.ScanKit` (`scanBarcode.startScanForResult`) | **Zero permission** | 12 | ✅ API 26 |
| `file-transfer` | `@capacitor/file-transfer` | `@kit.NetworkKit` (`http`) + `@kit.CoreFileKit` (`fileIo`) | `INTERNET` | 12 | ✅ API 26 |
| `live-update` | *(First-party HarmonyOS OTA)* | `@kit.NetworkKit` + `@kit.CryptoArchitectureKit` (SHA-256) + `@kit.ArkData` + `LocalSchemeHandler` | `INTERNET` | 12 | ✅ API 26 |
