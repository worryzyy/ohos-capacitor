import { common } from '@kit.AbilityKit';
import { fileIo } from '@kit.CoreFileKit';
import { resourceManager } from '@kit.LocalizationKit';
import { webview, WebNetErrorList } from '@kit.ArkWeb';
import { CapacitorConfig } from '../core/CapacitorConfig';
import { Logger } from '../core/Logger';
import { ParsedUrl, SecurityPolicy } from '../core/SecurityPolicy';
import { MimeResolution, MimeTypes } from './MimeTypes';
import { ByteRangeResult, RangeParser } from './RangeParser';

const CAPACITOR_FILE_PREFIX: string = '/_capacitor_file_/';
const STREAM_CHUNK_BYTES: number = 65536;

interface ResolvedAsset {
  source: 'rawfd' | 'rawfile' | 'file';
  path: string;
  size: number;
  rawPath?: string;
  rawFd?: resourceManager.RawFileDescriptor;
  bytes?: Uint8Array;
}

export class LocalSchemeHandler {
  private static readonly registeredSchemes: Set<string> = new Set<string>();
  private readonly context: common.Context;
  private readonly config: CapacitorConfig;
  private readonly policy: SecurityPolicy;
  private readonly schemeHandler: webview.WebSchemeHandler = new webview.WebSchemeHandler();
  private readonly inFlightRequests: Set<webview.WebSchemeHandlerRequest> = new Set<webview.WebSchemeHandlerRequest>();
  private serverBasePath: string = '';
  private assetBaseDir: string = 'public';
  private allowedSandboxRoots: Array<string> = [];

  constructor(context: common.Context, config: CapacitorConfig, policy: SecurityPolicy) {
    this.context = context;
    this.config = config;
    this.policy = policy;
    this.allowedSandboxRoots = this.buildDefaultSandboxRoots(context);
    this.bindHandlers();
  }

  /**
   * MUST be called before initializing any ArkWeb component (e.g. in EntryAbility.onCreate).
   * Tracks registered schemes in a Set so custom non-default schemes are supported cleanly.
   */
  static registerCustomSchemes(schemeName: string = 'capacitor', allowRemoteDisplay: boolean = false): void {
    const normalized: string = schemeName.toLowerCase();
    if (LocalSchemeHandler.registeredSchemes.has(normalized)) {
      return;
    }
    const customScheme: webview.WebCustomScheme = {
      schemeName: normalized,
      isSupportCORS: true,
      isSupportFetch: true,
      isStandard: true,
      isLocal: false,
      // Isolate display by default unless a remote `server.url` (live reload) needs to embed local assets
      isDisplayIsolated: !allowRemoteDisplay,
      isSecure: true,
      isCspBypassing: false,
      isCodeCacheSupported: true
    };
    try {
      webview.WebviewController.customizeSchemes([customScheme]);
      LocalSchemeHandler.registeredSchemes.add(normalized);
      Logger.info('LocalSchemeHandler', `Registered custom ArkWeb scheme: ${normalized}://`);
    } catch (err) {
      Logger.error('LocalSchemeHandler', `customizeSchemes(${normalized}) failed: ${String(err)}`);
    }
  }

  static resetRegisteredSchemesForTest(): void {
    LocalSchemeHandler.registeredSchemes.clear();
  }

  attachToController(controller: webview.WebviewController): void {
    controller.setWebSchemeHandler(this.config.scheme, this.schemeHandler);
    Logger.info('LocalSchemeHandler', `Attached scheme handler for ${this.config.scheme}://`);
  }

  detachFromController(controller: webview.WebviewController): void {
    try {
      controller.clearWebSchemeHandler();
    } catch (err) {
      Logger.warn('LocalSchemeHandler', `clearWebSchemeHandler warning: ${String(err)}`);
    }
    this.inFlightRequests.clear();
  }

  /**
   * Sets an alternate filesystem base directory (e.g. OTA bundle) strictly inside allowed sandbox roots.
   */
  setServerBasePath(rawPath: string): boolean {
    const trimmed: string = rawPath.trim();
    if (trimmed.length === 0) {
      this.serverBasePath = '';
      return true;
    }
    const allowed: string | null = SecurityPolicy.resolveAllowedSandboxPath(trimmed, this.allowedSandboxRoots);
    if (allowed === null) {
      Logger.warn('LocalSchemeHandler', `Rejected serverBasePath outside sandbox roots: ${rawPath}`);
      return false;
    }
    this.serverBasePath = allowed;
    return true;
  }

