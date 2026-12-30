export interface ShowOptions { autoHide?: boolean; showDuration?: number; fadeInDuration?: number; fadeOutDuration?: number; }
export interface HideOptions { fadeOutDuration?: number; }

export interface SplashScreenPlugin {
  show(options?: ShowOptions): Promise<void>;
  hide(options?: HideOptions): Promise<void>;
}
