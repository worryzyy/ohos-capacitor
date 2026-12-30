export interface OpenOptions {
  /** The URL to open in the browser (must be http:// or https://) */
  url: string;
  /** Web target window name (e.g. _blank, _self) */
  windowName?: string;
  /** Hex color string for the browser toolbar */
  toolbarColor?: string;
  /** Presentation style on mobile ('fullscreen' | 'popover') */
  presentationStyle?: "fullscreen" | "popover";
  /** Optional width for popover / 2in1 window */
  width?: number;
  /** Optional height for popover / 2in1 window */
  height?: number;
}

export interface PluginListenerHandle {
  remove: () => Promise<void>;
}

export interface BrowserPlugin {
  /** Open a web page with the system browser and emit browserPageLoaded / browserFinished lifecycle events. */
  open(options: OpenOptions): Promise<void>;
  /** Close an active browser session if supported. */
  close(): Promise<void>;
  /** Listen for browserFinished or browserPageLoaded events. */
  addListener(
    eventName: "browserFinished" | "browserPageLoaded",
    listenerFunc: () => void,
  ): Promise<PluginListenerHandle>;
  /** Remove all listeners for this plugin. */
  removeAllListeners(): Promise<void>;
}
