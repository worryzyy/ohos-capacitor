import { deviceInfo } from '@kit.BasicServicesKit';
import { fileIo as fs } from '@kit.CoreFileKit';
import { http } from '@kit.NetworkKit';
import { rcp } from '@kit.RemoteCommunicationKit';
import { CapacitorPlugin, ErrorUtils, Logger, PluginCall, PluginHeader, SecurityPolicy } from '@ohos-capacitor/runtime';

const PROGRESS_THROTTLE_MS: number = 100;
const MAX_TRANSFER_LIMIT_BYTES: number = 100 * 1024 * 1024; // 100 MB (overrides 5 MB OS default)
const MAX_RAW_UPLOAD_BYTES: number = 32 * 1024 * 1024; // 32 MB OOM guard for non-multipart in-memory body

/**
 * 1:1 Pure ArkTS `@ohos-capacitor/file-transfer` plugin (official `@capacitor/file-transfer` v8 parity).
 * - True streaming disk download via `http.requestInStream` + `on('dataReceive')` + `on('dataEnd')` sync
 * - True `multipart/form-data` disk-backed upload via `multiFormDataList` (`filePath` + form `params`)
 * - Proper `PATCH`/custom HTTP method support via `HttpRequestOptions.customMethod` (API 23+) with explicit error below API 23
 * - Unified `SecurityPolicy.fileUriToPath` handling for HarmonyOS `file://<bundleName>/...` URIs
 * - Real throttled (100ms) `progress` events via `dataReceiveProgress` / `dataSendProgress`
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
    const clean: string = SecurityPolicy.fileUriToPath(rawPath);
    const candidate: string = clean.startsWith('/') ? clean : `${ctx.filesDir}/${clean}`;
    const allowedRoots: Array<string> = [ctx.filesDir, ctx.cacheDir];
    if (ctx.tempDir && ctx.tempDir.length > 0) {
      allowedRoots.push(ctx.tempDir);
    }
    return SecurityPolicy.resolveAllowedSandboxPath(candidate, allowedRoots, false);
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

  private mapMethodOrNull(raw: string): http.RequestMethod | null {
    switch (raw.toUpperCase()) {
      case 'GET': return http.RequestMethod.GET;
      case 'POST': return http.RequestMethod.POST;
      case 'PUT': return http.RequestMethod.PUT;
      case 'DELETE': return http.RequestMethod.DELETE;
      case 'HEAD': return http.RequestMethod.HEAD;
      case 'OPTIONS': return http.RequestMethod.OPTIONS;
      case 'TRACE': return http.RequestMethod.TRACE;
      case 'CONNECT': return http.RequestMethod.CONNECT;
      default: return null;
    }
  }

  private applyMethodOption(
    options: http.HttpRequestOptions,
    methodStr: string
  ): boolean {
    const mapped: http.RequestMethod | null = this.mapMethodOrNull(methodStr);
    if (mapped !== null) {
      options.method = mapped;
      return true;
    }
    if (deviceInfo.sdkApiVersion >= 23) {
      options.method = http.RequestMethod.POST;
      options.customMethod = methodStr;
      return true;
    }
    return false;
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

  private readFileBounded(sourcePath: string, expectedSize: number): ArrayBuffer {
    const buf: ArrayBuffer = new ArrayBuffer(expectedSize);
    const outView: Uint8Array = new Uint8Array(buf);
    const scratch: ArrayBuffer = new ArrayBuffer(Math.min(Math.max(expectedSize, 4096), 65536));
    const f: fs.File = fs.openSync(sourcePath, fs.OpenMode.READ_ONLY);
    try {
      let offset: number = 0;
      while (offset < expectedSize) {
        const n: number = fs.readSync(f.fd, scratch);
        if (n <= 0) {
          break;
        }
        const copyLen: number = Math.min(n, expectedSize - offset);
        outView.set(new Uint8Array(scratch, 0, copyLen), offset);
        offset += copyLen;
      }
      return offset === expectedSize ? buf : buf.slice(0, offset);
    } finally {
      fs.closeSync(f);
    }
  }

  private static hasCompressedContentEncoding(rawHeaders: Object): boolean {
    if (typeof rawHeaders !== 'object' || rawHeaders === null) {
      return false;
    }
    const rec: Record<string, Object> = rawHeaders as Record<string, Object>;
    const keys: Array<string> = Object.keys(rec);
    for (let i = 0; i < keys.length; i++) {
      if (keys[i].toLowerCase() === 'content-encoding') {
        const val: string = String(rec[keys[i]] ?? '').trim().toLowerCase();
        if (val.length > 0 && val !== 'identity') {
          return true;
        }
      }
    }
    return false;
  }

  private async handleDownloadWithRcp(
    call: PluginCall,
    rawUrl: string,
    url: string,
    targetPath: string,
    headers: Record<string, string>,
    methodStr: string,
    connectTimeout: number,
    readTimeout: number,
    disableRedirects: boolean,
    emitProgress: boolean
  ): Promise<void> {
    if (!canIUse('SystemCapability.Collaboration.RemoteCommunication')) {
      call.reject(
        'disableRedirects requires SystemCapability.Collaboration.RemoteCommunication (@kit.RemoteCommunicationKit)',
        'OS-PLUG-FLTR-0005'
      );
      return;
    }
    this.ensureParentDir(targetPath);
    const tempPath: string = `${targetPath}.tmp_${Date.now()}`;
    const rcpHeaders: rcp.RequestHeaders = {};
    const hKeys: Array<string> = Object.keys(headers);
    for (let i = 0; i < hKeys.length; i++) {
      rcpHeaders[hKeys[i].toLowerCase()] = headers[hKeys[i]];
    }
    let lastProgressTs: number = 0;
    const reqConfig: rcp.Configuration = {
      transfer: {
        autoRedirect: !disableRedirects,
        timeout: { connectMs: connectTimeout, transferMs: readTimeout }
      }
    };
    if (emitProgress) {
      reqConfig.tracing = {
        httpEventsHandler: {
          onDownloadProgress: (totalSize: number, transferredSize: number) => {
            const now: number = Date.now();
            const complete: boolean = totalSize > 0 && transferredSize >= totalSize;
            if (complete || now - lastProgressTs >= PROGRESS_THROTTLE_MS) {
              lastProgressTs = now;
              const ev: Record<string, Object> = {};
              ev['type'] = 'download';
              ev['url'] = rawUrl;
              ev['bytes'] = transferredSize;
              ev['contentLength'] = totalSize > 0 ? totalSize : 0;
              ev['lengthComputable'] = totalSize > 0;
              this.notifyListeners('progress', ev);
            }
          }
        }
      };
    }
    const session: rcp.Session = rcp.createSession({ requestConfiguration: reqConfig });
    try {
      const req: rcp.Request = new rcp.Request(url, methodStr, rcpHeaders);
      req.destination = { kind: 'file', file: tempPath };
      const resp: rcp.Response = await session.fetch(req);
      const statusCode: number = resp.statusCode;
      if (statusCode === 304) {
        try { if (fs.accessSync(tempPath)) fs.unlinkSync(tempPath); } catch { /* ignore */ }
        call.reject('HTTP 304 - Not Modified', 'OS-PLUG-FLTR-0009');
        return;
      }
      if (statusCode < 200 || statusCode >= 300) {
        try { if (fs.accessSync(tempPath)) fs.unlinkSync(tempPath); } catch { /* ignore */ }
        const locObj: Object | undefined = (resp.headers as Record<string, Object>)['location'];
        const locInfo: string = locObj !== undefined ? ` (Location: ${String(locObj)})` : '';
        call.reject(`Server responded with HTTP ${statusCode}${locInfo}`, 'OS-PLUG-FLTR-0010');
        return;
      }
      try {
        if (fs.accessSync(targetPath)) {
          fs.unlinkSync(targetPath);
        }
      } catch {
        // ignore
      }
      fs.renameSync(tempPath, targetPath);
      let writtenBytes: number = 0;
      try {
        writtenBytes = fs.statSync(targetPath).size;
      } catch {
        writtenBytes = 0;
      }
      const out: Record<string, Object> = {};
      out['path'] = targetPath;
      out['bytes'] = writtenBytes;
      call.resolve(out);
    } catch (err) {
      try { if (fs.accessSync(tempPath)) fs.unlinkSync(tempPath); } catch { /* ignore */ }
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('FileTransferPlugin', `RCP downloadFile failed: ${msg}`);
      call.reject(msg, 'OS-PLUG-FLTR-0008');
    } finally {
      try { session.close(); } catch { /* ignore */ }
    }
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
    const methodStr: string = (call.getString('method', 'GET') ?? 'GET').toUpperCase();

    const connectTimeout: number = call.getInt('connectTimeout', 60000) ?? 60000;
    const readTimeout: number = call.getInt('readTimeout', 60000) ?? 60000;
    const disableRedirects: boolean = call.getBoolean('disableRedirects', false) === true;
    if (disableRedirects) {
      return this.handleDownloadWithRcp(call, rawUrl, url, targetPath, headers, methodStr, connectTimeout, readTimeout, true, emitProgress);
    }
    const reqOptions: http.HttpRequestOptions = {
      header: headers,
      connectTimeout,
      readTimeout,
      maxLimit: MAX_TRANSFER_LIMIT_BYTES
    };
    if (!this.applyMethodOption(reqOptions, methodStr)) {
      call.reject(
        `HTTP method "${methodStr}" requires HarmonyOS API 23+ (current API ${deviceInfo.sdkApiVersion})`,
        'OS-PLUG-FLTR-0005'
      );
      return;
    }

    this.ensureParentDir(targetPath);
    const tempPath: string = `${targetPath}.tmp_${Date.now()}`;
    const file: fs.File = fs.openSync(tempPath, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC);
    const req: http.HttpRequest = http.createHttp();
    let fileClosed: boolean = false;
    let lastProgressTs: number = 0;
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
        if (FileTransferPlugin.hasCompressedContentEncoding(hdrs)) {
          isCompressedResponse = true;
        }
      });
      req.on('dataReceive', (chunk: ArrayBuffer) => {
        if (fileClosed || writeErrorMsg.length > 0 || chunk.byteLength <= 0) {
          return;
        }
        try {
          fs.writeSync(file.fd, chunk);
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
        }
        if (emitProgress) {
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
        }
      });

      const statusCode: number = await req.requestInStream(url, reqOptions);

      if (!dataEnded) {
        let timedOut: boolean = false;
        const waitMs: number = Math.max(5000, readTimeout);
        await Promise.race([
          dataEndPromise,
          new Promise<void>((resolve: () => void) => {
            waitTimerId = setTimeout(() => {
              waitTimerId = null;
              timedOut = true;
              resolve();
            }, waitMs);
          })
        ]);
        if (waitTimerId !== null) {
          clearTimeout(waitTimerId);
          waitTimerId = null;
        }
        if (timedOut && !dataEnded && (isCompressedResponse || expectedTotalSize < 0 || totalWritten < expectedTotalSize)) {
          throw new Error(`Timed out waiting for stream dataEnd after ${waitMs}ms`);
        }
      }
      if (writeErrorMsg.length > 0) {
        throw new Error(writeErrorMsg);
      }

      fs.closeSync(file);
      fileClosed = true;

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
      if (!isCompressedResponse && expectedTotalSize > 0 && totalWritten < expectedTotalSize) {
        try { fs.unlinkSync(tempPath); } catch { /* ignore */ }
        call.reject(`Incomplete download: received ${totalWritten} of ${expectedTotalSize} bytes`, 'OS-PLUG-FLTR-0008');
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
      if (!fileClosed) {
        try {
          fs.closeSync(file);
          fileClosed = true;
        } catch {
          // ignore
        }
      }
      try {
        if (fs.accessSync(tempPath)) {
          fs.unlinkSync(tempPath);
        }
      } catch {
        // Ignore cleanup failure
      }
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('FileTransferPlugin', `downloadFile failed: ${msg}`);
      call.reject(msg, 'OS-PLUG-FLTR-0008');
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
    const paramsObj: Record<string, Object> | undefined = call.getObject('params');
    const shouldEncode: boolean = call.getBoolean('shouldEncodeUrlParams', true) ?? true;
    const useMultipart: boolean = !hasExplicitContentType &&
      (methodStr === 'POST' || methodStr === 'PUT' || methodStr === 'PATCH');

    const connectTimeout: number = call.getInt('connectTimeout', 60000) ?? 60000;
    const readTimeout: number = call.getInt('readTimeout', 60000) ?? 60000;
    const disableRedirects: boolean = call.getBoolean('disableRedirects', false) === true;
    if (disableRedirects) {
      if (!canIUse('SystemCapability.Collaboration.RemoteCommunication')) {
        call.reject(
          'disableRedirects requires SystemCapability.Collaboration.RemoteCommunication (@kit.RemoteCommunicationKit)',
          'OS-PLUG-FLTR-0005'
        );
        return;
      }
      const rcpHeaders: rcp.RequestHeaders = {};
      const hKeys: Array<string> = Object.keys(headers);
      for (let i = 0; i < hKeys.length; i++) {
        rcpHeaders[hKeys[i].toLowerCase()] = headers[hKeys[i]];
      }
      const stat: fs.Stat = fs.statSync(sourcePath);
      const fileNameIdx: number = sourcePath.lastIndexOf('/');
      const remoteFileName: string = fileNameIdx >= 0 ? sourcePath.slice(fileNameIdx + 1) : 'upload.bin';
      let content: rcp.RequestContent;
      let targetUrl: string;
      if (useMultipart) {
        const fields: rcp.MultipartFormFields = {};
        if (paramsObj !== undefined && !chunkedMode) {
          const pKeys: Array<string> = Object.keys(paramsObj);
          for (let i = 0; i < pKeys.length; i++) {
            const pk: string = pKeys[i];
            const pv: Object | undefined = paramsObj[pk];
            if (pv !== undefined) {
              fields[pk] = Array.isArray(pv)
                ? (pv as Array<Object>).map((x: Object) => String(x)).join(',')
                : String(pv);
            }
          }
        }
        fields[fileKey] = {
          contentType: mimeType,
          remoteFileName,
          contentOrPath: sourcePath
        };
        content = new rcp.MultipartForm(fields);
        targetUrl = chunkedMode ? this.appendQueryParams(rawUrl, paramsObj, shouldEncode) : rawUrl;
      } else {
        content = new rcp.UploadFromFile(sourcePath);
        targetUrl = this.appendQueryParams(rawUrl, paramsObj, shouldEncode);
      }
      let lastRcpUpTs: number = 0;
      const upCfg: rcp.Configuration = {
        transfer: {
          autoRedirect: false,
          timeout: { connectMs: connectTimeout, transferMs: readTimeout }
        }
      };
      if (emitProgress) {
        upCfg.tracing = {
          httpEventsHandler: {
            onUploadProgress: (totalSize: number, transferredSize: number) => {
              const now: number = Date.now();
              const complete: boolean = totalSize > 0 && transferredSize >= totalSize;
              if (complete || now - lastRcpUpTs >= PROGRESS_THROTTLE_MS) {
                lastRcpUpTs = now;
                const ev: Record<string, Object> = {};
                ev['type'] = 'upload';
                ev['url'] = rawUrl;
                ev['bytes'] = transferredSize;
                ev['contentLength'] = totalSize > 0 ? totalSize : stat.size;
                ev['lengthComputable'] = true;
                this.notifyListeners('progress', ev);
              }
            }
          }
        };
      }
      const session: rcp.Session = rcp.createSession({ requestConfiguration: upCfg });
      try {
        const rcpReq: rcp.Request = new rcp.Request(targetUrl, methodStr, rcpHeaders, content);
        const resp: rcp.Response = await session.fetch(rcpReq);
        if (resp.statusCode < 200 || resp.statusCode >= 300) {
          const locObj: Object | undefined = (resp.headers as Record<string, Object>)['location'];
          const locInfo: string = locObj !== undefined ? ` (Location: ${String(locObj)})` : '';
          call.reject(`Server responded with HTTP ${resp.statusCode}${locInfo}`, 'OS-PLUG-FLTR-0010');
          return;
        }
        const respHeaders: Record<string, Object> = {};
        const rawH: Record<string, Object> = resp.headers as Record<string, Object>;
        const rhKeys: Array<string> = Object.keys(rawH);
        for (let i = 0; i < rhKeys.length; i++) {
          const hv: Object | undefined = rawH[rhKeys[i]];
          if (hv !== undefined) {
            respHeaders[rhKeys[i]] = Array.isArray(hv) ? (hv as Array<Object>).join(', ') : String(hv);
          }
        }
        const out: Record<string, Object> = {};
        out['bytesSent'] = stat.size;
        out['responseCode'] = String(resp.statusCode);
        out['response'] = resp.toString() ?? '';
        out['headers'] = respHeaders;
        call.resolve(out);
      } catch (err) {
        const msg: string = ErrorUtils.formatError(err as Object);
        Logger.warn('FileTransferPlugin', `RCP uploadFile failed: ${msg}`);
        call.reject(msg, 'OS-PLUG-FLTR-0008');
      } finally {
        try { session.close(); } catch { /* ignore */ }
      }
      return;
    }

    const reqOptions: http.HttpRequestOptions = {
      header: headers,
      expectDataType: http.HttpDataType.STRING,
      connectTimeout,
      readTimeout,
      maxLimit: MAX_TRANSFER_LIMIT_BYTES
    };
    if (!this.applyMethodOption(reqOptions, methodStr)) {
      call.reject(
        `HTTP method "${methodStr}" requires HarmonyOS API 23+ (current API ${deviceInfo.sdkApiVersion})`,
        'OS-PLUG-FLTR-0005'
      );
      return;
    }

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
        reqOptions.multiFormDataList = formList;
        const targetUrl: string = chunkedMode
          ? this.appendQueryParams(rawUrl, paramsObj, shouldEncode)
          : rawUrl;
        resp = await req.request(targetUrl, reqOptions);
      } else {
        if (stat.size > MAX_RAW_UPLOAD_BYTES) {
          call.reject(
            `Raw binary upload exceeds ${MAX_RAW_UPLOAD_BYTES} byte in-memory limit (${stat.size} bytes). Omit explicit Content-Type to use disk-backed multipart streaming upload.`,
            'OS-PLUG-FLTR-0008'
          );
          return;
        }
        reqOptions.extraData = this.readFileBounded(sourcePath, stat.size);
        const targetUrl: string = this.appendQueryParams(rawUrl, paramsObj, shouldEncode);
        resp = await req.request(targetUrl, reqOptions);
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
      call.reject(ErrorUtils.formatError(err as Object), 'OS-PLUG-FLTR-0008');
    } finally {
      req.off('dataSendProgress');
      req.destroy();
    }
  }
}
