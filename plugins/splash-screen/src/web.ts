import type { HideOptions, ShowOptions, SplashScreenPlugin } from "./definitions.js";

export class SplashScreenWeb implements SplashScreenPlugin {
  async show(_options?: ShowOptions): Promise<void> {}
  async hide(_options?: HideOptions): Promise<void> {}
}
