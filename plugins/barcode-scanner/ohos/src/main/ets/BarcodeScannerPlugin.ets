import { scanBarcode, scanCore } from '@kit.ScanKit';
import { ErrorUtils, CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * 1:1 Pure ArkTS `@ohos-capacitor/barcode-scanner` plugin (official `@capacitor/barcode-scanner` v8 parity).
 * Maps every official `Html5QrcodeSupportedFormats` (0..16) + `ALL` (17) 1:1 to HarmonyOS `@kit.ScanKit`
 * (`scanCore.ScanType`) — zero camera permission required!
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

  protected load(): void {
    // Register upstream @capacitor/barcode-scanner native plugin name alias
    this.bridge?.registerPluginAlias('CapacitorBarcodeScanner', this);
  }

  private isScanKitAvailable(): boolean {
    try {
      return (
        canIUse('SystemCapability.Multimedia.Scan.Core') &&
        canIUse('SystemCapability.Multimedia.Scan.ScanBarcode')
      );
    } catch {
      return false;
    }
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'scanBarcode') {
      return this.handleScanBarcode(call);
    }
    if (methodName === 'isSupported') {
      const res: Record<string, Object> = {};
      res['supported'] = this.isScanKitAvailable();
      call.resolve(res);
      return;
    }
    call.unimplemented(`BarcodeScanner.${methodName} is not implemented on OpenHarmony`);
  }

  private mapHintToScanTypes(hint: number): Array<scanCore.ScanType> {
    if (hint === 0) {
      return [scanCore.ScanType.QR_CODE];
    }
    if (hint === 1) {
      return [scanCore.ScanType.AZTEC_CODE];
    }
    if (hint === 2) {
      return [scanCore.ScanType.CODABAR_CODE];
    }
    if (hint === 3) {
      return [scanCore.ScanType.CODE39_CODE];
    }
    if (hint === 4) {
      return [scanCore.ScanType.CODE93_CODE];
    }
    if (hint === 5) {
      return [scanCore.ScanType.CODE128_CODE];
    }
    if (hint === 6) {
      return [scanCore.ScanType.DATAMATRIX_CODE];
    }
    if (hint === 8) {
      return [scanCore.ScanType.ITF14_CODE];
    }
    if (hint === 9) {
      return [scanCore.ScanType.EAN13_CODE];
    }
    if (hint === 10) {
      return [scanCore.ScanType.EAN8_CODE];
    }
    if (hint === 11) {
      return [scanCore.ScanType.PDF417_CODE];
    }
    if (hint === 14) {
      return [scanCore.ScanType.UPC_A_CODE];
    }
    if (hint === 15) {
      return [scanCore.ScanType.UPC_E_CODE];
    }
    return [scanCore.ScanType.ALL];
  }

  private mapScanTypeToOfficialFormat(scanType: scanCore.ScanType): number {
    if (scanType === scanCore.ScanType.QR_CODE) {
      return 0;
    }
    if (scanType === scanCore.ScanType.AZTEC_CODE) {
      return 1;
    }
    if (scanType === scanCore.ScanType.CODABAR_CODE) {
      return 2;
    }
    if (scanType === scanCore.ScanType.CODE39_CODE) {
      return 3;
    }
    if (scanType === scanCore.ScanType.CODE93_CODE) {
      return 4;
    }
    if (scanType === scanCore.ScanType.CODE128_CODE) {
      return 5;
    }
    if (scanType === scanCore.ScanType.DATAMATRIX_CODE) {
      return 6;
    }
    if (scanType === scanCore.ScanType.ITF14_CODE) {
      return 8;
    }
    if (scanType === scanCore.ScanType.EAN13_CODE) {
      return 9;
    }
    if (scanType === scanCore.ScanType.EAN8_CODE) {
      return 10;
    }
    if (scanType === scanCore.ScanType.PDF417_CODE) {
      return 11;
    }
    if (scanType === scanCore.ScanType.UPC_A_CODE) {
      return 14;
    }
    if (scanType === scanCore.ScanType.UPC_E_CODE) {
      return 15;
    }
    return 17;
  }

  private async handleScanBarcode(call: PluginCall): Promise<void> {
    if (!this.isScanKitAvailable()) {
      call.reject(
        'Barcode scanning (@kit.ScanKit) is not supported on this device (e.g. 2in1 PC or non-HMS system image)',
        'UNAVAILABLE'
      );
      return;
    }
    const ctx = this.getContext();
    if (ctx === null) {
      call.reject('Ability context is unavailable', 'UNAVAILABLE');
      return;
    }
    const hint: number = call.getInt('hint', 17) ?? 17;
    const enableMultiMode: boolean = call.getBoolean('enableMultiMode', false) ?? false;
    const enableAlbum: boolean = call.getBoolean('enableAlbum', true) ?? true;
    try {
      const options: scanBarcode.ScanOptions = {
        scanTypes: this.mapHintToScanTypes(hint),
        enableMultiMode,
        enableAlbum
      };
      const result: scanBarcode.ScanResult = await scanBarcode.startScanForResult(ctx, options);
      const out: Record<string, Object> = {};
      out['ScanResult'] = result.originalValue ?? '';
      out['format'] = this.mapScanTypeToOfficialFormat(result.scanType);
      call.resolve(out);
    } catch (err) {
      Logger.warn('BarcodeScannerPlugin', `startScanForResult cancelled/failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'SCAN_FAILED');
    }
  }
}
