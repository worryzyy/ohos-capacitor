export interface ScanBarcodeOptions {
  enableMultiMode?: boolean;
  enableAlbum?: boolean;
}

export interface ScanBarcodeResult {
  ScanResult: string;
  format?: string;
}

export interface BarcodeScannerPlugin {
  scanBarcode(options?: ScanBarcodeOptions): Promise<ScanBarcodeResult>;
  isSupported(): Promise<{ supported: boolean }>;
}

class BarcodeScannerWeb implements BarcodeScannerPlugin {
  async scanBarcode(_options?: ScanBarcodeOptions): Promise<ScanBarcodeResult> {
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

export const BarcodeScanner: BarcodeScannerPlugin = createProxy();
