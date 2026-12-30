export interface OhosWindowInfo {
  width: number;
  height: number;
  deviceType: string;
  is2in1: boolean;
  decorVisible: boolean;
  fullScreen: boolean;
  windowStatus: number;
}
export interface PluginListenerHandle { remove: () => Promise<void>; }

export interface OhosWindowPlugin {
  getWindowInfo(): Promise<OhosWindowInfo>;
  setTitle(options: { title: string }): Promise<void>;
  setDecorVisible(options: { visible: boolean }): Promise<void>;
  maximize(): Promise<void>;
  minimize(): Promise<void>;
  recover(): Promise<void>;
  resize(options: { width: number; height: number }): Promise<void>;
  setFullScreen(options: { enabled: boolean }): Promise<void>;
  addListener(eventName: "windowStateChange", listenerFunc: (info: OhosWindowInfo) => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}
