/**
 * Capacitor 8 strongly-typed ArkTS wire protocol definitions.
 * All native <-> JS traffic uses JSON over origin-bound WebMessagePort (zero JS eval injection).
 */

export type PluginMethodReturnType = 'promise' | 'callback' | 'none';

export interface PluginMethodHeader {
  name: string;
  rtype: PluginMethodReturnType;
}

export interface PluginHeader {
  name: string;
  methods: Array<PluginMethodHeader>;
}

export interface BridgeCallEnvelope {
  type?: string;
  callbackId: string;
  pluginId: string;
  methodName: string;
  options?: Record<string, Object>;
}

export interface BridgeErrorPayload {
  message: string;
  code?: string;
  data?: Record<string, Object>;
}

export interface BridgeReplyEnvelope {
  type: 'reply';
  callbackId: string;
  pluginId: string;
  methodName: string;
  success: boolean;
  save?: boolean;
  data?: Record<string, Object | null>;
  error?: BridgeErrorPayload;
}

export interface BridgeEventEnvelope {
  type: 'event';
  target: 'window' | 'document' | 'plugin';
  eventName: string;
  pluginId?: string;
  data?: Record<string, Object | null>;
}

export interface BridgeHandshakePayload {
  localUrl: string;
  serverUrl: string;
  authorizedOrigins: Array<string>;
  portHandshakeToken: string;
  platform: string;
  isLoggingEnabled: boolean;
  httpPatched?: boolean;
  pluginHeaders: Array<PluginHeader>;
}
