export interface DownloadZipOptionsBase {
  /** HTTPS URL to `.zip` web bundle containing `index.html` at root */
  url: string;
  version: string;
  /**
   * Base64 asymmetric signature over canonical `{"version":"<version>","sha256":"<lowercase-64-hex>"}`
   * (required when `plugins.LiveUpdate.publicKey` is pinned in capacitor.config.json; binds version to prevent downgrade replay).
   */
  signature?: string;
  /** Optional SPKI public key (PEM or base64 DER) when not pinned in capacitor.config.json */
  publicKey?: string;
  /** CryptoFramework verify algorithm, e.g. `ECC256|SHA256` (default) or `RSA2048|PSS|SHA256|MGF1_SHA256` */
  signatureAlgorithm?: string;
}

/** Mandatory 64-char hex SHA-256 integrity hash (supply `checksum` or `sha256`). */
export type DownloadZipOptions =
  | (DownloadZipOptionsBase & { checksum: string; sha256?: string })
  | (DownloadZipOptionsBase & { sha256: string; checksum?: string });

export interface DownloadManifestOptions {
  /** HTTPS URL to JSON manifest `{ version, baseUrl?, signature?, files: [{ path, url?, sha256 }] }` (every file requires 64-char hex `sha256`) */
  url: string;
  /** Optional detached base64 asymmetric signature over the raw manifest JSON bytes */
  signature?: string;
  /** Optional SPKI public key (PEM or base64 DER) when not pinned in capacitor.config.json */
  publicKey?: string;
  /** CryptoFramework verify algorithm, e.g. `ECC256|SHA256` (default) or `RSA2048|PSS|SHA256|MGF1_SHA256` */
  signatureAlgorithm?: string;
}

export interface DownloadManifestResult {
  version: string;
  fileCount: number;
  reusedCount: number;
}

export interface SetBundleOptions {
  version: string;
  reload?: boolean;
}

export interface ResetOptions {
  reload?: boolean;
}

export interface CurrentBundleResult {
  version: string;
  basePath: string;
}

export interface ListBundlesResult {
  bundles: string[];
}

export interface PluginListenerHandle {
  remove(): Promise<void>;
}

export interface LiveUpdatePlugin {
  /** Download & extract a `.zip` OTA bundle (`@capgo/capacitor-updater` compatible) */
  download(options: DownloadZipOptions): Promise<{ version: string }>;
  /** Differential manifest download reusing unchanged files via SHA-256 */
  downloadManifest(options: DownloadManifestOptions): Promise<DownloadManifestResult>;
  set(options: SetBundleOptions): Promise<{ version: string }>;
  reload(): Promise<void>;
  reset(options?: ResetOptions): Promise<void>;
  current(): Promise<CurrentBundleResult>;
  list(): Promise<ListBundlesResult>;
  delete(options: { version: string }): Promise<void>;
  notifyAppReady(): Promise<{ version: string }>;
  addListener(
    eventName: "download",
    listenerFunc: (progress: { version: string; percent: number }) => void,
  ): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}

class LiveUpdateWeb implements LiveUpdatePlugin {
  async download(_options: DownloadZipOptions): Promise<{ version: string }> {
    throw new Error("LiveUpdate.download requires native HarmonyOS runtime");
  }
  async downloadManifest(_options: DownloadManifestOptions): Promise<DownloadManifestResult> {
    throw new Error("LiveUpdate.downloadManifest requires native HarmonyOS runtime");
  }
  async set(_options: SetBundleOptions): Promise<{ version: string }> { return { version: "builtin" }; }
  async reload(): Promise<void> { if (typeof location !== "undefined") location.reload(); }
  async reset(_options?: ResetOptions): Promise<void> {}
  async current(): Promise<CurrentBundleResult> { return { version: "builtin", basePath: "" }; }
  async list(): Promise<ListBundlesResult> { return { bundles: [] }; }
  async delete(_options: { version: string }): Promise<void> {}
  async notifyAppReady(): Promise<{ version: string }> { return { version: "builtin" }; }
  async addListener(_eventName: "download", _listenerFunc: (p: { version: string; percent: number }) => void): Promise<PluginListenerHandle> {
    return { remove: async () => {} };
  }
  async removeAllListeners(): Promise<void> {}
}

function createProxy(): LiveUpdatePlugin {
  const web = new LiveUpdateWeb();
  return new Proxy(web, {
    get(target, prop, receiver) {
      if (typeof prop === "string") {
        const cap = (globalThis as Record<string, unknown>)["Capacitor"] as { Plugins?: Record<string, Record<string, unknown>> } | undefined;
        const native = cap?.Plugins?.["LiveUpdate"];
        if (native && typeof native === "object" && Object.prototype.hasOwnProperty.call(native, prop) && typeof native[prop] === "function") {
          return (...args: unknown[]) => Reflect.apply(native[prop] as (...a: unknown[]) => unknown, native, args);
        }
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === "function" ? val.bind(target) : val;
    },
  });
}

export const LiveUpdate: LiveUpdatePlugin = createProxy();
