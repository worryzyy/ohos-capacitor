import { util } from '@kit.ArkTS';
import { bundleManager } from '@kit.AbilityKit';
import { preferences } from '@kit.ArkData';
import { zlib } from '@kit.BasicServicesKit';
import { fileIo as fs } from '@kit.CoreFileKit';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { http } from '@kit.NetworkKit';
import { ErrorUtils, CapacitorPlugin, Logger, ParsedUrl, PluginCall, PluginHeader, SecurityPolicy } from '@ohos-capacitor/runtime';

interface OtaManifestFile {
  path?: string;
  url?: string;
  sha256?: string;
  checksum?: string;
}

interface OtaManifestPayload {
  version?: string;
  baseUrl?: string;
  files?: Array<OtaManifestFile>;
  signature?: string;
}

const PREF_STORE_NAME: string = 'ohos_cap_live_update';
const KEY_ACTIVE_VERSION: string = 'active_version';
const KEY_NEXT_VERSION: string = 'next_version';
const KEY_BOOTING_VERSION: string = 'booting_version';
const KEY_NATIVE_APP_VERSION: string = 'native_app_version';
const MAX_OTA_DOWNLOAD_BYTES: number = 100 * 1024 * 1024; // 100 MB (overrides 5 MB OS default)
const OTA_READ_TIMEOUT_MS: number = 120000;
const DEFAULT_VERIFY_ALG: string = 'ECC256|SHA256';
const ALLOWED_VERIFY_ALGS: Set<string> = new Set<string>([
  'ECC256|SHA256',
  'ECC384|SHA384',
  'ECC521|SHA512',
  'RSA2048|PKCS1|SHA256',
  'RSA3072|PKCS1|SHA256',
  'RSA4096|PKCS1|SHA256',
  'RSA2048|PSS|SHA256|MGF1_SHA256',
  'RSA3072|PSS|SHA256|MGF1_SHA256',
  'RSA4096|PSS|SHA256|MGF1_SHA256',
  'Ed25519'
]);

/**
 * Pure ArkTS `@ohos-capacitor/live-update` OTA Hot-Update Plugin.
 *
 * Also registers the upstream `CapacitorUpdater` alias (`@capgo/capacitor-updater`).
 * - Supports `.zip` bundle download + native `@kit.BasicServicesKit` `zlib.decompressFile` (`download`)
 *   and manifest-driven differential download with SHA-256 local file reuse (`downloadManifest`)
 * - Mandatory SHA-256 integrity verification via `@kit.CryptoArchitectureKit`
 * - Strict path traversal guards keeping all reads/writes/deletes inside `filesDir/ota_bundles`
 * - Store-upgrade invalidation via native `versionName:versionCode` tracking
 * - Two-phase rollback state machine distinguishing pending-next (`set({ reload: false })`)
 *   from actively-booting unconfirmed bundles
 */
export class LiveUpdatePlugin extends CapacitorPlugin {
  private readonly base64: util.Base64Helper = new util.Base64Helper();
  private readonly textEncoder: util.TextEncoder = new util.TextEncoder();
  private store: preferences.Preferences | null = null;
  private activeVersion: string = 'builtin';
  private nativeVersion: string = '0.0.0:0';

  getPluginHeader(): PluginHeader {
    return {
      name: 'LiveUpdate',
      methods: [
        { name: 'download', rtype: 'promise' },
        { name: 'downloadManifest', rtype: 'promise' },
        { name: 'set', rtype: 'promise' },
        { name: 'reload', rtype: 'promise' },
        { name: 'reset', rtype: 'promise' },
        { name: 'current', rtype: 'promise' },
        { name: 'list', rtype: 'promise' },
        { name: 'delete', rtype: 'promise' },
        { name: 'notifyAppReady', rtype: 'promise' }
      ]
    };
  }

