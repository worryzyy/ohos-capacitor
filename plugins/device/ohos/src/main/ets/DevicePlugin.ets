import { preferences } from '@kit.ArkData';
import { batteryInfo, deviceInfo } from '@kit.BasicServicesKit';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { i18n } from '@kit.LocalizationKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

const DEVICE_PREF_NAME: string = '__ohos_cap_device_id__';
const DEVICE_ID_KEY: string = 'identifier';

/**
 * Pure ArkTS `@ohos-capacitor/device` plugin (drop-in replacement for `@capacitor/device`).
 */
export class DevicePlugin extends CapacitorPlugin {
  private pendingIdPromise: Promise<string> | null = null;
  getPluginHeader(): PluginHeader {
    return {
      name: 'Device',
      methods: [
        { name: 'getId', rtype: 'promise' },
        { name: 'getInfo', rtype: 'promise' },
        { name: 'getBatteryInfo', rtype: 'promise' },
        { name: 'getLanguageCode', rtype: 'promise' },
        { name: 'getLanguageTag', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'getId') {
      return this.handleGetId(call);
    }
    if (methodName === 'getInfo') {
      this.handleGetInfo(call);
      return;
    }
    if (methodName === 'getBatteryInfo') {
      this.handleGetBatteryInfo(call);
      return;
    }
    if (methodName === 'getLanguageCode') {
      this.handleGetLanguage(call, false);
      return;
    }
    if (methodName === 'getLanguageTag') {
      this.handleGetLanguage(call, true);
      return;
    }
    call.unimplemented(`Device.${methodName} is not implemented on OpenHarmony`);
  }

  private static generateUuidV4(): string {
    const bytes: Uint8Array = new Uint8Array(16);
    try {
      const rand: cryptoFramework.Random = cryptoFramework.createRandom();
      const blob: cryptoFramework.DataBlob = rand.generateRandomSync(16);
      for (let i = 0; i < 16; i++) {
        bytes[i] = blob.data[i];
      }
    } catch {
      for (let i = 0; i < 16; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    let hex: string = '';
    for (let i = 0; i < 16; i++) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
  }

  private async resolveOrCreateId(): Promise<string> {
    const ctx = this.getContext();
    if (ctx === null) {
      throw new Error('Context unavailable');
    }
    const store: preferences.Preferences = preferences.getPreferencesSync(ctx, { name: DEVICE_PREF_NAME });
    let id: string = String(store.getSync(DEVICE_ID_KEY, ''));
    if (id.length === 0) {
      id = DevicePlugin.generateUuidV4();
      store.putSync(DEVICE_ID_KEY, id);
      await store.flush();
    }
    return id;
  }

  private async handleGetId(call: PluginCall): Promise<void> {
    try {
      if (this.pendingIdPromise === null) {
        this.pendingIdPromise = this.resolveOrCreateId().finally(() => {
          this.pendingIdPromise = null;
        });
      }
      const id: string = await this.pendingIdPromise;
      const res: Record<string, Object> = {};
      res['identifier'] = id;
      call.resolve(res);
    } catch (err) {
      Logger.error('DevicePlugin', `getId failed: ${String(err)}`);
      call.reject(String(err), 'DEVICE_ID_ERROR');
    }
  }

  private handleGetInfo(call: PluginCall): void {
    try {
      const devType: string = deviceInfo.deviceType || 'phone';
      const res: Record<string, Object> = {};
      res['name'] = deviceInfo.marketName || deviceInfo.productModel || 'OpenHarmony Device';
      res['model'] = deviceInfo.productModel || 'unknown';
      res['platform'] = 'ohos';
      res['operatingSystem'] = 'ohos';
      res['osVersion'] = deviceInfo.osFullName || String(deviceInfo.sdkApiVersion);
      res['sdkApiVersion'] = deviceInfo.sdkApiVersion;
      res['manufacturer'] = deviceInfo.manufacture || deviceInfo.brand || 'OpenHarmony';
      res['isVirtual'] = false;
      res['webViewVersion'] = String(deviceInfo.sdkApiVersion);
      res['deviceType'] = devType;
      res['is2in1'] = devType === '2in1';
      call.resolve(res);
    } catch (err) {
      Logger.error('DevicePlugin', `getInfo failed: ${String(err)}`);
      call.reject(String(err), 'DEVICE_INFO_ERROR');
    }
  }

  private handleGetBatteryInfo(call: PluginCall): void {
    try {
      const soc: number = batteryInfo.batterySOC;
      const level: number = soc >= 0 && soc <= 100 ? Math.round((soc / 100) * 1000) / 1000 : -1;
      const status: batteryInfo.BatteryChargeState = batteryInfo.chargingStatus;
      const isCharging: boolean =
        status === batteryInfo.BatteryChargeState.ENABLE ||
        status === batteryInfo.BatteryChargeState.FULL;
      const res: Record<string, Object> = {};
      res['batteryLevel'] = level;
      res['isCharging'] = isCharging;
      call.resolve(res);
    } catch (err) {
      Logger.error('DevicePlugin', `getBatteryInfo failed: ${String(err)}`);
      call.reject(String(err), 'BATTERY_INFO_ERROR');
    }
  }

  private handleGetLanguage(call: PluginCall, fullTag: boolean): void {
    try {
      const tag: string = i18n.System.getSystemLanguage() || 'en-US';
      const res: Record<string, Object> = {};
      if (fullTag) {
        res['value'] = tag;
      } else {
        const code: string = tag.split(/[-_]/)[0] || tag;
        res['value'] = code;
      }
      call.resolve(res);
    } catch (err) {
      Logger.error('DevicePlugin', `getLanguage failed: ${String(err)}`);
      call.reject(String(err), 'LANGUAGE_ERROR');
    }
  }
}