  getServerBasePath(): string {
    return this.serverBasePath;
  }

  /**
   * Sets the rawfile subdirectory (default `public`), rejecting traversal segments.
   */
  setAssetBaseDir(dir: string): boolean {
    const sanitized: string | null = SecurityPolicy.sanitizeRelativePath(dir);
    if (sanitized === null || sanitized.length === 0) {
      Logger.warn('LocalSchemeHandler', `Rejected invalid assetBaseDir: ${dir}`);
      return false;
    }
    this.assetBaseDir = sanitized;
    return true;
  }

  addAllowedSandboxRoot(rootDir: string): void {
    const clean: string = rootDir.replace(/\/+$/, '');
    if (clean.length > 0 && !this.allowedSandboxRoots.includes(clean)) {
      this.allowedSandboxRoots.push(clean);
    }
  }

  private buildDefaultSandboxRoots(context: common.Context): Array<string> {
    const roots: Array<string> = [];
    const candidates: Array<string> = [
      context.filesDir,
      context.cacheDir,
      context.tempDir
    ];
    for (let i = 0; i < candidates.length; i++) {
      const c: string = candidates[i];
      if (c && c.length > 0) {
        roots.push(c.replace(/\/+$/, ''));
      }
    }
    return roots;
  }

  private bindHandlers(): void {
    this.schemeHandler.onRequestStart(
      (request: webview.WebSchemeHandlerRequest, handler: webview.WebResourceHandler): boolean => {
        const url: string = request.getRequestUrl();
        if (!this.policy.usesLocalScheme(url)) {
          return false;
        }
        // Deterministically handle ALL requests on our bound custom scheme (deny unauthorized hosts with 403)
        this.inFlightRequests.add(request);
        try {
          this.serveRequest(request, handler);
        } catch (err) {
          Logger.error('LocalSchemeHandler', `Unhandled serveRequest error for ${url}: ${String(err)}`);
          this.sendSimpleStatus(request, handler, 500, 'Internal Server Error', 'Internal error');
        } finally {
          this.inFlightRequests.delete(request);
        }
        return true;
      }
    );

    this.schemeHandler.onRequestStop((request: webview.WebSchemeHandlerRequest) => {
      // Symmetrically remove from in-flight set; never add finished requests to an unbounded set
      this.inFlightRequests.delete(request);
    });
  }

  private isFrameOriginAuthorized(request: webview.WebSchemeHandlerRequest, isSandboxFile: boolean): boolean {
    const frameUrl: string = request.getFrameUrl();
    if (frameUrl && frameUrl.length > 0) {
      return this.policy.isAuthorizedBridgeOrigin(frameUrl);
    }
    const originHeader: string = this.findHeader(request, 'origin').trim();
    if (originHeader.length > 0) {
      // Explicitly reject opaque/sandboxed iframe origins (`Origin: null`)
      if (originHeader.toLowerCase() === 'null') {
        return false;
      }
      return this.policy.isAuthorizedBridgeOrigin(originHeader);
    }
    const refererHeader: string = this.findHeader(request, 'referer').trim();
    if (refererHeader.length > 0) {
      return this.policy.isAuthorizedBridgeOrigin(refererHeader);
    }
    const secFetchSite: string = this.findHeader(request, 'sec-fetch-site').trim().toLowerCase();
    if (secFetchSite.length > 0 && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
      return false;
    }
    if (request.isMainFrame()) {
      return true;
    }
    // Never allow /_capacitor_file_/ sandbox reads without a verified frame/Origin/Referer
    if (isSandboxFile) {
      return false;
    }
    // ArkWeb intermittently returns an empty getFrameUrl() for cold-start app bundle subresources
    // (e.g. initial ES module main.js / Vite chunks) before main-frame commit completes.
    return true;
  }

