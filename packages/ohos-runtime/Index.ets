/**
 * @ohos-capacitor/runtime — Pure ArkTS Capacitor 8 Core Runtime HAR
 */
export const OHOS_CAPACITOR_RUNTIME_VERSION: string = '0.1.0';

export { Logger } from './src/main/ets/core/Logger';
export { CapacitorConfig, RawCapacitorConfig, RawOhosConfig, RawServerConfig } from './src/main/ets/core/CapacitorConfig';
export { ParsedUrl, SecurityPolicy } from './src/main/ets/core/SecurityPolicy';

export { MimeResolution, MimeTypes } from './src/main/ets/server/MimeTypes';
export { ByteRangeResult, RangeParser, RangeParseStatus } from './src/main/ets/server/RangeParser';
export { LocalSchemeHandler } from './src/main/ets/server/LocalSchemeHandler';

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
export { BridgePluginHandler, CapacitorBridge } from './src/main/ets/bridge/CapacitorBridge';
