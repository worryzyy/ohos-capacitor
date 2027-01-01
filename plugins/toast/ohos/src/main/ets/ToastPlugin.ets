import { promptAction } from '@kit.ArkUI';
import { ErrorUtils, CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * 1:1 Pure ArkTS `@ohos-capacitor/toast` plugin (official `@capacitor/toast` v8 parity).
 * Uses non-deprecated `uiContext.getPromptAction().showToast()` when a main window is attached.
 */
export class ToastPlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'Toast',
      methods: [{ name: 'show', rtype: 'promise' }]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void {
    if (methodName !== 'show') {
      call.unimplemented(`Toast.${methodName} is not implemented on OpenHarmony`);
      return;
    }
    const text: string = call.getString('text', '') ?? '';
    if (text.length === 0) {
      call.reject('Must provide text for Toast.show()', 'INVALID_ARGUMENT');
      return;
    }
    const durationStr: string = call.getString('duration', 'short') ?? 'short';
    const durationMs: number = durationStr === 'long' ? 3500 : 2000;
    const position: string = call.getString('position', 'bottom') ?? 'bottom';
    const bottom: string = position === 'top' ? '80%' : (position === 'center' ? '45%' : '12%');
    try {
      const win = this.getMainWindow();
      const opts: promptAction.ShowToastOptions = {
        message: text,
        duration: durationMs,
        bottom
      };
      if (win !== null) {
        win.getUIContext().getPromptAction().showToast(opts);
      } else {
        promptAction.showToast(opts);
      }
      call.resolve();
    } catch (err) {
      Logger.warn('ToastPlugin', `showToast failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'TOAST_FAILED');
    }
  }
}