  private serveRequest(request: webview.WebSchemeHandlerRequest, handler: webview.WebResourceHandler): void {
    const url: string = request.getRequestUrl();
    if (!this.policy.isLocalAssetRequest(url)) {
      this.sendSimpleStatus(request, handler, 403, 'Forbidden', 'Unauthorized local origin');
      return;
    }

    const method: string = request.getRequestMethod().toUpperCase();
    const parsed: ParsedUrl | null = SecurityPolicy.parseUrl(url);
    if (parsed === null) {
      this.sendSimpleStatus(request, handler, 400, 'Bad Request', 'Malformed URL');
      return;
    }

    if (method !== 'GET' && method !== 'HEAD') {
      this.sendSimpleStatus(request, handler, 405, 'Method Not Allowed', 'Method Not Allowed');
      return;
    }

    const isSandboxFile: boolean = parsed.pathname.startsWith(CAPACITOR_FILE_PREFIX);
    if (!this.isFrameOriginAuthorized(request, isSandboxFile)) {
      Logger.warn('LocalSchemeHandler', `Blocked cross-origin local asset/file request from frame: ${request.getFrameUrl()}`);
      this.sendSimpleStatus(request, handler, 403, 'Forbidden', 'Cross-origin access denied');
      return;
    }

    let asset: ResolvedAsset | null = null;
    if (isSandboxFile) {
      asset = this.resolveSandboxFile(parsed.pathname.substring(CAPACITOR_FILE_PREFIX.length));
      if (asset === null) {
        this.sendSimpleStatus(request, handler, 403, 'Forbidden', 'File access denied or not found');
        return;
      }
    } else {
      asset = this.resolveAppAsset(parsed.pathname, request.isMainFrame());
      if (asset === null) {
        this.sendSimpleStatus(request, handler, 404, 'Not Found', 'Resource not found');
        return;
      }
    }

    try {
      const mime: MimeResolution = MimeTypes.resolve(asset.path);
      const rangeHeader: string = this.findHeader(request, 'range');
      const isHead: boolean = method === 'HEAD';

      if (rangeHeader.length > 0) {
        const range: ByteRangeResult = RangeParser.parse(rangeHeader, asset.size);
        if (range.status === 'unsatisfiable') {
          this.sendRangeNotSatisfiable(request, handler, range.contentRangeHeader);
          return;
        }
        if (range.status === 'ok') {
          this.streamAssetResponse(request, handler, 206, 'Partial Content', mime, asset, range.start, range.contentLength, isHead, range);
          return;
        }
        // `range.status === 'ignore'` (e.g. multi-range or non-bytes unit): fall through to 200 OK
      }

      this.streamAssetResponse(request, handler, 200, 'OK', mime, asset, 0, asset.size, isHead, null);
    } finally {
      this.releaseAsset(asset);
    }
  }

  private releaseAsset(asset: ResolvedAsset): void {
    if (asset.source === 'rawfd' && asset.rawPath !== undefined) {
      try {
        this.context.resourceManager.closeRawFdSync(asset.rawPath);
      } catch {
        // Ignore close errors
      }
      asset.rawFd = undefined;
    }
  }

  private resolveSandboxFile(rawSubPath: string): ResolvedAsset | null {
    const allowedPath: string | null = SecurityPolicy.resolveAllowedSandboxPath(
      '/' + rawSubPath,
      this.allowedSandboxRoots
    );
    if (allowedPath === null) {
      Logger.warn('LocalSchemeHandler', `Blocked sandbox path request outside allowed roots: ${rawSubPath}`);
      return null;
    }
    return this.statSandboxFileNoSymlinkEscape(allowedPath, this.allowedSandboxRoots);
  }

