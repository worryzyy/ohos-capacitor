import type { OhosWindowInfo, OhosWindowPlugin, PluginListenerHandle } from "./definitions.js";

export class OhosWindowWeb implements OhosWindowPlugin {
  private decorVisible = true;
  private fullScreen = false;
  async getWindowInfo(): Promise<OhosWindowInfo> {
    return {
      width: typeof window !== "undefined" ? window.innerWidth : 1280,
      height: typeof window !== "undefined" ? window.innerHeight : 800,
      deviceType: "web",
      is2in1: false,
      decorVisible: this.decorVisible,
      fullScreen: this.fullScreen,
      windowStatus: 0,
    };
  }
  async setTitle(options: { title: string }): Promise<void> {
    if (typeof document !== "undefined") document.title = options.title;
  }
  async setDecorVisible(options: { visible: boolean }): Promise<void> { this.decorVisible = options.visible; }
  async maximize(): Promise<void> {}
  async minimize(): Promise<void> {}
  async recover(): Promise<void> {}
  async resize(): Promise<void> {}
  async setFullScreen(options: { enabled: boolean }): Promise<void> { this.fullScreen = options.enabled; }
  async addListener(_eventName: "windowStateChange", _listenerFunc: (info: OhosWindowInfo) => void): Promise<PluginListenerHandle> {
    return { remove: async () => {} };
  }
  async removeAllListeners(): Promise<void> {}
}
