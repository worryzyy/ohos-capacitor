export enum Style {
  Dark = "DARK",
  Light = "LIGHT",
  Default = "DEFAULT",
}
export interface StatusBarInfo { visible: boolean; style: string; color?: string; overlays?: boolean; }

export interface StatusBarPlugin {
  setStyle(options: { style: Style | string }): Promise<void>;
  setBackgroundColor(options: { color: string }): Promise<void>;
  show(): Promise<void>;
  hide(): Promise<void>;
  getInfo(): Promise<StatusBarInfo>;
  setOverlaysWebView(options: { overlay: boolean }): Promise<void>;
}
