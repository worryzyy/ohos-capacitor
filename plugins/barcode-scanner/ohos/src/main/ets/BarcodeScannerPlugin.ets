import { scanBarcode, scanCore } from '@kit.ScanKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/barcode-scanner` plugin.
 * Uses HarmonyOS zero-permission privacy-first `@kit.ScanKit` (`scanBarcode.startScanForResult`)
 * — requires NO `ohos.permission.CAMERA` declaration!
 */
export class BarcodeScannerPlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'BarcodeScanner',
      methods: [
        { name: 'scanBarcode', rtype: 'promise' },
        { name: 'isSupported', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'scanBarcode') {
      return this.handleScanBarcode(call);
    }
    if (methodName === 'isSupported') {
      const res: Record<string, Object> = {};
      res['supported'] = true;
      call.resolve(res);
      return;
    }
    call.unimplemented(`BarcodeScanner.${methodName} is not implemented on OpenHarmony`);
  }

  private async handleScanBarcode(call: PluginCall): Promise<void> {
    const ctx = this.getContext();
    if (ctx === null) {
      call.reject('Ability context is unavailable', 'UNAVAILABLE');
      return;
    }
    const enableMultiMode: boolean = call.getBoolean('enableMultiMode', false) ?? false;
    const enableAlbum: boolean = call.getBoolean('enableAlbum', true) ?? true;
    const options: scanBarcode.ScanOptions = {
      scanTypes: [scanCore.ScanType.ALL],
      enableMultiMode,
      enableAlbum
    };
    try {
      const result: scanBarcode.ScanResult = await scanBarcode.startScanForResult(ctx, options);
      const out: Record<string, Object> = {};
      out['ScanResult'] = result.originalValue ?? '';
      out['format'] = String(result.scanType);
      call.resolve(out);
    } catch (err) {
      Logger.warn('BarcodeScannerPlugin', `startScanForResult cancelled/failed: ${String(err)}`);
      call.reject(String(err), 'SCAN_FAILED');
    }
  }
}
