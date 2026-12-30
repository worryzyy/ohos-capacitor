import type { HapticsPlugin, ImpactOptions, NotificationOptions, VibrateOptions } from "./definitions.js";

export class HapticsWeb implements HapticsPlugin {
  private pulse(ms: number): void {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(ms);
    }
  }
  async impact(options?: ImpactOptions): Promise<void> {
    this.pulse(options?.style === "LIGHT" ? 15 : 30);
  }
  async notification(_options?: NotificationOptions): Promise<void> { this.pulse(35); }
  async vibrate(options?: VibrateOptions): Promise<void> { this.pulse(options?.duration ?? 300); }
  async selectionStart(): Promise<void> { this.pulse(10); }
  async selectionChanged(): Promise<void> { this.pulse(10); }
  async selectionEnd(): Promise<void> {}
}
