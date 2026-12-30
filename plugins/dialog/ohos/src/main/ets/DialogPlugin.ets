import { promptAction } from '@kit.ArkUI';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/dialog` plugin (drop-in replacement for `@capacitor/dialog`).
 * Uses native ArkUI `promptAction.showDialog` for alert/confirm/prompt.
 */
export class DialogPlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'Dialog',
      methods: [
        { name: 'alert', rtype: 'promise' },
        { name: 'confirm', rtype: 'promise' },
        { name: 'prompt', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'alert') {
      return this.handleAlert(call);
    }
    if (methodName === 'confirm') {
      return this.handleConfirm(call);
    }
    if (methodName === 'prompt') {
      return this.handlePrompt(call);
    }
    call.unimplemented(`Dialog.${methodName} is not implemented on OpenHarmony`);
  }

  private async handleAlert(call: PluginCall): Promise<void> {
    const title: string = call.getString('title', '') ?? '';
    const message: string = call.getString('message', '') ?? '';
    const buttonTitle: string = call.getString('buttonTitle', 'OK') ?? 'OK';
    try {
      await promptAction.showDialog({
        title: title.length > 0 ? title : undefined,
        message,
        buttons: [{ text: buttonTitle, color: '#0A84FF' }]
      });
      call.resolve();
    } catch (err) {
      Logger.warn('DialogPlugin', `alert dismissed/failed: ${String(err)}`);
      call.resolve();
    }
  }

  private async handleConfirm(call: PluginCall): Promise<void> {
    const title: string = call.getString('title', '') ?? '';
    const message: string = call.getString('message', '') ?? '';
    const okButtonTitle: string = call.getString('okButtonTitle', 'OK') ?? 'OK';
    const cancelButtonTitle: string = call.getString('cancelButtonTitle', 'Cancel') ?? 'Cancel';
    try {
      const res = await promptAction.showDialog({
        title: title.length > 0 ? title : undefined,
        message,
        buttons: [
          { text: cancelButtonTitle, color: '#64748B' },
          { text: okButtonTitle, color: '#0A84FF' }
        ]
      });
      const out: Record<string, Object> = {};
      out['value'] = res.index === 1;
      call.resolve(out);
    } catch (err) {
      Logger.warn('DialogPlugin', `confirm dismissed/failed: ${String(err)}`);
      const out: Record<string, Object> = {};
      out['value'] = false;
      call.resolve(out);
    }
  }

  private async handlePrompt(call: PluginCall): Promise<void> {
    const title: string = call.getString('title', '') ?? '';
    const message: string = call.getString('message', '') ?? '';
    const defaultValue: string = call.getString('inputText', '') ?? '';
    const okButtonTitle: string = call.getString('okButtonTitle', 'OK') ?? 'OK';
    const cancelButtonTitle: string = call.getString('cancelButtonTitle', 'Cancel') ?? 'Cancel';
    try {
      const res = await promptAction.showDialog({
        title: title.length > 0 ? title : undefined,
        message: defaultValue.length > 0 ? `${message}\n(${defaultValue})` : message,
        buttons: [
          { text: cancelButtonTitle, color: '#64748B' },
          { text: okButtonTitle, color: '#0A84FF' }
        ]
      });
      const out: Record<string, Object> = {};
      out['value'] = res.index === 1 ? defaultValue : '';
      out['cancelled'] = res.index !== 1;
      call.resolve(out);
    } catch (err) {
      Logger.warn('DialogPlugin', `prompt dismissed/failed: ${String(err)}`);
      const out: Record<string, Object> = {};
      out['value'] = '';
      out['cancelled'] = true;
      call.resolve(out);
    }
  }
}
