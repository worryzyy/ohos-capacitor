import { CapacitorPlugin, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/splash-screen` plugin (1:1 Capacitor v8 `@capacitor/splash-screen` parity).
 *
 * Consumes `autoHide`, `showDuration`, `fadeInDuration`, and `fadeOutDuration`, driving the native
 * ArkUI splash overlay in `CapacitorWebView` via `bridge.setSplashVisible()`.
 */
export class SplashScreenPlugin extends CapacitorPlugin {
  private visible: boolean = false;
  private autoHideTimerId: number | null = null;
  private fadeOutTimerId: number | null = null;

  getPluginHeader(): PluginHeader {
    return {
      name: 'SplashScreen',
      methods: [
        { name: 'show', rtype: 'promise' },
        { name: 'hide', rtype: 'promise' }
      ]
    };
  }

  protected load(): void {
    const cfg: Record<string, Object> = this.getConfig();
    const rawAutoHide: Object | undefined = cfg['launchAutoHide'];
    const launchAutoHide: boolean = typeof rawAutoHide === 'boolean' ? rawAutoHide : true;
    const rawDuration: Object | undefined = cfg['launchShowDuration'];
    const launchShowDuration: number = typeof rawDuration === 'number' && !isNaN(rawDuration)
      ? Math.max(0, Math.min(30000, Math.floor(rawDuration)))
      : 0;
    const rawFadeOut: Object | undefined = cfg['launchFadeOutDuration'] ?? cfg['fadeOutDuration'];
    const launchFadeOutDuration: number = typeof rawFadeOut === 'number' && !isNaN(rawFadeOut)
      ? Math.max(0, Math.min(5000, Math.floor(rawFadeOut)))
      : 200;

    if (!launchAutoHide || launchShowDuration > 0) {
      this.clearTimers();
      this.applyVisibility(true, 0, launchFadeOutDuration);
      if (launchAutoHide && launchShowDuration > 0) {
        this.autoHideTimerId = setTimeout(() => {
          this.autoHideTimerId = null;
          this.applyVisibility(false, 0, launchFadeOutDuration);
        }, launchShowDuration);
      }
    }
  }

  private applyVisibility(visible: boolean, fadeInDuration: number, fadeOutDuration: number): void {
    this.visible = visible;
    this.bridge?.setSplashVisible(visible);
    const ev: Record<string, Object> = {};
    ev['visible'] = visible;
    ev['fadeInDuration'] = fadeInDuration;
    ev['fadeOutDuration'] = fadeOutDuration;
    this.bridge?.triggerWindowJSEvent('ohosSplashScreenChange', ev);
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void {
    if (methodName === 'show') {
      const autoHide: boolean = call.getBoolean('autoHide', false) ?? false;
      const rawDuration: number = call.getDouble('showDuration', 3000) ?? 3000;
      const showDuration: number = Math.max(0, Math.min(30000, Math.floor(rawDuration)));
      const fadeInDuration: number = Math.max(0, Math.min(5000, Math.floor(call.getDouble('fadeInDuration', 200) ?? 200)));
      const fadeOutDuration: number = Math.max(0, Math.min(5000, Math.floor(call.getDouble('fadeOutDuration', 200) ?? 200)));

      this.clearTimers();
      this.applyVisibility(true, fadeInDuration, fadeOutDuration);
      if (autoHide) {
        this.autoHideTimerId = setTimeout(() => {
          this.autoHideTimerId = null;
          this.applyVisibility(false, 0, fadeOutDuration);
        }, showDuration);
      }
      call.resolve();
      return;
    }

    if (methodName === 'hide') {
      const fadeOutDuration: number = Math.max(0, Math.min(5000, Math.floor(call.getDouble('fadeOutDuration', 200) ?? 200)));
      this.clearTimers();
      this.applyVisibility(false, 0, fadeOutDuration);
      call.resolve();
      return;
    }

    call.unimplemented(`SplashScreen.${methodName} is not implemented on OpenHarmony`);
  }

  private clearTimers(): void {
    if (this.autoHideTimerId !== null) {
      clearTimeout(this.autoHideTimerId);
      this.autoHideTimerId = null;
    }
    if (this.fadeOutTimerId !== null) {
      clearTimeout(this.fadeOutTimerId);
      this.fadeOutTimerId = null;
    }
  }

  onDestroy(): void {
    this.clearTimers();
    if (this.visible) {
      this.visible = false;
      this.bridge?.setSplashVisible(false);
    }
    super.onDestroy();
  }
}
