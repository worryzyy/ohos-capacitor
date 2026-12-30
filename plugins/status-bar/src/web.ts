import type { StatusBarInfo, StatusBarPlugin } from "./definitions.js";

export class StatusBarWeb implements StatusBarPlugin {
  private visible = true;
  private style = "DEFAULT";
  private color = "#00000000";
  private overlays = false;
  async setStyle(options: { style: string }): Promise<void> { this.style = options.style; }
  async setBackgroundColor(options: { color: string }): Promise<void> { this.color = options.color; }
  async show(): Promise<void> { this.visible = true; }
  async hide(): Promise<void> { this.visible = false; }
  async getInfo(): Promise<StatusBarInfo> {
    return { visible: this.visible, style: this.style, color: this.color, overlays: this.overlays };
  }
  async setOverlaysWebView(options: { overlay: boolean }): Promise<void> { this.overlays = options.overlay; }
}
