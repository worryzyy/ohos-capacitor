/**
 * @ohos-capacitor/runtime — Pure ArkTS Capacitor 8 Core Runtime HAR
 */
export const OHOS_CAPACITOR_RUNTIME_VERSION: string = '0.1.0';

// Core
export { Logger } from './src/main/ets/core/Logger';
export { ErrorUtils } from './src/main/ets/core/ErrorUtils';
export { CapacitorConfig, RawCapacitorConfig, RawOhosConfig, RawServerConfig } from './src/main/ets/core/CapacitorConfig';
export { ParsedUrl, SecurityPolicy } from './src/main/ets/core/SecurityPolicy';

// Local Scheme Asset Server
export { MimeResolution, MimeTypes } from './src/main/ets/server/MimeTypes';
export { ByteRangeResult, RangeParser, RangeParseStatus } from './src/main/ets/server/RangeParser';
export { LocalSchemeHandler } from './src/main/ets/server/LocalSchemeHandler';

// Capacitor 8 Native Bridge
export {
  BridgeCallEnvelope,
  BridgeErrorPayload,
  BridgeEventEnvelope,
  BridgeHandshakePayload,
  BridgeReplyEnvelope,
  PluginHeader,
  PluginMethodHeader,
  PluginMethodReturnType
} from './src/main/ets/bridge/BridgeProtocol';
export { NativeBridgeScript } from './src/main/ets/bridge/NativeBridgeScript';
export { PluginCall, ReplySink } from './src/main/ets/bridge/PluginCall';
export { BridgePluginHandler, CapacitorBridge, SharedSystemBarsState } from './src/main/ets/bridge/CapacitorBridge';

// Plugin Host & Permissions
export { CapacitorPermissionState, PermissionManager } from './src/main/ets/plugin/PermissionManager';
export { CapacitorPlugin } from './src/main/ets/plugin/CapacitorPlugin';
export { PluginRegistry } from './src/main/ets/plugin/PluginRegistry';

// Built-in Capacitor 8 Core Plugins
export { CapacitorHttpPlugin } from './src/main/ets/plugins/CapacitorHttpPlugin';
export { CapacitorCookiesPlugin } from './src/main/ets/plugins/CapacitorCookiesPlugin';
export { MainWindowProvider, SystemBarsPlugin } from './src/main/ets/plugins/SystemBarsPlugin';
export { WebViewPlugin } from './src/main/ets/plugins/WebViewPlugin';
export { ConsolePlugin } from './src/main/ets/plugins/ConsolePlugin';

// Official HarmonyOS One-Multi Container & Native Embed
export { OrientationManager, OrientationRequestEntry } from './src/main/ets/onemulti/OrientationManager';
export { HorizontalBreakpoint, OneMultiController, SafeAreaInsetsVp, WindowSemanticState } from './src/main/ets/onemulti/OneMultiController';
export { NativeEmbedCreateParams, NativeEmbedFactory, NativeEmbedInstance, NativeEmbedRegistry } from './src/main/ets/onemulti/NativeEmbedRegistry';
export { NativeCardEmbedState, NativeVideoEmbedState, registerBuiltinNativeEmbeds } from './src/main/ets/onemulti/BuiltinNativeEmbeds';
export { CapacitorWebViewHooks } from './src/main/ets/onemulti/WebViewHooks';
export { CapacitorPreloadPool, PreloadedWebNodeController, PreloadWebParams } from './src/main/ets/onemulti/CapacitorPreload';
export { CapacitorHost } from './src/main/ets/onemulti/CapacitorHost';
export { CapacitorWebView } from './src/main/ets/onemulti/CapacitorWebView';