  private resolveAppAsset(rawPathname: string, isMainFrame: boolean): ResolvedAsset | null {
    const sanitized: string | null = SecurityPolicy.sanitizeRelativePath(rawPathname);
    if (sanitized === null) {
      Logger.warn('LocalSchemeHandler', `Blocked traversal attempt: ${rawPathname}`);
      return null;
    }
    const relPath: string = sanitized.length === 0 ? 'index.html' : sanitized;

    const direct: ResolvedAsset | null = this.tryLoadAppPath(relPath);
    if (direct !== null) {
      return direct;
    }

    if (!relPath.endsWith('/index.html')) {
      const dirIndex: ResolvedAsset | null = this.tryLoadAppPath(`${relPath}/index.html`);
      if (dirIndex !== null) {
        return dirIndex;
      }
    }

    const hasExtension: boolean = this.pathHasExtension(relPath);
    if (isMainFrame || !hasExtension) {
      const spaIndex: ResolvedAsset | null = this.tryLoadAppPath('index.html');
      if (spaIndex !== null) {
        return spaIndex;
      }
    }

    if (isMainFrame && this.config.errorPath.length > 0) {
      const cleanErr: string | null = SecurityPolicy.sanitizeRelativePath(this.config.errorPath);
      if (cleanErr !== null && cleanErr.length > 0) {
        return this.tryLoadAppPath(cleanErr);
      }
    }
    return null;
  }

  private tryLoadAppPath(relPath: string): ResolvedAsset | null {
    if (this.serverBasePath.length > 0) {
      const fullPath: string = `${this.serverBasePath}/${relPath}`;
      const allowed: string | null = SecurityPolicy.resolveAllowedSandboxPath(fullPath, [this.serverBasePath]);
      if (allowed !== null) {
        return this.statSandboxFileNoSymlinkEscape(allowed, [this.serverBasePath]);
      }
      return null;
    }

    const rawPath: string = `${this.assetBaseDir}/${relPath}`;
    // Prefer zero-copy streaming via RawFileDescriptor (64 KB constant RAM even for large videos)
    try {
      const rawFd: resourceManager.RawFileDescriptor = this.context.resourceManager.getRawFdSync(rawPath);
      if (rawFd !== undefined && rawFd !== null && typeof rawFd.fd === 'number' && typeof rawFd.length === 'number') {
        return {
          source: 'rawfd',
          path: relPath,
          size: rawFd.length,
          rawPath,
          rawFd
        };
      }
    } catch (fdErr) {
      Logger.debug('LocalSchemeHandler', `getRawFdSync fallback for ${rawPath}: ${String(fdErr)}`);
    }
    try {
      const bytes: Uint8Array = this.context.resourceManager.getRawFileContentSync(rawPath);
      return {
        source: 'rawfile',
        path: relPath,
        size: bytes.byteLength,
        bytes
      };
    } catch {
      return null;
    }
  }

  /**
   * Stats a filesystem path while blocking symlinks along the path to prevent sandbox escape.
   */
  private statSandboxFileNoSymlinkEscape(absPath: string, roots: Array<string>): ResolvedAsset | null {
    try {
      const lst: fileIo.Stat = fileIo.lstatSync(absPath);
      if (lst.isSymbolicLink() || !lst.isFile()) {
        Logger.warn('LocalSchemeHandler', `Rejected symlink or non-file path: ${absPath}`);
        return null;
      }
      // Verify ancestor segments inside root are also not symlinks
      let matchedRoot: string = '';
      for (let i = 0; i < roots.length; i++) {
        const r: string = roots[i].replace(/\/+$/, '');
        if (absPath.startsWith(`${r}/`)) {
          matchedRoot = r;
          break;
        }
      }
      if (matchedRoot.length > 0) {
        const rel: string = absPath.substring(matchedRoot.length + 1);
        const segs: Array<string> = rel.split('/');
        let cur: string = matchedRoot;
        for (let i = 0; i < segs.length - 1; i++) {
          cur = `${cur}/${segs[i]}`;
          const segStat: fileIo.Stat = fileIo.lstatSync(cur);
          if (segStat.isSymbolicLink()) {
            Logger.warn('LocalSchemeHandler', `Rejected symlink directory segment: ${cur}`);
            return null;
          }
        }
      }
      return {
        source: 'file',
        path: absPath,
        size: lst.size
      };
    } catch {
      return null;
    }
  }

