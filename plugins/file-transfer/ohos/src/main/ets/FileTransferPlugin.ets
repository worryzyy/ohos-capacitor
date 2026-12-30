import { fileIo as fs } from '@kit.CoreFileKit';
import { http } from '@kit.NetworkKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

const PROGRESS_THROTTLE_MS: number = 100;

/**
 * 1:1 Pure ArkTS `@ohos-capacitor/file-transfer` plugin (official `@capacitor/file-transfer` v8 parity).
 * - True streaming disk download via `http.requestInStream` + `on('dataReceive')` (zero large-file OOM)
 * - True `multipart/form-data` disk-backed upload via `multiFormDataList` (`filePath` + form `params`)
 * - Real throttled (100ms) `progress` events via `dataReceiveProgress` / `dataSendProgress`
 * - Official `OS-PLUG-FLTR-0004` .. `OS-PLUG-FLTR-0011` error codes + sandbox traversal protection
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
      // Directory already exists
    }
  }

  private mapMethod(raw: string, fallback: http.RequestMethod): http.RequestMethod {
    const m: string = raw.toUpperCase();
    if (m === 'GET') {
      return http.RequestMethod.GET;
    }
    if (m === 'POST') {
      return http.RequestMethod.POST;
    }
    if (m === 'PUT') {
      return http.RequestMethod.PUT;
    }
    if (m === 'DELETE') {
      return http.RequestMethod.DELETE;
    }
    if (m === 'HEAD') {
      return http.RequestMethod.HEAD;
    }
    return fallback;
  }

  private appendQueryParams(baseUrl: string, paramsObj: Record<string, Object> | undefined, shouldEncode: boolean): string {
    if (paramsObj === undefined) {
      return baseUrl;
    }
    const keys: Array<string> = Object.keys(paramsObj);
    if (keys.length === 0) {
      return baseUrl;
    }
    const parts: Array<string> = [];
    for (let i = 0; i < keys.length; i++) {
      const k: string = keys[i];
      const v: Object | undefined = paramsObj[k];
      if (v === undefined) {
        continue;
      }
      const vals: Array<string> = Array.isArray(v)
        ? (v as Array<Object>).map((item: Object) => String(item))
        : [String(v)];
      for (let j = 0; j < vals.length; j++) {
        const encK: string = shouldEncode ? encodeURIComponent(k) : k;
        const encV: string = shouldEncode ? encodeURIComponent(vals[j]) : vals[j];
        parts.push(`${encK}=${encV}`);
      }
    }
    if (parts.length === 0) {
      return baseUrl;
    }
    const sep: string = baseUrl.includes('?') ? '&' : '?';
    return `${baseUrl}${sep}${parts.join('&')}`;
  }

  private extractHeaders(raw: Record<string, Object> | undefined): Record<string, string> {
    const out: Record<string, string> = {};
    if (raw === undefined) {
      return out;
    }
    const keys: Array<string> = Object.keys(raw);
    for (let i = 0; i < keys.length; i++) {
      const k: string = keys[i];
      const v: Object | undefined = raw[k];
      if (v !== undefined) {
        out[k] = String(v);
      }
    }
    return out;
  }

  private async handleDownload(call: PluginCall): Promise<void> {
    const rawUrl: string = (call.getString('url', '') ?? '').trim();
    const rawPath: string = (call.getString('path', '') ?? '').trim();
    if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      call.reject('Invalid server URL or URL is empty', 'OS-PLUG-FLTR-0005');
      return;
    }
    if (rawUrl.startsWith('http://') && this.bridge !== null && !this.bridge.config.cleartext) {
      call.reject('Cleartext HTTP download blocked by security policy', 'OS-PLUG-FLTR-0005');
      return;
    }
    const targetPath: string | null = this.resolveSafePath(rawPath);
    if (targetPath === null) {
      call.reject('Target path must be inside app sandbox without traversal', 'OS-PLUG-FLTR-0004');
      return;
    }

    const shouldEncode: boolean = call.getBoolean('shouldEncodeUrlParams', true) ?? true;
    const url: string = this.appendQueryParams(rawUrl, call.getObject('params'), shouldEncode);
    const headers: Record<string, string> = this.extractHeaders(call.getObject('headers'));
    const emitProgress: boolean = call.getBoolean('progress', false) ?? false;
    const method: http.RequestMethod = this.mapMethod(call.getString('method', 'GET') ?? 'GET', http.RequestMethod.GET);

    this.ensureParentDir(targetPath);
    const tempPath: string = `${targetPath}.tmp_${Date.now()}`;
    const file: fs.File = fs.openSync(tempPath, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC);
    const req: http.HttpRequest = http.createHttp();
    let lastProgressTs: number = 0;
    let totalWritten: number = 0;

    try {
      req.on('dataReceive', (chunk: ArrayBuffer) => {
        if (chunk.byteLength > 0) {
          fs.writeSync(file.fd, chunk);
          totalWritten += chunk.byteLength;
        }
      });

      if (emitProgress) {
        req.on('dataReceiveProgress', (info: http.DataReceiveProgressInfo) => {
          const now: number = Date.now();
          const complete: boolean = info.totalSize > 0 && info.receiveSize >= info.totalSize;
          if (complete || now - lastProgressTs >= PROGRESS_THROTTLE_MS) {
            lastProgressTs = now;
            const ev: Record<string, Object> = {};
            ev['type'] = 'download';
            ev['url'] = rawUrl;
            ev['bytes'] = info.receiveSize;
            ev['contentLength'] = info.totalSize > 0 ? info.totalSize : 0;
            ev['lengthComputable'] = info.totalSize > 0;
            this.notifyListeners('progress', ev);
          }
        });
      }

      const statusCode: number = await req.requestInStream(url, {
        method,
        header: headers,
        connectTimeout: call.getInt('connectTimeout', 60000) ?? 60000,
        readTimeout: call.getInt('readTimeout', 60000) ?? 60000
      });

      fs.closeSync(file);

      if (statusCode === 304) {
        try { fs.unlinkSync(tempPath); } catch { /* ignore */ }
        call.reject('HTTP 304 - Not Modified', 'OS-PLUG-FLTR-0009');
        return;
      }
      if (statusCode < 200 || statusCode >= 300) {
        try { fs.unlinkSync(tempPath); } catch { /* ignore */ }
        call.reject(`Server responded with HTTP ${statusCode}`, 'OS-PLUG-FLTR-0010');
        return;
      }

      try {
        if (fs.accessSync(targetPath)) {
          fs.unlinkSync(targetPath);
        }
      } catch {
        // Ignore if target did not exist
      }
      fs.renameSync(tempPath, targetPath);

      const out: Record<string, Object> = {};
      out['path'] = targetPath;
      out['bytes'] = totalWritten;
      call.resolve(out);
    } catch (err) {
      try { fs.closeSync(file); } catch { /* ignore */ }
      try {
        if (fs.accessSync(tempPath)) {
          fs.unlinkSync(tempPath);
        }
      } catch {
        // Ignore cleanup failure
      }
      Logger.warn('FileTransferPlugin', `downloadFile failed: ${String(err)}`);
      call.reject(String(err), 'OS-PLUG-FLTR-0008');
    } finally {
      req.off('dataReceive');
      req.off('dataReceiveProgress');
      req.destroy();
    }
  }

  private async handleUpload(call: PluginCall): Promise<void> {
    const rawUrl: string = (call.getString('url', '') ?? '').trim();
    const rawPath: string = (call.getString('path', '') ?? '').trim();
    if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      call.reject('Invalid server URL or URL is empty', 'OS-PLUG-FLTR-0005');
      return;
    }
    if (rawUrl.startsWith('http://') && this.bridge !== null && !this.bridge.config.cleartext) {
      call.reject('Cleartext HTTP upload blocked by security policy', 'OS-PLUG-FLTR-0005');
      return;
    }
    const sourcePath: string | null = this.resolveSafePath(rawPath);
    if (sourcePath === null) {
      call.reject('Source path must be inside app sandbox without traversal', 'OS-PLUG-FLTR-0004');
      return;
    }
    try {
      if (!fs.accessSync(sourcePath)) {
        call.reject(`File does not exist: ${sourcePath}`, 'OS-PLUG-FLTR-0007');
        return;
      }
    } catch {
      call.reject(`File does not exist: ${sourcePath}`, 'OS-PLUG-FLTR-0007');
      return;
    }

    const headers: Record<string, string> = this.extractHeaders(call.getObject('headers'));
    const hasExplicitContentType: boolean = Object.keys(headers).some(
      (k: string) => k.toLowerCase() === 'content-type'
    );
    const chunkedMode: boolean = call.getBoolean('chunkedMode', false) ?? false;
    const emitProgress: boolean = call.getBoolean('progress', false) ?? false;
    const fileKey: string = call.getString('fileKey', 'file') ?? 'file';
    const mimeType: string = call.getString('mimeType', 'application/octet-stream') ?? 'application/octet-stream';
    const methodStr: string = (call.getString('method', 'POST') ?? 'POST').toUpperCase();
    const method: http.RequestMethod = this.mapMethod(methodStr, http.RequestMethod.POST);
    const paramsObj: Record<string, Object> | undefined = call.getObject('params');
    const shouldEncode: boolean = call.getBoolean('shouldEncodeUrlParams', true) ?? true;
    const useMultipart: boolean = !hasExplicitContentType && (methodStr === 'POST' || methodStr === 'PUT');

    const req: http.HttpRequest = http.createHttp();
    let lastProgressTs: number = 0;

    try {
      const stat: fs.Stat = fs.statSync(sourcePath);
      const fileNameIdx: number = sourcePath.lastIndexOf('/');
      const remoteFileName: string = fileNameIdx >= 0 ? sourcePath.slice(fileNameIdx + 1) : 'upload.bin';

      if (emitProgress) {
        req.on('dataSendProgress', (info: http.DataSendProgressInfo) => {
          const now: number = Date.now();
          const complete: boolean = info.totalSize > 0 && info.sendSize >= info.totalSize;
          if (complete || now - lastProgressTs >= PROGRESS_THROTTLE_MS) {
            lastProgressTs = now;
            const ev: Record<string, Object> = {};
            ev['type'] = 'upload';
            ev['url'] = rawUrl;
            ev['bytes'] = info.sendSize;
            ev['contentLength'] = info.totalSize > 0 ? info.totalSize : stat.size;
            ev['lengthComputable'] = true;
            this.notifyListeners('progress', ev);
          }
        });
      }

      let resp: http.HttpResponse;
      if (useMultipart) {
        headers['Content-Type'] = 'multipart/form-data';
        const formList: Array<http.MultiFormData> = [];
        if (paramsObj !== undefined && !chunkedMode) {
          const pKeys: Array<string> = Object.keys(paramsObj);
          for (let i = 0; i < pKeys.length; i++) {
            const pk: string = pKeys[i];
            const pv: Object | undefined = paramsObj[pk];
            if (pv !== undefined) {
              const joined: string = Array.isArray(pv)
                ? (pv as Array<Object>).map((x: Object) => String(x)).join(',')
                : String(pv);
              formList.push({
                name: pk,
                contentType: 'text/plain',
                data: joined
              });
            }
          }
        }
        formList.push({
          name: fileKey,
          contentType: mimeType,
          filePath: sourcePath,
          remoteFileName
        });
        const targetUrl: string = chunkedMode
          ? this.appendQueryParams(rawUrl, paramsObj, shouldEncode)
          : rawUrl;
        resp = await req.request(targetUrl, {
          method,
          header: headers,
          multiFormDataList: formList,
          expectDataType: http.HttpDataType.STRING,
          connectTimeout: call.getInt('connectTimeout', 60000) ?? 60000,
          readTimeout: call.getInt('readTimeout', 60000) ?? 60000
        });
      } else {
        const buf: ArrayBuffer = new ArrayBuffer(stat.size);
        const f: fs.File = fs.openSync(sourcePath, fs.OpenMode.READ_ONLY);
        try {
          fs.readSync(f.fd, buf);
        } finally {
          fs.closeSync(f);
        }
        const targetUrl: string = this.appendQueryParams(rawUrl, paramsObj, shouldEncode);
        resp = await req.request(targetUrl, {
          method,
          header: headers,
          extraData: buf,
          expectDataType: http.HttpDataType.STRING,
          connectTimeout: call.getInt('connectTimeout', 60000) ?? 60000,
          readTimeout: call.getInt('readTimeout', 60000) ?? 60000
        });
      }

      if (resp.responseCode < 200 || resp.responseCode >= 300) {
        call.reject(`Server responded with HTTP ${resp.responseCode}`, 'OS-PLUG-FLTR-0010');
        return;
      }

      const respHeaders: Record<string, Object> = {};
      if (resp.header && typeof resp.header === 'object') {
        const rawH: Record<string, Object> = resp.header as Record<string, Object>;
        const hKeys: Array<string> = Object.keys(rawH);
        for (let i = 0; i < hKeys.length; i++) {
          const hk: string = hKeys[i];
          const hv: Object | undefined = rawH[hk];
          if (hv !== undefined) {
            respHeaders[hk] = String(hv);
          }
        }
      }

      const out: Record<string, Object> = {};
      out['bytesSent'] = stat.size;
      out['responseCode'] = String(resp.responseCode);
      out['response'] = typeof resp.result === 'string' ? resp.result : '';
      out['headers'] = respHeaders;
      call.resolve(out);
    } catch (err) {
      Logger.warn('FileTransferPlugin', `uploadFile failed: ${String(err)}`);
      call.reject(String(err), 'OS-PLUG-FLTR-0008');
    } finally {
      req.off('dataSendProgress');
      req.destroy();
    }
  }
}
