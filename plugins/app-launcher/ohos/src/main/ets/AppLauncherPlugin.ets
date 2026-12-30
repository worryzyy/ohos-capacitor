import { bundleManager, common } from '@kit.AbilityKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/app-launcher` plugin (drop-in replacement for `@capacitor/app-launcher`).
 */
export class AppLauncherPlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'AppLauncher',
      methods: [
        { name: 'canOpenUrl', rtype: 'promise' },
        { name: 'openUrl', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'canOpenUrl') {
      this.handleCanOpenUrl(call);
      return;
    }
    if (methodName === 'openUrl') {
      return this.handleOpenUrl(call);
    }
    call.unimplemented(`AppLauncher.${methodName} is not implemented on OpenHarmony`);
  }

  private handleCanOpenUrl(call: PluginCall): void {
    const url: string = (call.getString('url', '') ?? '').trim();
    if (url.length === 0) {
      call.reject('Must provide url', 'INVALID_ARGUMENT');
      return;
    }
    let canOpen: boolean = false;
    try {
      canOpen = bundleManager.canOpenLink(url);
    } catch (err) {
      Logger.warn('AppLauncherPlugin', `canOpenLink(${url}) warning: ${String(err)}`);
      canOpen = url.startsWith('http://') || url.startsWith('https://');
    }
    const res: Record<string, Object> = {};
    res['value'] = canOpen;
    call.resolve(res);
  }

  private async handleOpenUrl(call: PluginCall): Promise<void> {
    const url: string = (call.getString('url', '') ?? '').trim();
    if (url.length === 0) {
      call.reject('Must provide url', 'INVALID_ARGUMENT');
      return;
    }
    const uiCtx: common.UIAbilityContext | null = this.getUIAbilityContext();
    if (uiCtx === null) {
      call.reject('UIAbilityContext is unavailable', 'UNAVAILABLE');
      return;
    }
    try {
      await uiCtx.openLink(url, { appLinkingOnly: false });
      const res: Record<string, Object> = {};
      res['completed'] = true;
      call.resolve(res);
    } catch (err) {
      Logger.warn('AppLauncherPlugin', `openLink(${url}) failed: ${String(err)}`);
      const res: Record<string, Object> = {};
      res['completed'] = false;
      call.resolve(res);
    }
  }
}
