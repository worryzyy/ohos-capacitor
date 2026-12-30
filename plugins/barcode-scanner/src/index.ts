export enum Html5QrcodeSupportedFormats {
  QR_CODE = 0,
  AZTEC = 1,
  CODABAR = 2,
  CODE_39 = 3,
  CODE_93 = 4,
  CODE_128 = 5,
  DATA_MATRIX = 6,
  MAXICODE = 7,
  ITF = 8,
  EAN_13 = 9,
  EAN_8 = 10,
  PDF_417 = 11,
  RSS_14 = 12,
  RSS_EXPANDED = 13,
  UPC_A = 14,
  UPC_E = 15,
  UPC_EAN_EXTENSION = 16,
}

export enum CapacitorBarcodeScannerTypeHintALLOption {
  ALL = 17,
}

export type CapacitorBarcodeScannerTypeHint =
  | Html5QrcodeSupportedFormats
  | CapacitorBarcodeScannerTypeHintALLOption;

export enum CapacitorBarcodeScannerCameraDirection {
  BACK = 1,
  FRONT = 2,
}

export enum CapacitorBarcodeScannerScanOrientation {
  PORTRAIT = 1,
  LANDSCAPE = 2,
  ADAPTIVE = 3,
}

export enum CapacitorBarcodeScannerAndroidScanningLibrary {
  ZXING = "zxing",
  MLKIT = "mlkit",
}

export interface CapacitorBarcodeScannerOptions {
  hint: CapacitorBarcodeScannerTypeHint;
  scanInstructions?: string;
  scanButton?: boolean;
  scanText?: string;
  cameraDirection?: CapacitorBarcodeScannerCameraDirection;
  scanOrientation?: CapacitorBarcodeScannerScanOrientation;
  cancelButtonAccessibilityLabel?: string;
  torchButtonOnAccessibilityLabel?: string;
  torchButtonOffAccessibilityLabel?: string;
  android?: {
    scanningLibrary?: CapacitorBarcodeScannerAndroidScanningLibrary;
  };
  web?: {
    showCameraSelection?: boolean;
    scannerFPS?: number;
  };
  /** HarmonyOS extension: enable multi-barcode selection in Scan Kit UI. */
  enableMultiMode?: boolean;
  /** HarmonyOS extension: allow scanning from system photo album (default: true). */
  enableAlbum?: boolean;
}

export interface CapacitorBarcodeScannerScanResult {
  ScanResult: string;
  format: CapacitorBarcodeScannerTypeHint;
}

export interface BarcodeScannerPlugin {
  scanBarcode(options: CapacitorBarcodeScannerOptions): Promise<CapacitorBarcodeScannerScanResult>;
  isSupported(): Promise<{ supported: boolean }>;
}

class BarcodeScannerWeb implements BarcodeScannerPlugin {
  async scanBarcode(_options: CapacitorBarcodeScannerOptions): Promise<CapacitorBarcodeScannerScanResult> {
    throw new Error("BarcodeScanner.scanBarcode requires native HarmonyOS Scan Kit");
  }
  async isSupported(): Promise<{ supported: boolean }> {
    return { supported: false };
  }
}

function createProxy(): BarcodeScannerPlugin {
  const web = new BarcodeScannerWeb();
  return new Proxy(web, {
    get(target, prop, receiver) {
      if (typeof prop === "string") {
        const cap = (globalThis as Record<string, unknown>)["Capacitor"] as { Plugins?: Record<string, Record<string, unknown>> } | undefined;
        const native = cap?.Plugins?.["BarcodeScanner"];
        if (native && typeof native === "object" && Object.prototype.hasOwnProperty.call(native, prop) && typeof native[prop] === "function") {
          return (...args: unknown[]) => Reflect.apply(native[prop] as (...a: unknown[]) => unknown, native, args);
        }
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === "function" ? val.bind(target) : val;
    },
  });
}

export const CapacitorBarcodeScanner: BarcodeScannerPlugin = createProxy();
export const BarcodeScanner: BarcodeScannerPlugin = CapacitorBarcodeScanner;
