export type ConnectionType = "wifi" | "cellular" | "none" | "unknown";
export interface ConnectionStatus { connected: boolean; connectionType: ConnectionType; }
export interface PluginListenerHandle { remove: () => Promise<void>; }

export interface NetworkPlugin {
  getStatus(): Promise<ConnectionStatus>;
  addListener(eventName: "networkStatusChange", listenerFunc: (status: ConnectionStatus) => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}
