import { vibrator } from '@kit.SensorServiceKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/haptics` plugin (1:1 Capacitor v8 `@capacitor/haptics` parity).
 *
 * Uses official Huawei `@kit.SensorServiceKit` `vibrator.VibratePreset` (`isSupportEffectSync`)
 * for crisp hardware haptic waveforms on physical devices, with automatic `VibrateTime` fallback.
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
        const presetId: string = style === 'LIGHT'
          ? 'haptic.effect.soft'
          : (style === 'MEDIUM' ? 'haptic.effect.sharp' : 'haptic.effect.hard');
        const fallbackMs: number = style === 'LIGHT' ? 15 : (style === 'MEDIUM' ? 30 : 50);
        return this.triggerPresetOrTime(presetId, fallbackMs, 'touch', call);
      }
      case 'notification': {
        const nType: string = (call.getString('type', 'SUCCESS') ?? 'SUCCESS').toUpperCase();
        if (nType !== 'SUCCESS' && nType !== 'WARNING' && nType !== 'ERROR') {
          call.reject(`Invalid notification type "${nType}"; expected SUCCESS, WARNING, or ERROR`, 'INVALID_ARGUMENT');
          return;
        }
        const presetId: string = nType === 'ERROR'
          ? 'haptic.effect.hard'
          : (nType === 'WARNING' ? 'haptic.effect.sharp' : 'haptic.effect.soft');
        const fallbackMs: number = nType === 'ERROR' ? 75 : (nType === 'WARNING' ? 45 : 25);
        return this.triggerPresetOrTime(presetId, fallbackMs, 'notification', call);
      }
      case 'vibrate': {
        const rawDur: number = call.getDouble('duration', 300) ?? 300;
        const duration: number = Math.max(1, Math.min(5000, Math.floor(rawDur)));
        return this.triggerTimeVibration(duration, 'touch', call);
      }
      case 'selectionStart':
      case 'selectionChanged':
        return this.triggerPresetOrTime('haptic.clock.timer', 10, 'touch', call);
      case 'selectionEnd':
        call.resolve();
        return;
      default:
        call.unimplemented(`Haptics.${methodName} is not implemented on OpenHarmony`);
    }
  }

  private async triggerPresetOrTime(
    effectId: string,
    fallbackDuration: number,
    usage: vibrator.Usage,
    call: PluginCall
  ): Promise<void> {
    try {
      let supported: boolean = false;
      try {
        supported = vibrator.isSupportEffectSync(effectId);
      } catch {
        supported = false;
      }
      if (supported) {
        const preset: vibrator.VibratePreset = {
          type: 'preset',
          effectId,
          count: 1
        };
        const attr: vibrator.VibrateAttribute = {
          id: 0,
          usage
        };
        await vibrator.startVibration(preset, attr);
        call.resolve();
        return;
      }
    } catch (presetErr) {
      Logger.warn('HapticsPlugin', `preset(${effectId}) fallback to time vibration: ${String(presetErr)}`);
    }
    return this.triggerTimeVibration(fallbackDuration, usage, call);
  }

  private isNoVibratorHardwareError(err: Object, msg: string): boolean {
    const rec: Record<string, Object> = err as Record<string, Object>;
    const codeVal: Object | undefined = rec['code'];
    if (codeVal === 14600101 || String(codeVal) === '14600101') {
      return true;
    }
    return msg.includes('14600101') || msg.includes('Device operation failed');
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
      if (this.isNoVibratorHardwareError(err as Object, msg)) {
        // Tablets (e.g. MatePad Wi-Fi), 2in1 PCs, and emulators have no vibrator motor.
        // Match official Capacitor v8 behavior (iPad / vibrator-less Android): resolve gracefully.
        Logger.info('HapticsPlugin', `No vibrator motor on this device (${msg}); graceful no-op`);
        call.resolve();
        return;
      }
      Logger.warn('HapticsPlugin', `startVibration(${duration}ms) failed: ${msg}`);
      const code: string = msg.includes('201') ? 'PERMISSION_DENIED' : 'HAPTICS_ERROR';
      call.reject(msg, code);
    }
  }
}
