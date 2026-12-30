import { pasteboard } from '@kit.BasicServicesKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/clipboard` plugin (drop-in replacement for `@capacitor/clipboard`).
 */
export class ClipboardPlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'Clipboard',
      methods: [
        { name: 'write', rtype: 'promise' },
        { name: 'read', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'write') {
      return this.handleWrite(call);
    }
    if (methodName === 'read') {
      return this.handleRead(call);
    }
    call.unimplemented(`Clipboard.${methodName} is not implemented on OpenHarmony`);
  }

  private async handleWrite(call: PluginCall): Promise<void> {
    const text: string | undefined = call.getString('string') ?? call.getString('url');
    if (text === undefined) {
      call.reject('Must provide string or url to write to clipboard', 'INVALID_ARGUMENT');
      return;
    }
    try {
      const data: pasteboard.PasteData = pasteboard.createData(pasteboard.MIMETYPE_TEXT_PLAIN, text);
      const sysBoard: pasteboard.SystemPasteboard = pasteboard.getSystemPasteboard();
      await sysBoard.setData(data);
      call.resolve();
    } catch (err) {
      Logger.warn('ClipboardPlugin', `write failed: ${String(err)}`);
      call.reject(String(err), 'CLIPBOARD_WRITE_ERROR');
    }
  }

  private async handleRead(call: PluginCall): Promise<void> {
    try {
      const sysBoard: pasteboard.SystemPasteboard = pasteboard.getSystemPasteboard();
      const hasData: boolean = await sysBoard.hasData();
      if (!hasData) {
        const emptyRes: Record<string, Object> = {};
        emptyRes['value'] = '';
        emptyRes['type'] = 'text/plain';
        call.resolve(emptyRes);
        return;
      }
      const data: pasteboard.PasteData = await sysBoard.getData();
      const value: string = data.getPrimaryText() ?? '';
      const mimeType: string = data.getPrimaryMimeType() || 'text/plain';
      const res: Record<string, Object> = {};
      res['value'] = value;
      res['type'] = mimeType;
      call.resolve(res);
    } catch (err) {
      Logger.warn('ClipboardPlugin', `read failed: ${String(err)}`);
      call.reject(String(err), 'CLIPBOARD_READ_ERROR');
    }
  }
}
