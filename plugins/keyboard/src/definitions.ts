export interface KeyboardInfo { keyboardHeight: number; }
export interface PluginListenerHandle { remove: () => Promise<void>; }

export interface KeyboardPlugin {
  show(): Promise<void>;
  hide(): Promise<void>;
  setAccessoryBarVisible(options: { isVisible: boolean }): Promise<void>;
  setScroll(options: { isDisabled: boolean }): Promise<void>;
  setStyle(options: { style: "DARK" | "LIGHT" | "DEFAULT" }): Promise<void>;
  setResizeMode(options: { mode: "body" | "ionic" | "native" | "none" }): Promise<void>;
  getResizeMode(): Promise<{ mode: string }>;
  addListener(eventName: "keyboardWillShow" | "keyboardDidShow", listenerFunc: (info: KeyboardInfo) => void): Promise<PluginListenerHandle>;
  addListener(eventName: "keyboardWillHide" | "keyboardDidHide", listenerFunc: () => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}
