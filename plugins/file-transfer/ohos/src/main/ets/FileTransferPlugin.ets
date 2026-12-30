import { fileIo as fs } from '@kit.CoreFileKit';
import { http } from '@kit.NetworkKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/file-transfer` plugin (drop-in replacement for `@capacitor/file-transfer`).
 * Enforces sandbox path boundaries and emits `progress` events during transfer.
 */
export class FileTransferPlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'FileTransfer',
      methods: [
        { name: 'downloadFile', rtype: 'promise' },
        { name: 'uploadFile', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'downloadFile') {
      return this.handleDownload(call);
    }
    if (methodName === 'uploadFile') {
      return this.handleUpload(call);
    }
    call.unimplemented(`FileTransfer.${methodName} is not implemented on OpenHarmony`);
  }

  private resolveSafePath(rawPath: string): string | null {
    const ctx = this.getContext();
    if (ctx === null || rawPath.length === 0) {
      return null;
    }
    let clean: string = rawPath;
    if (clean.startsWith('file://')) {
      clean = clean.slice('file://'.length);
    }
    const normalized: string = clean.startsWith('/') ? clean : `${ctx.filesDir}/${clean}`;
    if (normalized.includes('..')) {
      return null;
    }
    const inFiles: boolean = normalized === ctx.filesDir || normalized.startsWith(`${ctx.filesDir}/`);
    const inCache: boolean = normalized === ctx.cacheDir || normalized.startsWith(`${ctx.cacheDir}/`);
    if (!inFiles && !inCache) {
      return null;
    }
    return normalized;
  }

  private ensureParentDir(filePath: string): void {
    const idx: number = filePath.lastIndexOf('/');
    if (idx <= 0) {
      return;
    }
    const parent: string = filePath.slice(0, idx);
    try {
      if (!fs.accessSync(parent)) {
        fs.mkdirSync(parent, true);
      }
    } catch {
      // Directory may already exist
    }
  }

  private async handleDownload(call: PluginCall): Promise<void> {
    const url: string = (call.getString('url', '') ?? '').trim();
    const rawPath: string = (call.getString('path', '') ?? '').trim();
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      call.reject('URL must use http:// or https://', 'INVALID_URL');
      return;
    }
    if (url.startsWith('http://') && this.bridge !== null && !this.bridge.config.cleartext) {
      call.reject('Cleartext HTTP download blocked by security policy', 'CLEARTEXT_BLOCKED');
      return;
    }
    const targetPath: string | null = this.resolveSafePath(rawPath);
    if (targetPath === null) {
      call.reject('Target path must be inside app sandbox (filesDir/cacheDir) without traversal', 'INVALID_PATH');
      return;
    }
    const emitProgress: boolean = call.getBoolean('progress', false) ?? false;
    const req: http.HttpRequest = http.createHttp();
    try {
      const resp: http.HttpResponse = await req.request(url, {
        method: http.RequestMethod.GET,
        expectDataType: http.HttpDataType.ARRAY_BUFFER,
        connectTimeout: call.getInt('connectTimeout', 30000) ?? 30000,
        readTimeout: call.getInt('readTimeout', 60000) ?? 60000
      });
      if (resp.responseCode < 200 || resp.responseCode >= 300) {
        call.reject(`Download HTTP error: ${resp.responseCode}`, 'HTTP_ERROR');
        return;
      }
      const buf: ArrayBuffer = resp.result as ArrayBuffer;
      this.ensureParentDir(targetPath);
      const file: fs.File = fs.openSync(targetPath, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC);
      try {
        fs.writeSync(file.fd, buf);
      } finally {
        fs.closeSync(file);
      }
      if (emitProgress) {
        const ev: Record<string, Object> = {};
        ev['type'] = 'download';
        ev['url'] = url;
        ev['bytes'] = buf.byteLength;
        ev['contentLength'] = buf.byteLength;
        ev['lengthComputable'] = true;
        this.notifyListeners('progress', ev);
      }
      const out: Record<string, Object> = {};
      out['path'] = targetPath;
      out['bytes'] = buf.byteLength;
      call.resolve(out);
    } catch (err) {
      Logger.warn('FileTransferPlugin', `downloadFile failed: ${String(err)}`);
      call.reject(String(err), 'DOWNLOAD_FAILED');
    } finally {
      req.destroy();
    }
  }

  private async handleUpload(call: PluginCall): Promise<void> {
    const url: string = (call.getString('url', '') ?? '').trim();
    const rawPath: string = (call.getString('path', '') ?? '').trim();
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      call.reject('URL must use http:// or https://', 'INVALID_URL');
      return;
    }
    if (url.startsWith('http://') && this.bridge !== null && !this.bridge.config.cleartext) {
      call.reject('Cleartext HTTP upload blocked by security policy', 'CLEARTEXT_BLOCKED');
      return;
    }
    const sourcePath: string | null = this.resolveSafePath(rawPath);
    if (sourcePath === null) {
      call.reject('Source path must be inside app sandbox (filesDir/cacheDir) without traversal', 'INVALID_PATH');
      return;
    }
    const emitProgress: boolean = call.getBoolean('progress', false) ?? false;
    const req: http.HttpRequest = http.createHttp();
    try {
      const stat: fs.Stat = fs.statSync(sourcePath);
      const buf: ArrayBuffer = new ArrayBuffer(stat.size);
      const file: fs.File = fs.openSync(sourcePath, fs.OpenMode.READ_ONLY);
      try {
        fs.readSync(file.fd, buf);
      } finally {
        fs.closeSync(file);
      }
      const headers: Record<string, string> = {};
      headers['Content-Type'] = call.getString('mimeType', 'application/octet-stream') ?? 'application/octet-stream';
      const resp: http.HttpResponse = await req.request(url, {
        method: http.RequestMethod.POST,
        header: headers,
        extraData: buf,
        expectDataType: http.HttpDataType.STRING,
        connectTimeout: call.getInt('connectTimeout', 30000) ?? 30000,
        readTimeout: call.getInt('readTimeout', 60000) ?? 60000
      });
      if (emitProgress) {
        const ev: Record<string, Object> = {};
        ev['type'] = 'upload';
        ev['url'] = url;
        ev['bytes'] = buf.byteLength;
        ev['contentLength'] = buf.byteLength;
        ev['lengthComputable'] = true;
        this.notifyListeners('progress', ev);
      }
      const out: Record<string, Object> = {};
      out['bytesSent'] = buf.byteLength;
      out['responseCode'] = String(resp.responseCode);
      out['response'] = typeof resp.result === 'string' ? resp.result : '';
      call.resolve(out);
    } catch (err) {
      Logger.warn('FileTransferPlugin', `uploadFile failed: ${String(err)}`);
      call.reject(String(err), 'UPLOAD_FAILED');
    } finally {
      req.destroy();
    }
  }
}
