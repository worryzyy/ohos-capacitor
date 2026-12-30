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
      const state: Record<string, Object> = {};
      state['isActive'] = this.isActive;
      call.resolve(state);
      return;
    }
    if (methodName === 'getLaunchUrl') {
      const want: Want | null = this.bridge !== null ? this.bridge.getLaunchWant() : null;
      const url: string = want?.uri ?? '';
      const res: Record<string, Object> = {};
      if (url.length > 0) {
        res['url'] = url;
      }
      call.resolve(res);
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
      const res: Record<string, Object> = {};
      res['name'] = this.bridge?.config.appName ?? info.name;
      res['id'] = info.name;
      res['build'] = String(info.versionCode);
      res['version'] = info.versionName;
      call.resolve(res);
    } catch (err) {
      Logger.error('AppPlugin', `getBundleInfoForSelfSync failed: ${String(err)}`);
      call.reject(String(err), 'INFO_FAILED');
    }
  }

  handleOnForeground(): void {
    this.isActive = true;
    const ev: Record<string, Object> = {};
    ev['isActive'] = true;
    this.notifyListeners('appStateChange', ev);
    this.notifyListeners('resume', {});
  }

  handleOnBackground(): void {
    this.isActive = false;
    const ev: Record<string, Object> = {};
    ev['isActive'] = false;
    this.notifyListeners('appStateChange', ev);
    this.notifyListeners('pause', {});
  }

  handleOnNewWant(want: Want): void {
    if (this.bridge !== null) {
      this.bridge.setLaunchWant(want);
    }
    if (want.uri && want.uri.length > 0) {
      const ev: Record<string, Object> = {};
      ev['url'] = want.uri;
      this.notifyListeners('appUrlOpen', ev, true);
    }
  }

  handleOnRestoredResult(pluginId: string, methodName: string, data: Record<string, Object>, success: boolean): void {
    const ev: Record<string, Object> = {};
    ev['pluginId'] = pluginId;
    ev['methodName'] = methodName;
    ev['data'] = data;
    ev['success'] = success;
    this.notifyListeners('appRestoredResult', ev, true);
  }

  handleOnBackPress(): boolean {
    if (this.hasListeners('backButton')) {
      const ev: Record<string, Object> = {};
      ev['canGoBack'] = this.bridge !== null ? this.bridge.canGoBack() : false;
      this.notifyListeners('backButton', ev);
      return true;
    }
    return false;
  }
}
