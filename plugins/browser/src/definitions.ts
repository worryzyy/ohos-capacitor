export interface OpenOptions { url: string; windowName?: string; toolbarColor?: string; }
export interface PluginListenerHandle { remove: () => Promise<void>; }
export interface BrowserPlugin {
  open(options: OpenOptions): Promise<void>;
  close(): Promise<void>;
  addListener(eventName: "browserFinished" | "browserPageLoaded", listenerFunc: () => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}