  private streamAssetResponse(
    request: webview.WebSchemeHandlerRequest,
    handler: webview.WebResourceHandler,
    status: number,
    statusText: string,
    mime: MimeResolution,
    asset: ResolvedAsset,
    offset: number,
    length: number,
    isHead: boolean,
    range: ByteRangeResult | null
  ): void {
    if (!this.inFlightRequests.has(request)) {
      return;
    }
    try {
      // IMPORTANT: Never call resp.setUrl() on normal responses; ArkWeb treats setUrl() as a redirect target.
      const resp: webview.WebSchemeHandlerResponse = new webview.WebSchemeHandlerResponse();
      resp.setStatus(status);
      resp.setStatusText(statusText);
      resp.setMimeType(mime.mimeType);
      if (mime.encoding.length > 0) {
        resp.setEncoding(mime.encoding);
      }
      resp.setHeaderByName('Accept-Ranges', 'bytes', true);
      resp.setHeaderByName('Content-Length', String(length), true);
      resp.setHeaderByName('Cache-Control', 'no-cache', true);
      if (range !== null) {
        resp.setHeaderByName('Content-Range', range.contentRangeHeader, true);
      }

      if (isHead || length <= 0) {
        handler.didReceiveResponse(resp);
        handler.didFinish();
        return;
      }

      if (asset.source === 'rawfd' && asset.rawFd !== undefined) {
        const rawFd: resourceManager.RawFileDescriptor = asset.rawFd;
        let headersSent: boolean = false;
        try {
          handler.didReceiveResponse(resp);
          headersSent = true;
          let remaining: number = length;
          let currentOffset: number = offset;
          while (remaining > 0 && this.inFlightRequests.has(request)) {
            const chunkLen: number = Math.min(STREAM_CHUNK_BYTES, remaining);
            const buf: ArrayBuffer = new ArrayBuffer(chunkLen);
            const readBytes: number = fileIo.readSync(rawFd.fd, buf, {
              offset: rawFd.offset + currentOffset,
              length: chunkLen
            });
            if (readBytes <= 0) {
              Logger.warn('LocalSchemeHandler', `Premature EOF streaming rawfile ${asset.path} (${remaining} bytes short)`);
              handler.didFail(WebNetErrorList.ERR_FAILED);
              return;
            }
            handler.didReceiveResponseBody(readBytes === chunkLen ? buf : buf.slice(0, readBytes));
            currentOffset += readBytes;
            remaining -= readBytes;
          }
          if (this.inFlightRequests.has(request)) {
            handler.didFinish();
          }
        } catch (rawStreamErr) {
          Logger.error('LocalSchemeHandler', `RawFD stream failure for ${asset.path}: ${String(rawStreamErr)}`);
          if (!headersSent) {
            this.sendSimpleStatus(request, handler, 500, 'Internal Server Error', 'Failed to read rawfile asset');
          } else if (this.inFlightRequests.has(request)) {
            try {
              handler.didFail(WebNetErrorList.ERR_FAILED);
            } catch {
              // ignore if already stopped
            }
          }
        }
        return;
      }

      if (asset.source === 'rawfile' && asset.bytes !== undefined) {
        handler.didReceiveResponse(resp);
        let pos: number = offset;
        const endPos: number = offset + length;
        while (pos < endPos && this.inFlightRequests.has(request)) {
          const chunkLen: number = Math.min(STREAM_CHUNK_BYTES, endPos - pos);
          const sliced: Uint8Array = asset.bytes.slice(pos, pos + chunkLen);
          handler.didReceiveResponseBody(sliced.buffer.slice(sliced.byteOffset, sliced.byteOffset + sliced.byteLength));
          pos += chunkLen;
        }
        if (this.inFlightRequests.has(request)) {
          handler.didFinish();
        }
        return;
      }

      // Stream sandbox file in 64KB chunks without allocating whole-file ArrayBuffers
      let file: fileIo.File | null = null;
      let headersSent: boolean = false;
      try {
        file = fileIo.openSync(asset.path, fileIo.OpenMode.READ_ONLY);
        handler.didReceiveResponse(resp);
        headersSent = true;
        let remaining: number = length;
        let currentOffset: number = offset;
        while (remaining > 0 && this.inFlightRequests.has(request)) {
          const chunkLen: number = Math.min(STREAM_CHUNK_BYTES, remaining);
          const buf: ArrayBuffer = new ArrayBuffer(chunkLen);
          const readBytes: number = fileIo.readSync(file.fd, buf, { offset: currentOffset, length: chunkLen });
          if (readBytes <= 0) {
            // Premature EOF after Content-Length header was committed -> explicitly fail stream
            Logger.warn('LocalSchemeHandler', `Premature EOF streaming ${asset.path} (${remaining} bytes short)`);
            handler.didFail(WebNetErrorList.ERR_FAILED);
            return;
          }
          handler.didReceiveResponseBody(readBytes === chunkLen ? buf : buf.slice(0, readBytes));
          currentOffset += readBytes;
          remaining -= readBytes;
        }
        if (this.inFlightRequests.has(request)) {
          handler.didFinish();
        }
      } catch (streamErr) {
        Logger.error('LocalSchemeHandler', `Stream failure for ${asset.path}: ${String(streamErr)}`);
        if (!headersSent) {
          this.sendSimpleStatus(request, handler, 500, 'Internal Server Error', 'Failed to read asset');
        } else if (this.inFlightRequests.has(request)) {
          try {
            handler.didFail(WebNetErrorList.ERR_FAILED);
          } catch {
            // ignore if already stopped
          }
        }
      } finally {
        if (file !== null) {
          try {
            fileIo.closeSync(file);
          } catch {
            // ignore close error
          }
        }
      }
    } catch (err) {
      Logger.warn('LocalSchemeHandler', `Response stream aborted: ${String(err)}`);
      if (this.inFlightRequests.has(request)) {
        try {
          handler.didFail(WebNetErrorList.ERR_FAILED);
        } catch {
          // ignore if handler already finalized
        }
      }
    }
  }

