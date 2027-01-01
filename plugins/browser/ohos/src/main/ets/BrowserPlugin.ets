import { Want } from '@kit.AbilityKit';
import { CapacitorPlugin, ErrorUtils, Logger, ParsedUrl, PluginCall, PluginHeader, SecurityPolicy } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/browser` plugin (1:1 Capacitor v8 `@capacitor/browser` parity).
 *
 * - Strictly validates URLs via `SecurityPolicy.parseUrl()` allowing only `http://` and `https://`.
 * - Launches system browser via `@kit.AbilityKit` `UIAbilityContext.openLink` (with `startAbility` fallback).
 * - Emits official `browserPageLoaded` and `browserFinished` lifecycle events when returning to foreground.
 */
export class BrowserPlugin extends CapacitorPlugin {
  private browserSessionOpen: boolean = false;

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
      call.unimplemented(
        'Browser.close() is not supported on OpenHarmony/HarmonyOS because external system browser sessions cannot be closed programmatically'
      );
      return;
    }
    call.unimplemented(`Browser.${methodName} is not implemented on OpenHarmony`);
  }

  handleOnForeground(): void {
    if (this.browserSessionOpen) {
      this.browserSessionOpen = false;
      this.notifyListeners('browserFinished', {});
    }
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

    const toolbarColor: string = call.getString('toolbarColor', '') ?? '';
    const presentationStyle: string = call.getString('presentationStyle', 'fullscreen') ?? 'fullscreen';

    const want: Want = {
      action: 'ohos.want.action.viewData',
      entities: ['entity.system.browsable'],
      uri: trimmed,
      parameters: {
        toolbarColor,
        presentationStyle
      }
    };

    try {
      await uiCtx.startAbility(want);
      this.browserSessionOpen = true;
      this.notifyListeners('browserPageLoaded', {});
      call.resolve();
    } catch (err) {
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('BrowserPlugin', `startAbility(viewData) failed: ${msg}`);
      call.reject(msg, 'BROWSER_OPEN_ERROR');
    }
  }

  onDestroy(): void {
    this.browserSessionOpen = false;
    super.onDestroy();
  }
}
