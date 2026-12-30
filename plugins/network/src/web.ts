import type { ConnectionStatus, NetworkPlugin, PluginListenerHandle } from "./definitions.js";

export class NetworkWeb implements NetworkPlugin {
  async getStatus(): Promise<ConnectionStatus> {
    const online = typeof navigator !== "undefined" ? navigator.onLine : true;
    return { connected: online, connectionType: online ? "unknown" : "none" };
  }
  async addListener(_eventName: "networkStatusChange", _listenerFunc: (status: ConnectionStatus) => void): Promise<PluginListenerHandle> {
    return { remove: async () => {} };
  }
  async removeAllListeners(): Promise<void> {}
}