  private sendRangeNotSatisfiable(
    request: webview.WebSchemeHandlerRequest,
    handler: webview.WebResourceHandler,
    contentRange: string
  ): void {
    if (!this.inFlightRequests.has(request)) {
      return;
    }
    try {
      const resp: webview.WebSchemeHandlerResponse = new webview.WebSchemeHandlerResponse();
      resp.setStatus(416);
      resp.setStatusText('Range Not Satisfiable');
      resp.setMimeType('text/plain');
      resp.setEncoding('utf-8');
      resp.setHeaderByName('Content-Range', contentRange, true);
      handler.didReceiveResponse(resp);
      handler.didFinish();
    } catch (err) {
      Logger.warn('LocalSchemeHandler', `416 response failed: ${String(err)}`);
    }
  }

  private sendSimpleStatus(
    request: webview.WebSchemeHandlerRequest,
    handler: webview.WebResourceHandler,
    status: number,
    statusText: string,
    message: string
  ): void {
    if (!this.inFlightRequests.has(request)) {
      return;
    }
    try {
      const resp: webview.WebSchemeHandlerResponse = new webview.WebSchemeHandlerResponse();
      resp.setStatus(status);
      resp.setStatusText(statusText);
      resp.setMimeType('text/plain');
      resp.setEncoding('utf-8');
      const bytes: Uint8Array = this.encodeUtf8(message);
      resp.setHeaderByName('Content-Length', String(bytes.byteLength), true);
      handler.didReceiveResponse(resp);
      handler.didReceiveResponseBody(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      handler.didFinish();
    } catch (err) {
      Logger.warn('LocalSchemeHandler', `Error response ${status} failed: ${String(err)}`);
    }
  }

  private findHeader(request: webview.WebSchemeHandlerRequest, nameLower: string): string {
    const headers: Array<webview.WebHeader> = request.getHeader();
    for (let i = 0; i < headers.length; i++) {
      if (headers[i].headerKey.toLowerCase() === nameLower) {
        return headers[i].headerValue;
      }
    }
    return '';
  }

  private pathHasExtension(relPath: string): boolean {
    const slashIdx: number = relPath.lastIndexOf('/');
    const dotIdx: number = relPath.lastIndexOf('.');
    return dotIdx > slashIdx && dotIdx < relPath.length - 1;
  }

  private encodeUtf8(str: string): Uint8Array {
    const out: Array<number> = [];
    for (let i = 0; i < str.length; i++) {
      const code: number = str.charCodeAt(i);
      if (code < 0x80) {
        out.push(code);
      } else if (code < 0x800) {
        out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else {
        out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      }
    }
    return new Uint8Array(out);
  }
}
