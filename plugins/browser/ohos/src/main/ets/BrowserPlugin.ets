import { Want } from '@kit.AbilityKit';
import { CapacitorPlugin, Logger, ParsedUrl, PluginCall, PluginHeader, SecurityPolicy } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/browser` plugin (drop-in replacement for `@capacitor/browser`).
 * Strictly validates URLs with `SecurityPolicy.parseUrl()` allowing only `http://` and `https://` with valid host.
 */
export class BrowserPlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'Browser',
      methods: [
        { name: 'open', rtype: 'promise' },
        { name: 'close', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'open') {
      return this.handleOpen(call);
    }
    if (methodName === 'close') {
      call.resolve();
      return;
    }
    call.unimplemented(`Browser.${methodName} is not implemented on OpenHarmony`);
  }

  private async handleOpen(call: PluginCall): Promise<void> {
    const rawUrl: string | undefined = call.getString('url');
    const trimmed: string = rawUrl !== undefined ? rawUrl.trim() : '';
    const parsed: ParsedUrl | null = SecurityPolicy.parseUrl(trimmed);
    if (
      parsed === null ||
      (parsed.scheme !== 'http' && parsed.scheme !== 'https') ||
      parsed.host.length === 0 ||
      /[\s\\"'<>]/.test(trimmed)
    ) {
      call.reject('Invalid URL: only valid http:// and https:// URLs are permitted', 'INVALID_ARGUMENT');
      return;
    }
    const uiCtx = this.getUIAbilityContext();
    if (uiCtx === null) {
      call.reject('UIAbilityContext is unavailable', 'UNAVAILABLE');
      return;
    }
    const want: Want = {
      action: 'ohos.want.action.viewData',
      entities: ['entity.system.browsable'],
      uri: trimmed
    };
    try {
      await uiCtx.startAbility(want);
      call.resolve();
    } catch (err) {
      Logger.warn('BrowserPlugin', `startAbility(viewData) failed: ${String(err)}`);
      call.reject(String(err), 'BROWSER_OPEN_ERROR');
    }
  }
}