  protected load(): void {
    const ctx = this.getContext();
    if (ctx === null || this.bridge === null) {
      return;
    }

    this.nativeVersion = this.resolveNativeAppVersion();
    try {
      this.store = preferences.getPreferencesSync(ctx, { name: PREF_STORE_NAME });
      const savedNative: string = String(this.store.getSync(KEY_NATIVE_APP_VERSION, ''));
      const savedActive: string = String(this.store.getSync(KEY_ACTIVE_VERSION, 'builtin'));
      const nextVersion: string = String(this.store.getSync(KEY_NEXT_VERSION, ''));
      const bootingVersion: string = String(this.store.getSync(KEY_BOOTING_VERSION, ''));

      // Store upgrade invalidation: a newly installed native binary must never be shadowed by an older OTA bundle
      if (savedNative.length > 0 && savedNative !== this.nativeVersion) {
        Logger.info(
          'LiveUpdatePlugin',
          `Native app version changed (${savedNative} -> ${this.nativeVersion}); resetting OTA state to builtin`
        );
        this.store.putSync(KEY_NATIVE_APP_VERSION, this.nativeVersion);
        this.store.putSync(KEY_ACTIVE_VERSION, 'builtin');
        this.store.putSync(KEY_NEXT_VERSION, '');
        this.store.putSync(KEY_BOOTING_VERSION, '');
        this.store.flushSync();
        this.activeVersion = 'builtin';
        return;
      }
      if (savedNative.length === 0) {
        this.store.putSync(KEY_NATIVE_APP_VERSION, this.nativeVersion);
        this.store.flushSync();
      }

      // Phase 2 rollback check: only roll back if a bundle actually booted previously without calling notifyAppReady()
      if (bootingVersion.length > 0) {
        Logger.warn(
          'LiveUpdatePlugin',
          `OTA version "${bootingVersion}" booted without notifyAppReady(); rolling back to builtin`
        );
        this.store.putSync(KEY_ACTIVE_VERSION, 'builtin');
        this.store.putSync(KEY_NEXT_VERSION, '');
        this.store.putSync(KEY_BOOTING_VERSION, '');
        this.store.flushSync();
        this.activeVersion = 'builtin';
        return;
      }

      // Phase 1 promotion: a bundle queued via set({ reload: false }) or reset({ reload: false })
      if (nextVersion === 'builtin') {
        this.bridge.localServer.setServerBasePath('');
        this.activeVersion = 'builtin';
        this.store.putSync(KEY_ACTIVE_VERSION, 'builtin');
        this.store.putSync(KEY_NEXT_VERSION, '');
        this.store.putSync(KEY_BOOTING_VERSION, '');
        this.store.flushSync();
        Logger.info('LiveUpdatePlugin', 'Applied queued reset to builtin bundle on cold start');
        return;
      }
      if (nextVersion.length > 0 && this.isValidVersionId(nextVersion)) {
        const nextDir: string = this.getBundleDir(nextVersion);
        if (this.isSafeBundleSubpath(nextDir) && fs.accessSync(`${nextDir}/index.html`)) {
          if (this.bridge.localServer.setServerBasePath(nextDir)) {
            this.activeVersion = nextVersion;
            this.store.putSync(KEY_ACTIVE_VERSION, nextVersion);
            this.store.putSync(KEY_BOOTING_VERSION, nextVersion);
            this.store.putSync(KEY_NEXT_VERSION, '');
            this.store.flushSync();
            Logger.info('LiveUpdatePlugin', `Promoted queued OTA bundle for first boot: ${nextVersion}`);
            return;
          }
        }
        // Queued bundle missing or invalid -> clear queue and fall through
        this.store.putSync(KEY_NEXT_VERSION, '');
        this.store.flushSync();
      }

      if (savedActive !== 'builtin' && this.isValidVersionId(savedActive)) {
        const bundleDir: string = this.getBundleDir(savedActive);
        if (this.isSafeBundleSubpath(bundleDir) && fs.accessSync(`${bundleDir}/index.html`)) {
          if (this.bridge.localServer.setServerBasePath(bundleDir)) {
            this.activeVersion = savedActive;
            Logger.info('LiveUpdatePlugin', `Activated verified OTA bundle: ${savedActive}`);
          }
        }
      }
    } catch (err) {
      Logger.warn('LiveUpdatePlugin', `load init warning: ${String(err)}`);
    }
  }

