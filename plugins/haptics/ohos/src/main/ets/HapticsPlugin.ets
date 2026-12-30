import { vibrator } from '@kit.SensorServiceKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/haptics` plugin (drop-in replacement for `@capacitor/haptics`).
 */
export class HapticsPlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'Haptics',
      methods: [
        { name: 'impact', rtype: 'promise' },
        { name: 'notification', rtype: 'promise' },
        { name: 'vibrate', rtype: 'promise' },
        { name: 'selectionStart', rtype: 'promise' },
        { name: 'selectionChanged', rtype: 'promise' },
        { name: 'selectionEnd', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    switch (methodName) {
      case 'impact': {
        const style: string = (call.getString('style', 'HEAVY') ?? 'HEAVY').toUpperCase();
        if (style !== 'LIGHT' && style !== 'MEDIUM' && style !== 'HEAVY') {
          call.reject(`Invalid impact style "${style}"; expected LIGHT, MEDIUM, or HEAVY`, 'INVALID_ARGUMENT');
          return;
        }
        const duration: number = style === 'LIGHT' ? 15 : (style === 'MEDIUM' ? 30 : 50);
        return this.triggerTimeVibration(duration, 'touch', call);
      }
      case 'notification': {
        const nType: string = (call.getString('type', 'SUCCESS') ?? 'SUCCESS').toUpperCase();
        if (nType !== 'SUCCESS' && nType !== 'WARNING' && nType !== 'ERROR') {
          call.reject(`Invalid notification type "${nType}"; expected SUCCESS, WARNING, or ERROR`, 'INVALID_ARGUMENT');
          return;
        }
        const duration: number = nType === 'ERROR' ? 75 : (nType === 'WARNING' ? 45 : 25);
        return this.triggerTimeVibration(duration, 'notification', call);
      }
      case 'vibrate': {
        const rawDur: number = call.getDouble('duration', 300) ?? 300;
        const duration: number = Math.max(1, Math.min(5000, Math.floor(rawDur)));
        return this.triggerTimeVibration(duration, 'touch', call);
      }
      case 'selectionStart':
      case 'selectionChanged':
        return this.triggerTimeVibration(10, 'touch', call);
      case 'selectionEnd':
        call.resolve();
        return;
      default:
        call.unimplemented(`Haptics.${methodName} is not implemented on OpenHarmony`);
    }
  }

  private async triggerTimeVibration(
    duration: number,
    usage: vibrator.Usage,
    call: PluginCall
  ): Promise<void> {
    try {
      const effect: vibrator.VibrateTime = {
        type: 'time',
        duration
      };
      const attr: vibrator.VibrateAttribute = {
        id: 0,
        usage
      };
      await vibrator.startVibration(effect, attr);
      call.resolve();
    } catch (err) {
      const msg: string = String(err);
      Logger.warn('HapticsPlugin', `startVibration(${duration}ms) failed: ${msg}`);
      const code: string = msg.includes('201') ? 'PERMISSION_DENIED' : 'HAPTICS_ERROR';
      call.reject(msg, code);
    }
  }
}
