import type {
  AppInfo,
  AppLaunchUrl,
  AppPlugin,
  AppState,
  BackButtonListenerEvent,
  PluginListenerHandle,
  RestoredListenerEvent,
  URLOpenListenerEvent,
} from "./definitions.js";

export class AppWeb implements AppPlugin {
  async exitApp(): Promise<void> {}
  async getInfo(): Promise<AppInfo> {
    return { name: "web", id: "web", build: "0", version: "0.0.0" };
  }
  async getState(): Promise<AppState> {
    return { isActive: typeof document === "undefined" ? true : !document.hidden };
  }
  async getLaunchUrl(): Promise<AppLaunchUrl> {
    return { url: typeof location === "undefined" ? undefined : location.href };
  }
  async minimizeApp(): Promise<void> {}
  async toggleBackButtonHandler(_options: { enabled: boolean }): Promise<void> {}
  async getAppLanguage(): Promise<{ value: string }> {
    return { value: typeof navigator !== "undefined" ? navigator.language : "en-US" };
  }
  async addListener(eventName: "appStateChange", listenerFunc: (state: AppState) => void): Promise<PluginListenerHandle>;
  async addListener(eventName: "appUrlOpen", listenerFunc: (event: URLOpenListenerEvent) => void): Promise<PluginListenerHandle>;
  async addListener(eventName: "appRestoredResult", listenerFunc: (event: RestoredListenerEvent) => void): Promise<PluginListenerHandle>;
  async addListener(eventName: "backButton", listenerFunc: (event: BackButtonListenerEvent) => void): Promise<PluginListenerHandle>;
  async addListener(eventName: "pause" | "resume", listenerFunc: () => void): Promise<PluginListenerHandle>;
  async addListener(_eventName: string, _listenerFunc: (...args: never[]) => void): Promise<PluginListenerHandle> {
    return { remove: async () => {} };
  }
  async removeAllListeners(): Promise<void> {}
}
