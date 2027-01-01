import { window } from '@kit.ArkUI';
import { ErrorUtils, CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/privacy-screen` plugin (anti-screenshot & anti-screen-recording).
 * Uses HarmonyOS native `window.setWindowPrivacyMode(true/false)`.
 */
export class PrivacyScreenPlugin extends CapacitorPlugin {
  private enabled: boolean = false;

  getPluginHeader(): PluginHeader {
    return {
      name: 'PrivacyScreen',
      methods: [
        { name: 'enable', rtype: 'promise' },
        { name: 'disable', rtype: 'promise' },
        { name: 'isEnabled', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'enable') {
      return this.setPrivacyMode(true, call);
    }
    if (methodName === 'disable') {
      return this.setPrivacyMode(false, call);
    }
    if (methodName === 'isEnabled') {
      const res: Record<string, Object> = {};
      res['enabled'] = this.enabled;
      res['value'] = this.enabled;
      call.resolve(res);
      return;
    }
    call.unimplemented(`PrivacyScreen.${methodName} is not implemented on OpenHarmony`);
  }

  private async setPrivacyMode(isPrivacy: boolean, call: PluginCall): Promise<void> {
    const win: window.Window | null = this.bridge !== null ? this.bridge.getMainWindow() : null;
    if (win === null) {
      call.reject('Main window is unavailable', 'UNAVAILABLE');
      return;
    }
    try {
      await win.setWindowPrivacyMode(isPrivacy);
      this.enabled = isPrivacy;
      const res: Record<string, Object> = {};
      res['success'] = true;
      call.resolve(res);
    } catch (err) {
      Logger.warn('PrivacyScreenPlugin', `setWindowPrivacyMode(${isPrivacy}) failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'PRIVACY_MODE_FAILED');
    }
  }
}
