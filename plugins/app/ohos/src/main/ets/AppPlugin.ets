import { bundleManager, Want } from '@kit.AbilityKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/app` plugin (drop-in replacement for `@capacitor/app`).
 */
export class AppPlugin extends CapacitorPlugin {
  private isActive: boolean = true;

  getPluginHeader(): PluginHeader {
    return {
      name: 'App',
      methods: [
        { name: 'exitApp', rtype: 'promise' },
        { name: 'getInfo', rtype: 'promise' },
        { name: 'getState', rtype: 'promise' },
        { name: 'getLaunchUrl', rtype: 'promise' },
        { name: 'minimizeApp', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'exitApp') {
      return this.handleExitApp(call);
    }
    if (methodName === 'getInfo') {
      this.handleGetInfo(call);
      return;
    }
    if (methodName === 'getState') {
      call.resolve({ isActive: this.isActive });
      return;
    }
    if (methodName === 'getLaunchUrl') {
      const want: Want | null = this.bridge !== null ? this.bridge.getLaunchWant() : null;
      const url: string = want?.uri ?? '';
      if (url.length > 0) {
        call.resolve({ url });
      } else {
        call.resolve({});
      }
      return;
    }
    if (methodName === 'minimizeApp') {
      return this.handleMinimizeApp(call);
    }
    call.unimplemented(`App.${methodName} is not implemented on OpenHarmony`);
  }

  private async handleExitApp(call: PluginCall): Promise<void> {
    const uiCtx = this.getUIAbilityContext();
    if (uiCtx === null) {
      call.reject('UIAbilityContext is unavailable', 'UNAVAILABLE');
      return;
    }
    try {
      await uiCtx.terminateSelf();
      call.resolve();
    } catch (err) {
      Logger.error('AppPlugin', `terminateSelf failed: ${String(err)}`);
      call.reject(String(err), 'EXIT_FAILED');
    }
  }

  private async handleMinimizeApp(call: PluginCall): Promise<void> {
    const uiCtx = this.getUIAbilityContext();
    if (uiCtx === null) {
      call.reject('UIAbilityContext is unavailable', 'UNAVAILABLE');
      return;
    }
    try {
      await uiCtx.moveAbilityToBackground();
      call.resolve();
    } catch (err) {
      Logger.warn('AppPlugin', `moveAbilityToBackground failed: ${String(err)}`);
      call.reject(String(err), 'MINIMIZE_FAILED');
    }
  }

  private handleGetInfo(call: PluginCall): void {
    try {
      const flags: number = bundleManager.BundleFlag.GET_BUNDLE_INFO_DEFAULT;
      const info: bundleManager.BundleInfo = bundleManager.getBundleInfoForSelfSync(flags);
      call.resolve({
        name: this.bridge?.config.appName ?? info.name,
        id: info.name,
        build: String(info.versionCode),
        version: info.versionName
      });
    } catch (err) {
      Logger.error('AppPlugin', `getBundleInfoForSelfSync failed: ${String(err)}`);
      call.reject(String(err), 'INFO_FAILED');
    }
  }

  handleOnForeground(): void {
    this.isActive = true;
    this.notifyListeners('appStateChange', { isActive: true });
    this.notifyListeners('resume', {});
  }

  handleOnBackground(): void {
    this.isActive = false;
    this.notifyListeners('appStateChange', { isActive: false });
    this.notifyListeners('pause', {});
  }

  handleOnNewWant(want: Want): void {
    if (this.bridge !== null) {
      this.bridge.setLaunchWant(want);
    }
    if (want.uri && want.uri.length > 0) {
      this.notifyListeners('appUrlOpen', { url: want.uri }, true);
    }
  }

  handleOnBackPress(): boolean {
    if (this.hasListeners('backButton')) {
      this.notifyListeners('backButton', { canGoBack: false });
      return true;
    }
    return false;
  }
}
