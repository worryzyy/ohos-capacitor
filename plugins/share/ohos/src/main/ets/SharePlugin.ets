import { uniformTypeDescriptor as utd } from '@kit.ArkData';
import { systemShare } from '@kit.ShareKit';
import { CapacitorPlugin, Logger, ParsedUrl, PluginCall, PluginHeader, SecurityPolicy } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/share` plugin (drop-in replacement for `@capacitor/share`).
 * Uses native HarmonyOS `@kit.ShareKit` (`systemShare.ShareController`) with strict hyperlink validation.
 */
export class SharePlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'Share',
      methods: [
        { name: 'canShare', rtype: 'promise' },
        { name: 'share', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'canShare') {
      const res: Record<string, Object> = {};
      res['value'] = this.getUIAbilityContext() !== null;
      call.resolve(res);
      return;
    }
    if (methodName === 'share') {
      return this.handleShare(call);
    }
    call.unimplemented(`Share.${methodName} is not implemented on OpenHarmony`);
  }

  private static isSafeHttpUrl(url: string): boolean {
    const parsed: ParsedUrl | null = SecurityPolicy.parseUrl(url);
    return parsed !== null && (parsed.scheme === 'http' || parsed.scheme === 'https') && parsed.host.length > 0;
  }

  private async handleShare(call: PluginCall): Promise<void> {
    const uiCtx = this.getUIAbilityContext();
    if (uiCtx === null) {
      call.reject('UIAbilityContext is unavailable', 'UNAVAILABLE');
      return;
    }
    const title: string = (call.getString('title', '') ?? '').trim();
    const text: string = (call.getString('text', '') ?? '').trim();
    const url: string = (call.getString('url', '') ?? '').trim();
    if (title.length === 0 && text.length === 0 && url.length === 0) {
      call.reject('Must provide title, text, or url to share', 'INVALID_ARGUMENT');
      return;
    }
    if (url.length > 0 && !SharePlugin.isSafeHttpUrl(url)) {
      call.reject('Invalid share url: expected http:// or https://', 'INVALID_ARGUMENT');
      return;
    }

    const useHyperlink: boolean = url.length > 0 && text.length === 0;
    const content: string = useHyperlink
      ? url
      : (url.length > 0 ? `${text}\n${url}` : (text.length > 0 ? text : title));

    try {
      const record: systemShare.SharedRecord = {
        utd: useHyperlink
          ? utd.UniformDataType.HYPERLINK
          : utd.UniformDataType.PLAIN_TEXT,
        content,
        title: title.length > 0 ? title : undefined,
        description: text.length > 0 ? text : undefined
      };
      const sharedData: systemShare.SharedData = new systemShare.SharedData(record);
      const controller: systemShare.ShareController = new systemShare.ShareController(sharedData);
      await controller.show(uiCtx, {
        selectionMode: systemShare.SelectionMode.SINGLE
      });
      call.resolve({});
    } catch (err) {
      Logger.warn('SharePlugin', `systemShare failed: ${String(err)}`);
      call.reject(String(err), 'SHARE_ERROR');
    }
  }
}
