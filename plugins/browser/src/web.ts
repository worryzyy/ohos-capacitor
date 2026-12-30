import type { BrowserPlugin, OpenOptions, PluginListenerHandle } from "./definitions.js";

export class BrowserWeb implements BrowserPlugin {
  async open(options: OpenOptions): Promise<void> {
    if (typeof window !== "undefined") {
      window.open(options.url, options.windowName ?? "_blank", "noopener,noreferrer");
    }
  }
  async close(): Promise<void> {}
  async addListener(_eventName: "browserFinished" | "browserPageLoaded", _listenerFunc: () => void): Promise<PluginListenerHandle> {
    return { remove: async () => {} };
  }
  async removeAllListeners(): Promise<void> {}
}
