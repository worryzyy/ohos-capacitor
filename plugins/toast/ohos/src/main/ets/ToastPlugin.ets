import { promptAction } from '@kit.ArkUI';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/toast` plugin (drop-in replacement for `@capacitor/toast`).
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
      promptAction.showToast({
        message: text,
        duration: durationMs,
        bottom
      });
      call.resolve();
    } catch (err) {
      Logger.warn('ToastPlugin', `showToast failed: ${String(err)}`);
      call.reject(String(err), 'TOAST_FAILED');
    }
  }
}