  private resolveNativeAppVersion(): string {
    try {
      const info: bundleManager.BundleInfo = bundleManager.getBundleInfoForSelfSync(
        bundleManager.BundleFlag.GET_BUNDLE_INFO_DEFAULT
      );
      return `${info.versionName}:${info.versionCode}`;
    } catch {
      return '0.0.0:0';
    }
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'download') {
      return this.handleDownloadZip(call);
    }
    if (methodName === 'downloadManifest') {
      return this.handleDownloadManifest(call);
    }
    if (methodName === 'set') {
      return this.handleSet(call);
    }
    if (methodName === 'reload') {
      return this.handleReload(call);
    }
    if (methodName === 'reset') {
      return this.handleReset(call);
    }
    if (methodName === 'current') {
      const bundleInfo: Record<string, Object> = {};
      bundleInfo['id'] = this.activeVersion;
      bundleInfo['version'] = this.activeVersion;
      const res: Record<string, Object> = {};
      res['version'] = this.activeVersion;
      res['native'] = this.nativeVersion;
      res['bundle'] = bundleInfo;
      res['basePath'] = this.bridge !== null ? this.bridge.localServer.getServerBasePath() : '';
      call.resolve(res);
      return;
    }
    if (methodName === 'list') {
      this.handleList(call);
      return;
    }
    if (methodName === 'delete') {
      this.handleDelete(call);
      return;
    }
    if (methodName === 'notifyAppReady') {
      return this.handleNotifyAppReady(call);
    }
    call.unimplemented(`LiveUpdate.${methodName} is not implemented on OpenHarmony`);
  }

  private isValidVersionId(version: string): boolean {
    if (
      version.length === 0 ||
      version.length > 64 ||
      version === 'builtin' ||
      version === '.' ||
      version === '..' ||
      version.includes('..') ||
      version.includes('/') ||
      version.includes('\\') ||
      version.startsWith('.')
    ) {
      return false;
    }
    return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(version);
  }

  private isValidSha256Hex(value: string): boolean {
    return /^[0-9a-fA-F]{64}$/.test(value);
  }

  private getBundlesRoot(): string {
    const ctx = this.getContext();
    return ctx !== null ? `${ctx.filesDir}/ota_bundles` : '';
  }

  private getBundleDir(version: string): string {
    return `${this.getBundlesRoot()}/${version}`;
  }

  private isSafeBundleSubpath(targetPath: string): boolean {
    const root: string = this.getBundlesRoot();
    if (root.length === 0 || targetPath.length === 0) {
      return false;
    }
    const resolved: string | null = SecurityPolicy.resolveAllowedSandboxPath(targetPath, [root], false);
    return resolved !== null && resolved !== root && resolved.startsWith(`${root}/`);
  }

  private safeRemoveDir(dirPath: string): void {
    if (!this.isSafeBundleSubpath(dirPath)) {
      Logger.warn('LiveUpdatePlugin', `Blocked unsafe rmdir outside ota_bundles: ${dirPath}`);
      return;
    }
    try {
      if (fs.accessSync(dirPath)) {
        fs.rmdirSync(dirPath);
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  private safeRemoveFile(filePath: string): void {
    if (!this.isSafeBundleSubpath(filePath)) {
      Logger.warn('LiveUpdatePlugin', `Blocked unsafe unlink outside ota_bundles: ${filePath}`);
      return;
    }
    try {
      if (fs.accessSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  private async sha256Hex(buffer: ArrayBuffer): Promise<string> {
    const md: cryptoFramework.Md = cryptoFramework.createMd('SHA256');
    await md.update({ data: new Uint8Array(buffer) });
    const digest: cryptoFramework.DataBlob = await md.digest();
    let hex: string = '';
    for (let i = 0; i < digest.data.length; i++) {
      hex += digest.data[i].toString(16).padStart(2, '0');
    }
    return hex;
  }

  private async sha256File(filePath: string): Promise<string> {
    const md: cryptoFramework.Md = cryptoFramework.createMd('SHA256');
    const file: fs.File = fs.openSync(filePath, fs.OpenMode.READ_ONLY);
    try {
      const chunk: ArrayBuffer = new ArrayBuffer(65536);
      let readLen: number = fs.readSync(file.fd, chunk);
      while (readLen > 0) {
        const view: Uint8Array = readLen === chunk.byteLength
          ? new Uint8Array(chunk)
          : new Uint8Array(chunk, 0, readLen);
        await md.update({ data: view });
        readLen = fs.readSync(file.fd, chunk);
      }
    } finally {
      fs.closeSync(file);
    }
    const digest: cryptoFramework.DataBlob = await md.digest();
    let hex: string = '';
    for (let i = 0; i < digest.data.length; i++) {
      hex += digest.data[i].toString(16).padStart(2, '0');
    }
    return hex;
  }

  private ensureDir(dirPath: string): void {
    try {
      if (!fs.accessSync(dirPath)) {
        fs.mkdirSync(dirPath, true);
      }
    } catch {
      // Already exists
    }
  }

  private isAllowedRemoteUrl(rawUrl: string, requiredOrigin?: string): boolean {
    const parsed: ParsedUrl | null = SecurityPolicy.parseUrl(rawUrl);
    if (parsed === null) {
      return false;
    }
    if (parsed.scheme !== 'https' && !(parsed.scheme === 'http' && this.bridge?.config.cleartext)) {
      return false;
    }
    const h: string = parsed.host.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      h === '0.0.0.0' ||
      h === '::' ||
      h === 'metadata.google.internal' ||
      h.startsWith('169.254.') ||
      h.startsWith('fe80:')
    ) {
      return false;
    }
    if (requiredOrigin !== undefined && requiredOrigin.length > 0 && parsed.origin !== requiredOrigin) {
      return false;
    }
    return true;
  }

  private async fetchBuffer(url: string): Promise<ArrayBuffer> {
    const req: http.HttpRequest = http.createHttp();
    try {
      const resp: http.HttpResponse = await req.request(url, {
        method: http.RequestMethod.GET,
        expectDataType: http.HttpDataType.ARRAY_BUFFER,
        connectTimeout: 20000,
        readTimeout: 60000,
        maxLimit: MAX_OTA_DOWNLOAD_BYTES
      });
      if (resp.responseCode < 200 || resp.responseCode >= 300) {
        throw new Error(`HTTP ${resp.responseCode} fetching ${url}`);
      }
      return resp.result as ArrayBuffer;
    } finally {
      req.destroy();
    }
  }

  private resolvePinnedPublicKey(call: PluginCall): string {
    // App-pinned publicKey in capacitor.config.json ALWAYS takes precedence over caller-supplied keys
    // so a compromised OTA server cannot substitute its own public key.
    if (this.bridge !== null) {
      const cfg: Record<string, Object> = this.bridge.config.getPluginConfig('LiveUpdate');
      const rawPinned: Object | undefined = cfg['publicKey'];
      if (typeof rawPinned === 'string' && rawPinned.trim().length > 0) {
        return rawPinned.trim();
      }
    }
    return (call.getString('publicKey', '') ?? '').trim();
  }

  private resolveSignatureAlgorithm(call: PluginCall): string {
    if (this.bridge !== null) {
      const cfg: Record<string, Object> = this.bridge.config.getPluginConfig('LiveUpdate');
      const rawPinnedAlg: Object | undefined = cfg['signatureAlgorithm'];
      if (typeof rawPinnedAlg === 'string' && rawPinnedAlg.trim().length > 0) {
        return rawPinnedAlg.trim();
      }
    }
    return (call.getString('signatureAlgorithm', DEFAULT_VERIFY_ALG) ?? DEFAULT_VERIFY_ALG).trim();
  }

  private decodePublicKeyDer(publicKeyInput: string): Uint8Array {
    const cleaned: string = publicKeyInput
      .replace(/-----BEGIN [A-Z0-9 ]+-----/g, '')
      .replace(/-----END [A-Z0-9 ]+-----/g, '')
      .replace(/\s+/g, '');
    if (cleaned.length === 0) {
      throw new Error('Public key is empty');
    }
    return this.base64.decodeSync(cleaned);
  }

  private async importPublicKey(publicKeyInput: string, verifyAlg: string): Promise<cryptoFramework.PubKey> {
    if (!ALLOWED_VERIFY_ALGS.has(verifyAlg)) {
      throw new Error(`Unsupported LiveUpdate signatureAlgorithm "${verifyAlg}"`);
    }
    const keyAlg: string = verifyAlg.includes('|') ? verifyAlg.split('|')[0] : verifyAlg;
    const derBytes: Uint8Array = this.decodePublicKeyDer(publicKeyInput);
    const keyGen: cryptoFramework.AsyKeyGenerator = cryptoFramework.createAsyKeyGenerator(keyAlg);
    const pair: cryptoFramework.KeyPair = await keyGen.convertKey({ data: derBytes }, null);
    return pair.pubKey;
  }

  private async verifyFileSignature(
    filePath: string,
    signatureB64: string,
    publicKeyInput: string,
    verifyAlg: string
  ): Promise<boolean> {
    const pubKey: cryptoFramework.PubKey = await this.importPublicKey(publicKeyInput, verifyAlg);
    const sigBytes: Uint8Array = this.base64.decodeSync(signatureB64.replace(/\s+/g, ''));
    const verifier: cryptoFramework.Verify = cryptoFramework.createVerify(verifyAlg);
    await verifier.init(pubKey);
    const file: fs.File = fs.openSync(filePath, fs.OpenMode.READ_ONLY);
    try {
      const chunk: ArrayBuffer = new ArrayBuffer(65536);
      let readLen: number = fs.readSync(file.fd, chunk);
      while (readLen > 0) {
        const view: Uint8Array = readLen === chunk.byteLength
          ? new Uint8Array(chunk)
          : new Uint8Array(chunk, 0, readLen);
        await verifier.update({ data: view });
        readLen = fs.readSync(file.fd, chunk);
      }
    } finally {
      fs.closeSync(file);
    }
    return await verifier.verify(null, { data: sigBytes });
  }

  private async verifyBytesSignature(
    payloadBytes: Uint8Array,
    signatureB64: string,
    publicKeyInput: string,
    verifyAlg: string
  ): Promise<boolean> {
    const pubKey: cryptoFramework.PubKey = await this.importPublicKey(publicKeyInput, verifyAlg);
    const sigBytes: Uint8Array = this.base64.decodeSync(signatureB64.replace(/\s+/g, ''));
    const verifier: cryptoFramework.Verify = cryptoFramework.createVerify(verifyAlg);
    await verifier.init(pubKey);
    await verifier.update({ data: payloadBytes });
    return await verifier.verify(null, { data: sigBytes });
  }

  private async fetchRawString(url: string): Promise<string> {
    const req: http.HttpRequest = http.createHttp();
    try {
      const resp: http.HttpResponse = await req.request(url, {
        method: http.RequestMethod.GET,
        expectDataType: http.HttpDataType.STRING,
        connectTimeout: 15000,
        readTimeout: 30000,
        maxLimit: MAX_OTA_DOWNLOAD_BYTES
      });
      if (resp.responseCode < 200 || resp.responseCode >= 300) {
        throw new Error(`HTTP ${resp.responseCode} fetching manifest`);
      }
      return String(resp.result);
    } finally {
      req.destroy();
    }
  }

  /**
   * Streaming `.zip` OTA bundle download + mandatory SHA-256 verification + native `zlib.decompressFile`.
   */
  private async handleDownloadZip(call: PluginCall): Promise<void> {
    const url: string = (call.getString('url', '') ?? '').trim();
    const version: string = (call.getString('version') ?? call.getString('id') ?? '').trim();
    const rawChecksum: string = (call.getString('checksum') ?? '').trim();
    const rawSha256: string = (call.getString('sha256') ?? '').trim();
    const expectedSha256: string = rawChecksum.length > 0 ? rawChecksum : rawSha256;
    const publicKeyInput: string = this.resolvePinnedPublicKey(call);
    const signatureB64: string = (call.getString('signature', '') ?? '').trim();
    const verifyAlg: string = this.resolveSignatureAlgorithm(call);

    if (!this.isAllowedRemoteUrl(url)) {
      call.reject('Bundle URL must use https:// (or cleartext must be enabled) and cannot target metadata/unspecified hosts', 'INVALID_URL');
      return;
    }
    if (!this.isValidVersionId(version)) {
      call.reject(`Invalid bundle version "${version}"`, 'INVALID_VERSION');
      return;
    }
    if (version === this.activeVersion) {
      call.reject(`Cannot overwrite currently active bundle version "${version}"`, 'VERSION_IN_USE');
      return;
    }
    if (!this.isValidSha256Hex(expectedSha256)) {
      call.reject('A valid 64-character hex SHA-256 checksum or sha256 is required', 'MISSING_CHECKSUM');
      return;
    }
    if (publicKeyInput.length > 0 && signatureB64.length === 0) {
      call.reject('A valid cryptographic signature is required when LiveUpdate publicKey is configured', 'MISSING_SIGNATURE');
      return;
    }

    const root: string = this.getBundlesRoot();
    this.ensureDir(root);
    const stamp: number = Date.now();
    const zipPath: string = `${root}/.__download_${version}_${stamp}.zip`;
    const stagingDir: string = `${root}/.__staging_${version}_${stamp}`;
    const finalDir: string = this.getBundleDir(version);
    if (!this.isSafeBundleSubpath(finalDir)) {
      call.reject('Resolved bundle path escaped ota_bundles sandbox', 'INVALID_VERSION');
      return;
    }

    const req: http.HttpRequest = http.createHttp();
    const zipFile: fs.File = fs.openSync(zipPath, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC);
    let zipClosed: boolean = false;
    let lastPct: number = -1;
    let totalWritten: number = 0;
    let expectedTotalSize: number = -1;
    let isCompressedResponse: boolean = false;
    let writeErrorMsg: string = '';
    let dataEnded: boolean = false;
    let resolveDataEnd: (() => void) | null = null;
    const dataEndPromise: Promise<void> = new Promise<void>((resolve: () => void) => {
      resolveDataEnd = resolve;
    });
    let waitTimerId: number | null = null;

    try {
      req.on('headersReceive', (hdrs: Object) => {
        if (typeof hdrs === 'object' && hdrs !== null) {
          const rec: Record<string, Object> = hdrs as Record<string, Object>;
          const keys: Array<string> = Object.keys(rec);
          for (let i = 0; i < keys.length; i++) {
            if (keys[i].toLowerCase() === 'content-encoding') {
              const v: string = String(rec[keys[i]] ?? '').trim().toLowerCase();
              if (v.length > 0 && v !== 'identity') {
                isCompressedResponse = true;
              }
            }
          }
        }
      });
      req.on('dataReceive', (chunk: ArrayBuffer) => {
        if (zipClosed || writeErrorMsg.length > 0 || chunk.byteLength <= 0) {
          return;
        }
        try {
          fs.writeSync(zipFile.fd, chunk);
          totalWritten += chunk.byteLength;
        } catch (wErr) {
          writeErrorMsg = String(wErr);
        }
      });
      req.on('dataEnd', () => {
        dataEnded = true;
        if (resolveDataEnd !== null) {
          resolveDataEnd();
          resolveDataEnd = null;
        }
      });
      req.on('dataReceiveProgress', (info: http.DataReceiveProgressInfo) => {
        if (info.totalSize > 0) {
          expectedTotalSize = info.totalSize;
          const pct: number = Math.min(99, Math.round((info.receiveSize / info.totalSize) * 100));
          if (pct !== lastPct) {
            lastPct = pct;
            const ev: Record<string, Object> = {};
            ev['version'] = version;
            ev['percent'] = pct;
            this.notifyListeners('download', ev);
          }
        }
      });

      const statusCode: number = await req.requestInStream(url, {
        method: http.RequestMethod.GET,
        connectTimeout: 20000,
        readTimeout: OTA_READ_TIMEOUT_MS,
        maxLimit: MAX_OTA_DOWNLOAD_BYTES
      });

      if (!dataEnded) {
        let timedOut: boolean = false;
        await Promise.race([
          dataEndPromise,
          new Promise<void>((resolve: () => void) => {
            waitTimerId = setTimeout(() => {
              waitTimerId = null;
              timedOut = true;
              resolve();
            }, OTA_READ_TIMEOUT_MS);
          })
        ]);
        if (waitTimerId !== null) {
          clearTimeout(waitTimerId);
          waitTimerId = null;
        }
        if (timedOut && !dataEnded && (isCompressedResponse || expectedTotalSize < 0 || totalWritten < expectedTotalSize)) {
          throw new Error(`Timed out waiting for OTA zip stream dataEnd after ${OTA_READ_TIMEOUT_MS}ms`);
        }
      }
      if (writeErrorMsg.length > 0) {
        throw new Error(writeErrorMsg);
      }

      fs.closeSync(zipFile);
      zipClosed = true;

      if (statusCode < 200 || statusCode >= 300) {
        throw new Error(`HTTP ${statusCode} downloading zip bundle`);
      }
      if (!isCompressedResponse && expectedTotalSize > 0 && totalWritten < expectedTotalSize) {
        throw new Error(`Incomplete zip download: received ${totalWritten} of ${expectedTotalSize} bytes`);
      }

      const actual: string = (await this.sha256File(zipPath)).toLowerCase();
      if (actual !== expectedSha256.toLowerCase()) {
        throw new Error(`Zip SHA-256 mismatch: expected ${expectedSha256}, got ${actual}`);
      }
      if (publicKeyInput.length > 0) {
        // Cryptographically bind BOTH target version and exact zip SHA-256 so an older signed zip
        // cannot be replayed under a higher version label (anti-downgrade protection).
        const sigPayloadObj: Record<string, Object> = {};
        sigPayloadObj['version'] = version;
        sigPayloadObj['sha256'] = actual;
        const canonicalPayload: string = JSON.stringify(sigPayloadObj);
        const sigValid: boolean = await this.verifyBytesSignature(
          this.textEncoder.encodeInto(canonicalPayload),
          signatureB64,
          publicKeyInput,
          verifyAlg
        );
        if (!sigValid) {
          throw new Error('INVALID_SIGNATURE: OTA zip version-bound asymmetric signature verification failed');
        }
      }

      this.ensureDir(stagingDir);
      await zlib.decompressFile(zipPath, stagingDir);

      if (!fs.accessSync(`${stagingDir}/index.html`)) {
        throw new Error('Extracted OTA zip bundle is missing index.html at root');
      }

      this.safeRemoveDir(finalDir);
      fs.renameSync(stagingDir, finalDir);
      this.safeRemoveFile(zipPath);

      const doneEv: Record<string, Object> = {};
      doneEv['version'] = version;
      doneEv['percent'] = 100;
      this.notifyListeners('download', doneEv);

      const res: Record<string, Object> = {};
      res['id'] = version;
      res['version'] = version;
      res['status'] = 'success';
      call.resolve(res);
    } catch (err) {
      if (!zipClosed) {
        try {
          fs.closeSync(zipFile);
          zipClosed = true;
        } catch {
          // ignore
        }
      }
      this.safeRemoveFile(zipPath);
      this.safeRemoveDir(stagingDir);
      Logger.error('LiveUpdatePlugin', `download zip failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'DOWNLOAD_FAILED');
    } finally {
      if (waitTimerId !== null) {
        clearTimeout(waitTimerId);
        waitTimerId = null;
      }
      req.off('headersReceive');
      req.off('dataReceive');
      req.off('dataEnd');
      req.off('dataReceiveProgress');
      req.destroy();
    }
  }

  /**
   * Differential manifest OTA download with mandatory per-file SHA-256 verification
   * and unchanged file reuse from active bundle.
   */
  private async handleDownloadManifest(call: PluginCall): Promise<void> {
    const manifestUrl: string = (call.getString('url', '') ?? '').trim();
    const parsedManifestUrl: ParsedUrl | null = SecurityPolicy.parseUrl(manifestUrl);
    if (parsedManifestUrl === null || !this.isAllowedRemoteUrl(manifestUrl)) {
      call.reject('Manifest URL must use https:// (or cleartext must be enabled) and cannot target metadata/unspecified hosts', 'INVALID_URL');
      return;
    }
    const manifestOrigin: string = parsedManifestUrl.origin;
    const publicKeyInput: string = this.resolvePinnedPublicKey(call);
    const detachedSignature: string = (call.getString('signature', '') ?? '').trim();
    const verifyAlg: string = this.resolveSignatureAlgorithm(call);
    let stagingDir: string = '';
    try {
      const rawManifestText: string = await this.fetchRawString(manifestUrl);
      const manifest: OtaManifestPayload = JSON.parse(rawManifestText) as OtaManifestPayload;
      const version: string = typeof manifest.version === 'string' ? manifest.version.trim() : '';
      if (!this.isValidVersionId(version)) {
        call.reject(`Invalid manifest version "${version}"`, 'INVALID_MANIFEST');
        return;
      }
      if (version === this.activeVersion) {
        call.reject(`Cannot overwrite currently active bundle version "${version}"`, 'VERSION_IN_USE');
        return;
      }
      const files: Array<OtaManifestFile> = Array.isArray(manifest.files) ? manifest.files : [];
      if (files.length === 0) {
        call.reject('Manifest contains no files', 'INVALID_MANIFEST');
        return;
      }
      if (publicKeyInput.length > 0) {
        const inlineSig: string = typeof manifest.signature === 'string' ? manifest.signature.trim() : '';
        if (detachedSignature.length > 0) {
          const ok: boolean = await this.verifyBytesSignature(
            this.textEncoder.encodeInto(rawManifestText),
            detachedSignature,
            publicKeyInput,
            verifyAlg
          );
          if (!ok) {
            call.reject('Manifest detached asymmetric signature verification failed', 'INVALID_SIGNATURE');
            return;
          }
        } else if (inlineSig.length > 0) {
          const canonicalEntries: Array<Array<string>> = [];
          for (let i = 0; i < files.length; i++) {
            const f: OtaManifestFile = files[i];
            const rawRel: string = typeof f.path === 'string' ? f.path.replace(/^\/+/, '') : '';
            if (/[\r\n\0]/.test(rawRel)) {
              call.reject('Manifest file path contains illegal control characters', 'INVALID_MANIFEST');
              return;
            }
            const normRel: string | null = SecurityPolicy.sanitizeRelativePath(rawRel);
            if (normRel === null || normRel.length === 0) {
              call.reject(`Unsafe file path in signed manifest: ${rawRel}`, 'INVALID_MANIFEST');
              return;
            }
            const fh: string = typeof f.sha256 === 'string' && f.sha256.trim().length > 0
              ? f.sha256.trim().toLowerCase()
              : (typeof f.checksum === 'string' ? f.checksum.trim().toLowerCase() : '');
            if (!this.isValidSha256Hex(fh)) {
              call.reject(`Missing or invalid SHA-256 checksum for signed manifest file: ${normRel}`, 'INVALID_MANIFEST');
              return;
            }
            canonicalEntries.push([normRel, fh]);
          }
          canonicalEntries.sort((a: Array<string>, b: Array<string>) => a[0].localeCompare(b[0]));
          const canonicalObj: Record<string, Object> = {};
          canonicalObj['version'] = version;
          canonicalObj['files'] = canonicalEntries;
          const canonicalPayload: string = JSON.stringify(canonicalObj);
          const ok: boolean = await this.verifyBytesSignature(
            this.textEncoder.encodeInto(canonicalPayload),
            inlineSig,
            publicKeyInput,
            verifyAlg
          );
          if (!ok) {
            call.reject('Manifest inline asymmetric signature verification failed', 'INVALID_SIGNATURE');
            return;
          }
        } else {
          call.reject('A valid cryptographic signature is required when LiveUpdate publicKey is configured', 'MISSING_SIGNATURE');
          return;
        }
      }
      const baseUrl: string = typeof manifest.baseUrl === 'string'
        ? manifest.baseUrl.replace(/\/+$/, '')
        : manifestUrl.slice(0, manifestUrl.lastIndexOf('/'));
      if (!this.isAllowedRemoteUrl(baseUrl, manifestOrigin)) {
        call.reject('Manifest baseUrl must match manifest origin and satisfy HTTPS/cleartext policy', 'INVALID_MANIFEST');
        return;
      }

      stagingDir = `${this.getBundlesRoot()}/.__staging_${version}_${Date.now()}`;
      const finalDir: string = this.getBundleDir(version);
      if (!this.isSafeBundleSubpath(finalDir)) {
        call.reject('Resolved bundle path escaped ota_bundles sandbox', 'INVALID_MANIFEST');
        return;
      }
      const activeDir: string = this.activeVersion !== 'builtin' ? this.getBundleDir(this.activeVersion) : '';
      this.ensureDir(stagingDir);

      let processedFiles: number = 0;
      let reusedFiles: number = 0;
      for (let i = 0; i < files.length; i++) {
        const entry: OtaManifestFile = files[i];
        const rawRel: string = typeof entry.path === 'string' ? entry.path.replace(/^\/+/, '') : '';
        const relPath: string | null = SecurityPolicy.sanitizeRelativePath(rawRel);
        if (relPath === null || relPath.length === 0) {
          throw new Error(`Unsafe file path in manifest: ${rawRel}`);
        }
        const rawSha: string = typeof entry.sha256 === 'string' ? entry.sha256.trim() : '';
        const rawCk: string = typeof entry.checksum === 'string' ? entry.checksum.trim() : '';
        const expectedSha: string = rawSha.length > 0 ? rawSha : rawCk;
        if (!this.isValidSha256Hex(expectedSha)) {
          throw new Error(`Missing or invalid SHA-256 checksum for manifest file: ${relPath}`);
        }

        const destFile: string = `${stagingDir}/${relPath}`;
        if (!this.isSafeBundleSubpath(destFile)) {
          throw new Error(`Manifest target escaped sandbox: ${relPath}`);
        }
        const parentIdx: number = destFile.lastIndexOf('/');
        if (parentIdx > 0) {
          this.ensureDir(destFile.slice(0, parentIdx));
        }

        // Differential reuse: if active bundle already has this exact SHA-256, copy locally instead of downloading
        let reused: boolean = false;
        if (activeDir.length > 0) {
          const prevFile: string = `${activeDir}/${relPath}`;
          try {
            if (fs.accessSync(prevFile)) {
              const prevHash: string = await this.sha256File(prevFile);
              if (prevHash.toLowerCase() === expectedSha.toLowerCase()) {
                fs.copyFileSync(prevFile, destFile);
                reused = true;
                reusedFiles += 1;
              }
            }
          } catch {
            reused = false;
          }
        }

        if (!reused) {
          const fileUrl: string = typeof entry.url === 'string' && entry.url.length > 0
            ? entry.url
            : `${baseUrl}/${relPath}`;
          if (!this.isAllowedRemoteUrl(fileUrl, manifestOrigin)) {
            throw new Error(`Blocked manifest file URL (must match manifest origin and HTTPS policy): ${relPath}`);
          }
          const data: ArrayBuffer = await this.fetchBuffer(fileUrl);
          const actual: string = await this.sha256Hex(data);
          if (actual.toLowerCase() !== expectedSha.toLowerCase()) {
            throw new Error(`SHA-256 mismatch for ${relPath}: expected ${expectedSha}, got ${actual}`);
          }
          const fd: fs.File = fs.openSync(destFile, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC);
          try {
            fs.writeSync(fd.fd, data);
          } finally {
            fs.closeSync(fd);
          }
        }

        processedFiles += 1;
        const ev: Record<string, Object> = {};
        ev['version'] = version;
        ev['percent'] = Math.round((processedFiles / files.length) * 100);
        this.notifyListeners('download', ev);
      }

      if (!fs.accessSync(`${stagingDir}/index.html`)) {
        throw new Error('Downloaded OTA bundle is missing index.html');
      }
      this.safeRemoveDir(finalDir);
      fs.renameSync(stagingDir, finalDir);
      stagingDir = '';

      const res: Record<string, Object> = {};
      res['id'] = version;
      res['version'] = version;
      res['fileCount'] = processedFiles;
      res['reusedCount'] = reusedFiles;
      call.resolve(res);
    } catch (err) {
      if (stagingDir.length > 0) {
        this.safeRemoveDir(stagingDir);
      }
      Logger.error('LiveUpdatePlugin', `downloadManifest failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'DOWNLOAD_FAILED');
    }
  }

  private async handleSet(call: PluginCall): Promise<void> {
    const version: string = (call.getString('version') ?? call.getString('id') ?? '').trim();
    if (!this.isValidVersionId(version)) {
      call.reject(`Invalid bundle version: ${version}`, 'INVALID_VERSION');
      return;
    }
    const bundleDir: string = this.getBundleDir(version);
    if (!this.isSafeBundleSubpath(bundleDir) || !fs.accessSync(`${bundleDir}/index.html`)) {
      call.reject(`Bundle "${version}" is not downloaded or missing index.html`, 'NOT_FOUND');
      return;
    }
    const shouldReload: boolean = call.getBoolean('reload', true) ?? true;
    if (!shouldReload) {
      // Queue for next cold start or explicit reload() without mutating active LocalSchemeHandler
      // (prevents mid-session mixing of old JS with new lazy chunks, and prevents premature rollback).
      if (this.store !== null) {
        this.store.putSync(KEY_NEXT_VERSION, version);
        await this.store.flush();
      }
      const deferredRes: Record<string, Object> = {};
      deferredRes['id'] = version;
      deferredRes['version'] = version;
      call.resolve(deferredRes);
      return;
    }

    if (this.bridge === null || !this.bridge.localServer.setServerBasePath(bundleDir)) {
      call.reject('Failed to switch LocalSchemeHandler base path', 'SET_FAILED');
      return;
    }
    this.activeVersion = version;
    if (this.store !== null) {
      this.store.putSync(KEY_ACTIVE_VERSION, version);
      this.store.putSync(KEY_BOOTING_VERSION, version);
      this.store.putSync(KEY_NEXT_VERSION, '');
      await this.store.flush();
    }
    this.bridge.reload();
    const res: Record<string, Object> = {};
    res['id'] = version;
    res['version'] = version;
    call.resolve(res);
  }

  private async handleReload(call: PluginCall): Promise<void> {
    if (this.store !== null && this.bridge !== null) {
      const nextVersion: string = String(this.store.getSync(KEY_NEXT_VERSION, ''));
      if (nextVersion === 'builtin') {
        this.bridge.localServer.setServerBasePath('');
        this.activeVersion = 'builtin';
        this.store.putSync(KEY_ACTIVE_VERSION, 'builtin');
        this.store.putSync(KEY_NEXT_VERSION, '');
        this.store.putSync(KEY_BOOTING_VERSION, '');
        await this.store.flush();
      } else if (nextVersion.length > 0 && this.isValidVersionId(nextVersion)) {
        const bundleDir: string = this.getBundleDir(nextVersion);
        if (this.isSafeBundleSubpath(bundleDir) && fs.accessSync(`${bundleDir}/index.html`)) {
          if (this.bridge.localServer.setServerBasePath(bundleDir)) {
            this.activeVersion = nextVersion;
            this.store.putSync(KEY_ACTIVE_VERSION, nextVersion);
            this.store.putSync(KEY_BOOTING_VERSION, nextVersion);
            this.store.putSync(KEY_NEXT_VERSION, '');
            await this.store.flush();
          }
        }
      }
    }
    if (this.bridge !== null) {
      this.bridge.reload();
    }
    call.resolve();
  }

  private async handleReset(call: PluginCall): Promise<void> {
    const shouldReload: boolean = call.getBoolean('reload', true) ?? true;
    if (!shouldReload) {
      // Queue reset to builtin for next cold start or explicit reload() so the live page's
      // currently executing JS chunks do not immediately 404 mid-session.
      if (this.store !== null) {
        this.store.putSync(KEY_NEXT_VERSION, 'builtin');
        await this.store.flush();
      }
      call.resolve();
      return;
    }
    if (this.bridge !== null) {
      this.bridge.localServer.setServerBasePath('');
    }
    this.activeVersion = 'builtin';
    if (this.store !== null) {
      this.store.putSync(KEY_ACTIVE_VERSION, 'builtin');
      this.store.putSync(KEY_NEXT_VERSION, '');
      this.store.putSync(KEY_BOOTING_VERSION, '');
      await this.store.flush();
    }
    if (this.bridge !== null) {
      this.bridge.reload();
    }
    call.resolve();
  }

  private handleList(call: PluginCall): void {
    const root: string = this.getBundlesRoot();
    const versions: Array<string> = [];
    try {
      if (root.length > 0 && fs.accessSync(root)) {
        const entries: Array<string> = fs.listFileSync(root);
        for (let i = 0; i < entries.length; i++) {
          const name: string = entries[i];
          if (!name.startsWith('.__') && this.isValidVersionId(name)) {
            versions.push(name);
          }
        }
      }
    } catch {
      // Ignore if root does not exist yet
    }
    const res: Record<string, Object> = {};
    res['bundles'] = versions;
    call.resolve(res);
  }

  private handleDelete(call: PluginCall): void {
    const version: string = (call.getString('version') ?? call.getString('id') ?? '').trim();
    if (!this.isValidVersionId(version) || version === this.activeVersion) {
      call.reject('Cannot delete active or invalid bundle version', 'INVALID_VERSION');
      return;
    }
    const dir: string = this.getBundleDir(version);
    if (!this.isSafeBundleSubpath(dir)) {
      call.reject('Refused to delete path outside ota_bundles', 'INVALID_VERSION');
      return;
    }
    try {
      this.safeRemoveDir(dir);
      call.resolve();
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), 'DELETE_FAILED');
    }
  }

  private async handleNotifyAppReady(call: PluginCall): Promise<void> {
    if (this.store !== null) {
      this.store.putSync(KEY_BOOTING_VERSION, '');
      await this.store.flush();
    }
    const bundleInfo: Record<string, Object> = {};
    bundleInfo['id'] = this.activeVersion;
    bundleInfo['version'] = this.activeVersion;
    const res: Record<string, Object> = {};
    res['version'] = this.activeVersion;
    res['bundle'] = bundleInfo;
    call.resolve(res);
  }
}
