import { preferences } from '@kit.ArkData';
import { webview } from '@kit.ArkWeb';
import { batteryInfo, deviceInfo } from '@kit.BasicServicesKit';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { i18n } from '@kit.LocalizationKit';
import { hidebug } from '@kit.PerformanceAnalysisKit';
import { CapacitorPlugin, ErrorUtils, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

const DEVICE_PREF_NAME: string = '__ohos_cap_device_id__';
const DEVICE_ID_KEY: string = 'identifier';

/**
 * Pure ArkTS `@ohos-capacitor/device` plugin (1:1 Capacitor v8 `@capacitor/device` parity).
 *
 * Aligns with official HarmonyOS `@kit.BasicServicesKit` (`deviceInfo`, `batteryInfo`),
 * `@kit.LocalizationKit` (`i18n`), `@kit.CryptoArchitectureKit`, and `@kit.PerformanceAnalysisKit`
 * (`hidebug.getPss()` for real `memUsed` in bytes).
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
      call.reject(ErrorUtils.formatError(err as Object), 'DEVICE_ID_ERROR');
    }
  }

  private static detectIsVirtual(model: string, marketName: string, productSeries: string): boolean {
    const combined: string = `${model} ${marketName} ${productSeries}`.toLowerCase();
    return combined.includes('emulator') || combined.includes('simulator') || combined.includes('generic');
  }

  private static queryMemUsedBytes(): number {
    try {
      // hidebug.getPss() returns PSS memory in KiB as bigint
      const pssKb: bigint = hidebug.getPss();
      return Number(pssKb) * 1024;
    } catch {
      return 0;
    }
  }

  private queryWebViewVersion(): string {
    let ua: string = '';
    try {
      const ctrl: webview.WebviewController | null = this.bridge !== null ? this.bridge.getController() : null;
      if (ctrl !== null) {
        ua = ctrl.getUserAgent();
      }
    } catch {
      ua = '';
    }
    if (ua.length === 0 && deviceInfo.sdkApiVersion >= 14) {
      try {
        ua = webview.WebviewController.getDefaultUserAgent();
      } catch {
        ua = '';
      }
    }
    if (ua.length > 0) {
      const arkMatch = /ArkWeb\/([^\s;()]+)/i.exec(ua);
      if (arkMatch !== null && arkMatch[1]) {
        return arkMatch[1];
      }
      const chromeMatch = /Chrome\/([^\s;()]+)/i.exec(ua);
      if (chromeMatch !== null && chromeMatch[1]) {
        return chromeMatch[1];
      }
    }
    return String(deviceInfo.sdkApiVersion);
  }

  private handleGetInfo(call: PluginCall): void {
    try {
      const devType: string = deviceInfo.deviceType || 'phone';
      const marketName: string = deviceInfo.marketName || deviceInfo.productModel || 'OpenHarmony Device';
      const model: string = deviceInfo.productModel || 'unknown';
      const series: string = deviceInfo.productSeries || '';
      const memUsed: number = DevicePlugin.queryMemUsedBytes();

      const res: Record<string, Object> = {};
      res['name'] = marketName;
      res['model'] = model;
      res['platform'] = 'ohos';
      res['operatingSystem'] = 'ohos';
      res['osVersion'] = deviceInfo.osFullName || String(deviceInfo.sdkApiVersion);
      res['sdkApiVersion'] = deviceInfo.sdkApiVersion;
      res['manufacturer'] = deviceInfo.manufacture || deviceInfo.brand || 'OpenHarmony';
      res['isVirtual'] = DevicePlugin.detectIsVirtual(model, marketName, series);
      if (memUsed > 0) {
        res['memUsed'] = memUsed;
      }
      res['webViewVersion'] = this.queryWebViewVersion();
      res['deviceType'] = devType;
      res['is2in1'] = devType === '2in1';
      call.resolve(res);
    } catch (err) {
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.error('DevicePlugin', `getInfo failed: ${msg}`);
      call.reject(msg, 'DEVICE_INFO_ERROR');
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
      call.reject(ErrorUtils.formatError(err as Object), 'BATTERY_INFO_ERROR');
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
      call.reject(ErrorUtils.formatError(err as Object), 'LANGUAGE_ERROR');
    }
  }
}
