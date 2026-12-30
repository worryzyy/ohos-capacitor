import type { KeyboardInfo, KeyboardPlugin, PluginListenerHandle } from "./definitions.js";

export class KeyboardWeb implements KeyboardPlugin {
  async show(): Promise<void> {}
  async hide(): Promise<void> {}
  async setAccessoryBarVisible(): Promise<void> {}
  async setScroll(): Promise<void> {}
  async setStyle(): Promise<void> {}
  async setResizeMode(): Promise<void> {}
  async getResizeMode(): Promise<{ mode: string }> { return { mode: "body" }; }
  async addListener(eventName: "keyboardWillShow" | "keyboardDidShow", listenerFunc: (info: KeyboardInfo) => void): Promise<PluginListenerHandle>;
  async addListener(eventName: "keyboardWillHide" | "keyboardDidHide", listenerFunc: () => void): Promise<PluginListenerHandle>;
  async addListener(_eventName: string, _listenerFunc: (...args: never[]) => void): Promise<PluginListenerHandle> {
    return { remove: async () => {} };
  }
  async removeAllListeners(): Promise<void> {}
}
