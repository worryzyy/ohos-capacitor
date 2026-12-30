import { CapacitorPlugin, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/splash-screen` plugin (drop-in replacement for `@capacitor/splash-screen`).
 * Drives the native ArkUI splash overlay in `CapacitorWebView` via `bridge.setSplashVisible()`.
 */
export class SplashScreenPlugin extends CapacitorPlugin {
  private visible: boolean = false;
  private autoHideTimerId: number | null = null;

  getPluginHeader(): PluginHeader {
    return {
      name: 'SplashScreen',
      methods: [
        { name: 'show', rtype: 'promise' },
        { name: 'hide', rtype: 'promise' }
      ]
    };
  }

  private applyVisibility(visible: boolean): void {
    this.visible = visible;
    this.bridge?.setSplashVisible(visible);
    const ev: Record<string, Object> = {};
    ev['visible'] = visible;
    this.bridge?.triggerWindowJSEvent('ohosSplashScreenChange', ev);
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void {
    if (methodName === 'show') {
      const autoHide: boolean = call.getBoolean('autoHide', true) ?? true;
      const rawDuration: number = call.getDouble('showDuration', 3000) ?? 3000;
      const showDuration: number = Math.max(0, Math.min(30000, Math.floor(rawDuration)));
      this.clearTimer();
      this.applyVisibility(true);
      if (autoHide) {
        this.autoHideTimerId = setTimeout(() => {
          this.autoHideTimerId = null;
          this.applyVisibility(false);
        }, showDuration);
      }
      call.resolve();
      return;
    }

    if (methodName === 'hide') {
      this.clearTimer();
      this.applyVisibility(false);
      call.resolve();
      return;
    }

    call.unimplemented(`SplashScreen.${methodName} is not implemented on OpenHarmony`);
  }

  private clearTimer(): void {
    if (this.autoHideTimerId !== null) {
      clearTimeout(this.autoHideTimerId);
      this.autoHideTimerId = null;
    }
  }

  onDestroy(): void {
    this.clearTimer();
    if (this.visible) {
      this.visible = false;
      this.bridge?.setSplashVisible(false);
    }
    super.onDestroy();
  }
}
