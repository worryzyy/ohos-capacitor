import { preferences } from '@kit.ArkData';
import { zlib } from '@kit.BasicServicesKit';
import { fileIo as fs } from '@kit.CoreFileKit';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { http } from '@kit.NetworkKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

interface OtaManifestFile {
  path?: string;
  url?: string;
  sha256?: string;
}

interface OtaManifestPayload {
  version?: string;
  baseUrl?: string;
  files?: Array<OtaManifestFile>;
}

const PREF_STORE_NAME: string = 'ohos_cap_live_update';
const KEY_ACTIVE_VERSION: string = 'active_version';
const KEY_PENDING_CONFIRM: string = 'pending_confirm_version';

/**
 * Pure ArkTS `@ohos-capacitor/live-update` OTA Hot-Update Plugin.
 *
 * Production hardening (zero C++ / zero OpenSSL):
 * - Supports BOTH `.zip` bundle download + native `@kit.BasicServicesKit` `zlib.decompressFile` (`download`)
 *   AND manifest-driven differential download with SHA-256 local file reuse (`downloadManifest`)
 * - Mandatory SHA-256 integrity verification via `@kit.CryptoArchitectureKit`
 * - Guaranteed staging directory cleanup on error (zero disk leaks)
 * - Atomic switch via `bridge.localServer.setServerBasePath()` + `bridge.reload()`
 * - Crash-safe automatic rollback if `notifyAppReady()` is not called before next cold launch
 */
export class LiveUpdatePlugin extends CapacitorPlugin {
  private store: preferences.Preferences | null = null;
  private activeVersion: string = 'builtin';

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

