export enum Style {
  Dark = "DARK",
  Light = "LIGHT",
  Default = "DEFAULT",
}

export enum Animation {
  None = "NONE",
  Slide = "SLIDE",
  Fade = "FADE",
}

export interface StyleOptions {
  style: Style | string;
}

export interface BackgroundColorOptions {
  color: string;
}

export interface AnimationOptions {
  animation?: Animation | string;
}

export interface SetOverlaysWebViewOptions {
  overlay: boolean;
}

export interface StatusBarInfo {
  visible: boolean;
  style: string;
  color?: string;
  overlays?: boolean;
}

export interface StatusBarPlugin {
  /** Set the current style of the status bar (DARK / LIGHT / DEFAULT). */
  setStyle(options: StyleOptions): Promise<void>;
  /** Set the background color of the status bar (#RRGGBB or #AARRGGBB). */
  setBackgroundColor(options: BackgroundColorOptions): Promise<void>;
  /** Show the status bar. */
  show(options?: AnimationOptions): Promise<void>;
  /** Hide the status bar. */
  hide(options?: AnimationOptions): Promise<void>;
  /** Get info about the current state of the status bar. */
  getInfo(): Promise<StatusBarInfo>;
  /** Set whether or not the status bar should overlay the webview. */
  setOverlaysWebView(options: SetOverlaysWebViewOptions): Promise<void>;
}
