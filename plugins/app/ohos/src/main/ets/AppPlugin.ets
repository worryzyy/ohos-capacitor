import { bundleManager, Want } from '@kit.AbilityKit';
import { i18n } from '@kit.LocalizationKit';
import { CapacitorPlugin, ErrorUtils, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/app` plugin (drop-in replacement for `@capacitor/app`).
 */
export class AppPlugin extends CapacitorPlugin {
  private isActive: boolean = true;
  private backButtonHandlerEnabled: boolean = true;

  getPluginHeader(): PluginHeader {
    return {
      name: 'App',
      methods: [
        { name: 'exitApp', rtype: 'promise' },
        { name: 'getInfo', rtype: 'promise' },
        { name: 'getState', rtype: 'promise' },
        { name: 'getLaunchUrl', rtype: 'promise' },
        { name: 'minimizeApp', rtype: 'promise' },
        { name: 'toggleBackButtonHandler', rtype: 'promise' },
        { name: 'getAppLanguage', rtype: 'promise' }
      ]
    };
  }

  protected load(): void {
    // Emit retained appUrlOpen on cold start when launched via a deep-link Want URI
    const want: Want | null = this.bridge !== null ? this.bridge.getLaunchWant() : null;
    if (want !== null && want.uri !== undefined && want.uri.length > 0) {
      const ev: Record<string, Object> = {};
      ev['url'] = want.uri;
      this.notifyListeners('appUrlOpen', ev, true);
    }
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
    if (methodName === 'toggleBackButtonHandler') {
      const enabled: boolean = call.getBoolean('enabled', true) ?? true;
      this.backButtonHandlerEnabled = enabled;
      call.resolve();
      return;
    }
    if (methodName === 'getAppLanguage') {
      this.handleGetAppLanguage(call);
      return;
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
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.error('AppPlugin', `terminateSelf failed: ${msg}`);
      call.reject(msg, 'EXIT_FAILED');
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
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('AppPlugin', `moveAbilityToBackground failed: ${msg}`);
      call.reject(msg, 'MINIMIZE_FAILED');
    }
  }

  private handleGetAppLanguage(call: PluginCall): void {
    try {
      let lang: string = '';
      try {
        lang = i18n.System.getAppPreferredLanguage();
      } catch {
        lang = '';
      }
      if (!lang || lang.length === 0) {
        lang = i18n.System.getSystemLanguage() || 'en-US';
      }
      const res: Record<string, Object> = {};
      res['value'] = lang;
      call.resolve(res);
    } catch (err) {
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('AppPlugin', `getAppLanguage failed: ${msg}`);
      call.reject(msg, 'LANGUAGE_FAILED');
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
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.error('AppPlugin', `getBundleInfoForSelfSync failed: ${msg}`);
      call.reject(msg, 'INFO_FAILED');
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
    if (this.backButtonHandlerEnabled && this.hasListeners('backButton')) {
      const ev: Record<string, Object> = {};
      ev['canGoBack'] = this.bridge !== null ? this.bridge.canGoBack() : false;
      this.notifyListeners('backButton', ev);
      return true;
    }
    return false;
  }
}