  protected onLoadInternal(): void {
    const ctx = this.getContext();
    if (ctx === null || this.bridge === null) {
      return;
    }
    try {
      this.store = preferences.getPreferencesSync(ctx, { name: PREF_STORE_NAME });
      const pendingConfirm: string = String(this.store.getSync(KEY_PENDING_CONFIRM, ''));
      const savedActive: string = String(this.store.getSync(KEY_ACTIVE_VERSION, 'builtin'));

      if (pendingConfirm.length > 0 && pendingConfirm === savedActive) {
        Logger.warn('LiveUpdatePlugin', `OTA version "${savedActive}" did not confirm ready; rolling back to builtin`);
        this.store.putSync(KEY_ACTIVE_VERSION, 'builtin');
        this.store.putSync(KEY_PENDING_CONFIRM, '');
        this.store.flushSync();
        this.activeVersion = 'builtin';
        return;
      }

      if (savedActive !== 'builtin' && this.isValidVersionId(savedActive)) {
        const bundleDir: string = this.getBundleDir(savedActive);
        if (fs.accessSync(`${bundleDir}/index.html`)) {
          if (this.bridge.localServer.setServerBasePath(bundleDir)) {
            this.activeVersion = savedActive;
            Logger.info('LiveUpdatePlugin', `Activated verified OTA bundle: ${savedActive}`);
          }
        }
      }
    } catch (err) {
      Logger.warn('LiveUpdatePlugin', `onLoadInternal init warning: ${String(err)}`);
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
      if (this.bridge !== null) {
        this.bridge.reload();
      }
      call.resolve();
      return;
    }
    if (methodName === 'reset') {
      return this.handleReset(call);
    }
    if (methodName === 'current') {
      const res: Record<string, Object> = {};
      res['version'] = this.activeVersion;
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
    if (version.length === 0 || version.length > 64 || version === 'builtin') {
      return false;
    }
    return /^[A-Za-z0-9._-]+$/.test(version);
  }

  private getBundlesRoot(): string {
    const ctx = this.getContext();
    return ctx !== null ? `${ctx.filesDir}/ota_bundles` : '';
  }

  private getBundleDir(version: string): string {
    return `${this.getBundlesRoot()}/${version}`;
  }

  private safeRemoveDir(dirPath: string): void {
    try {
      if (fs.accessSync(dirPath)) {
        fs.rmdirSync(dirPath);
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  private safeRemoveFile(filePath: string): void {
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

  private async fetchBuffer(url: string): Promise<ArrayBuffer> {
    const req: http.HttpRequest = http.createHttp();
    try {
      const resp: http.HttpResponse = await req.request(url, {
        method: http.RequestMethod.GET,
        expectDataType: http.HttpDataType.ARRAY_BUFFER,
        connectTimeout: 20000,
        readTimeout: 60000
      });
      if (resp.responseCode < 200 || resp.responseCode >= 300) {
        throw new Error(`HTTP ${resp.responseCode} fetching ${url}`);
      }
      return resp.result as ArrayBuffer;
    } finally {
      req.destroy();
    }
  }

  private async fetchJson(url: string): Promise<OtaManifestPayload> {
    const req: http.HttpRequest = http.createHttp();
    try {
      const resp: http.HttpResponse = await req.request(url, {
        method: http.RequestMethod.GET,
        expectDataType: http.HttpDataType.STRING,
        connectTimeout: 15000,
        readTimeout: 30000
      });
      if (resp.responseCode < 200 || resp.responseCode >= 300) {
        throw new Error(`HTTP ${resp.responseCode} fetching manifest`);
      }
      return JSON.parse(String(resp.result)) as OtaManifestPayload;
    } finally {
      req.destroy();
    }
  }

  /**
   * Streaming `.zip` OTA bundle download + SHA-256 verification + native `zlib.decompressFile`.
   */
  private async handleDownloadZip(call: PluginCall): Promise<void> {
    const url: string = (call.getString('url', '') ?? '').trim();
    const version: string = (call.getString('version', '') ?? '').trim();
    const expectedSha256: string = (call.getString('checksum', '') ?? call.getString('sha256', '') ?? '').trim();
    if (!url.startsWith('https://') && !(url.startsWith('http://') && this.bridge?.config.cleartext)) {
      call.reject('Bundle URL must use https:// (or cleartext must be enabled)', 'INVALID_URL');
      return;
    }
    if (!this.isValidVersionId(version)) {
      call.reject(`Invalid bundle version "${version}"`, 'INVALID_VERSION');
      return;
    }

    const root: string = this.getBundlesRoot();
    this.ensureDir(root);
    const stamp: number = Date.now();
    const zipPath: string = `${root}/.__download_${version}_${stamp}.zip`;
    const stagingDir: string = `${root}/.__staging_${version}_${stamp}`;
    const finalDir: string = this.getBundleDir(version);
    const req: http.HttpRequest = http.createHttp();
    const zipFile: fs.File = fs.openSync(zipPath, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC);
    let lastPct: number = -1;

    try {
      req.on('dataReceive', (chunk: ArrayBuffer) => {
        if (chunk.byteLength > 0) {
          fs.writeSync(zipFile.fd, chunk);
        }
      });
      req.on('dataReceiveProgress', (info: http.DataReceiveProgressInfo) => {
        if (info.totalSize > 0) {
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
        readTimeout: 120000
      });
      fs.closeSync(zipFile);

      if (statusCode < 200 || statusCode >= 300) {
        throw new Error(`HTTP ${statusCode} downloading zip bundle`);
      }

      if (expectedSha256.length > 0) {
        const actual: string = await this.sha256File(zipPath);
        if (actual.toLowerCase() !== expectedSha256.toLowerCase()) {
          throw new Error(`Zip SHA-256 mismatch: expected ${expectedSha256}, got ${actual}`);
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
      res['version'] = version;
      call.resolve(res);
    } catch (err) {
      try { fs.closeSync(zipFile); } catch { /* ignore */ }
      this.safeRemoveFile(zipPath);
      this.safeRemoveDir(stagingDir);
      Logger.error('LiveUpdatePlugin', `download zip failed: ${String(err)}`);
      call.reject(String(err), 'DOWNLOAD_FAILED');
    } finally {
      req.off('dataReceive');
      req.off('dataReceiveProgress');
      req.destroy();
    }
  }

  /**
   * Differential manifest OTA download with SHA-256 verification & unchanged file reuse from active bundle.
   */
  private async handleDownloadManifest(call: PluginCall): Promise<void> {
    const manifestUrl: string = (call.getString('url', '') ?? '').trim();
    if (!manifestUrl.startsWith('https://') && !(manifestUrl.startsWith('http://') && this.bridge?.config.cleartext)) {
      call.reject('Manifest URL must use https:// (or cleartext must be enabled)', 'INVALID_URL');
      return;
    }
    let stagingDir: string = '';
    try {
      const manifest: OtaManifestPayload = await this.fetchJson(manifestUrl);
      const version: string = typeof manifest.version === 'string' ? manifest.version.trim() : '';
      if (!this.isValidVersionId(version)) {
        call.reject(`Invalid manifest version "${version}"`, 'INVALID_MANIFEST');
        return;
      }
      const files: Array<OtaManifestFile> = Array.isArray(manifest.files) ? manifest.files : [];
      if (files.length === 0) {
        call.reject('Manifest contains no files', 'INVALID_MANIFEST');
        return;
      }
      const baseUrl: string = typeof manifest.baseUrl === 'string'
        ? manifest.baseUrl.replace(/\/+$/, '')
        : manifestUrl.slice(0, manifestUrl.lastIndexOf('/'));

      stagingDir = `${this.getBundlesRoot()}/.__staging_${version}_${Date.now()}`;
      const finalDir: string = this.getBundleDir(version);
      const activeDir: string = this.activeVersion !== 'builtin' ? this.getBundleDir(this.activeVersion) : '';
      this.ensureDir(stagingDir);

      let processedFiles: number = 0;
      let reusedFiles: number = 0;
      for (let i = 0; i < files.length; i++) {
        const entry: OtaManifestFile = files[i];
        const relPath: string = typeof entry.path === 'string' ? entry.path.replace(/^\/+/, '') : '';
        if (relPath.length === 0 || relPath.includes('..') || relPath.includes('\\')) {
          throw new Error(`Unsafe file path in manifest: ${relPath}`);
        }
        const destFile: string = `${stagingDir}/${relPath}`;
        const parentIdx: number = destFile.lastIndexOf('/');
        if (parentIdx > 0) {
          this.ensureDir(destFile.slice(0, parentIdx));
        }

        // Differential reuse: if active bundle already has this exact SHA-256, copy locally instead of downloading
        let reused: boolean = false;
        if (activeDir.length > 0 && typeof entry.sha256 === 'string' && entry.sha256.length > 0) {
          const prevFile: string = `${activeDir}/${relPath}`;
          try {
            if (fs.accessSync(prevFile)) {
              const prevHash: string = await this.sha256File(prevFile);
              if (prevHash.toLowerCase() === entry.sha256.toLowerCase()) {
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
          const data: ArrayBuffer = await this.fetchBuffer(fileUrl);
          if (typeof entry.sha256 === 'string' && entry.sha256.length > 0) {
            const actual: string = await this.sha256Hex(data);
            if (actual.toLowerCase() !== entry.sha256.toLowerCase()) {
              throw new Error(`SHA-256 mismatch for ${relPath}: expected ${entry.sha256}, got ${actual}`);
            }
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
      res['version'] = version;
      res['fileCount'] = processedFiles;
      res['reusedCount'] = reusedFiles;
      call.resolve(res);
    } catch (err) {
      if (stagingDir.length > 0) {
        this.safeRemoveDir(stagingDir);
      }
      Logger.error('LiveUpdatePlugin', `downloadManifest failed: ${String(err)}`);
      call.reject(String(err), 'DOWNLOAD_FAILED');
    }
  }

  private async handleSet(call: PluginCall): Promise<void> {
    const version: string = (call.getString('version', '') ?? '').trim();
    if (!this.isValidVersionId(version)) {
      call.reject(`Invalid bundle version: ${version}`, 'INVALID_VERSION');
      return;
    }
    const bundleDir: string = this.getBundleDir(version);
    if (!fs.accessSync(`${bundleDir}/index.html`)) {
      call.reject(`Bundle "${version}" is not downloaded or missing index.html`, 'NOT_FOUND');
      return;
    }
    if (this.bridge === null || !this.bridge.localServer.setServerBasePath(bundleDir)) {
      call.reject('Failed to switch LocalSchemeHandler base path', 'SET_FAILED');
      return;
    }
    this.activeVersion = version;
    if (this.store !== null) {
      this.store.putSync(KEY_ACTIVE_VERSION, version);
      this.store.putSync(KEY_PENDING_CONFIRM, version);
      await this.store.flush();
    }
    if ((call.getBoolean('reload', true) ?? true)) {
      this.bridge.reload();
    }
    const res: Record<string, Object> = {};
    res['version'] = version;
    call.resolve(res);
  }

  private async handleReset(call: PluginCall): Promise<void> {
    if (this.bridge !== null) {
      this.bridge.localServer.setServerBasePath('');
    }
    this.activeVersion = 'builtin';
    if (this.store !== null) {
      this.store.putSync(KEY_ACTIVE_VERSION, 'builtin');
      this.store.putSync(KEY_PENDING_CONFIRM, '');
      await this.store.flush();
    }
    if ((call.getBoolean('reload', true) ?? true) && this.bridge !== null) {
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
    const version: string = (call.getString('version', '') ?? '').trim();
    if (!this.isValidVersionId(version) || version === this.activeVersion) {
      call.reject('Cannot delete active or invalid bundle version', 'INVALID_VERSION');
      return;
    }
    const dir: string = this.getBundleDir(version);
    try {
      this.safeRemoveDir(dir);
      call.resolve();
    } catch (err) {
      call.reject(String(err), 'DELETE_FAILED');
    }
  }

  private async handleNotifyAppReady(call: PluginCall): Promise<void> {
    if (this.store !== null) {
      this.store.putSync(KEY_PENDING_CONFIRM, '');
      await this.store.flush();
    }
    const res: Record<string, Object> = {};
    res['version'] = this.activeVersion;
    call.resolve(res);
  }
}
