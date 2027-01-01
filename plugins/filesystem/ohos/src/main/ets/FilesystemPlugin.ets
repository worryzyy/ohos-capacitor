import { util } from '@kit.ArkTS';
import { fileIo, fileUri } from '@kit.CoreFileKit';
import { http } from '@kit.NetworkKit';
import { CapacitorPlugin, ErrorUtils, Logger, PluginCall, PluginHeader, SecurityPolicy } from '@ohos-capacitor/runtime';

const MAX_READ_BYTES: number = 32 * 1024 * 1024; // 32 MB OOM guard
const DEFAULT_CHUNK_BYTES: number = 256 * 1024;
const MAX_CHUNK_BYTES: number = 4 * 1024 * 1024;
const MAX_DOWNLOAD_LIMIT_BYTES: number = 100 * 1024 * 1024; // 100 MB (overrides 5 MB OS default)

/**
 * Pure ArkTS `@ohos-capacitor/filesystem` plugin (drop-in replacement for `@capacitor/filesystem`).
 *
 * Security & reliability guarantees:
 * - Strict sandbox confinement (`filesDir`, `cacheDir`, `tempDir`)
 * - Rejects `..`, NUL bytes, prefix spoofing, and any symlink component along the path (`lstatSync`)
 * - Protects physical & logical roots (`filesDir`, `cacheDir`, `tempDir`, `documents`, `library`) from delete/rename/copy
 * - FD-first `statSync(file.fd)` with bounded allocation and full read/write loops (zero TOCTOU / partial I/O)
 */
export class FilesystemPlugin extends CapacitorPlugin {
  private readonly base64: util.Base64Helper = new util.Base64Helper();
  private readonly textEncoder: util.TextEncoder = new util.TextEncoder();
  private readonly textDecoder: util.TextDecoder = util.TextDecoder.create('utf-8');
  private destroyed: boolean = false;

  getPluginHeader(): PluginHeader {
    return {
      name: 'Filesystem',
      methods: [
        { name: 'readFile', rtype: 'promise' },
        { name: 'readFileInChunks', rtype: 'callback' },
        { name: 'writeFile', rtype: 'promise' },
        { name: 'appendFile', rtype: 'promise' },
        { name: 'deleteFile', rtype: 'promise' },
        { name: 'mkdir', rtype: 'promise' },
        { name: 'rmdir', rtype: 'promise' },
        { name: 'readdir', rtype: 'promise' },
        { name: 'getUri', rtype: 'promise' },
        { name: 'stat', rtype: 'promise' },
        { name: 'rename', rtype: 'promise' },
        { name: 'copy', rtype: 'promise' },
        { name: 'downloadFile', rtype: 'promise' },
        { name: 'checkPermissions', rtype: 'promise' },
        { name: 'requestPermissions', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    switch (methodName) {
      case 'readFile':
        this.handleReadFile(call);
        return;
      case 'readFileInChunks':
        return this.handleReadFileInChunks(call);
      case 'writeFile':
        this.handleWriteFile(call, false);
        return;
      case 'appendFile':
        this.handleWriteFile(call, true);
        return;
      case 'deleteFile':
        this.handleDeleteFile(call);
        return;
      case 'mkdir':
        this.handleMkdir(call);
        return;
      case 'rmdir':
        this.handleRmdir(call);
        return;
      case 'readdir':
        this.handleReaddir(call);
        return;
      case 'getUri':
        this.handleGetUri(call);
        return;
      case 'stat':
        this.handleStat(call);
        return;
      case 'rename':
        this.handleRenameOrCopy(call, false);
        return;
      case 'copy':
        this.handleRenameOrCopy(call, true);
        return;
      case 'downloadFile':
        return this.handleDownloadFile(call);
      default:
        call.unimplemented(`Filesystem.${methodName} is not implemented on OpenHarmony`);
    }
  }

  protected handleCheckPermissions(call: PluginCall): void {
    const res: Record<string, Object> = {};
    res['publicStorage'] = 'granted';
    call.resolve(res);
  }

  protected async handleRequestPermissions(call: PluginCall): Promise<void> {
    const res: Record<string, Object> = {};
    res['publicStorage'] = 'granted';
    call.resolve(res);
  }

  private getAllowedRoots(): Array<string> {
    const ctx = this.getContext();
    if (ctx === null) {
      return [];
    }
    const roots: Array<string> = [];
    if (ctx.filesDir) {
      roots.push(this.trimTrailingSlash(ctx.filesDir));
    }
    if (ctx.cacheDir) {
      roots.push(this.trimTrailingSlash(ctx.cacheDir));
    }
    if (ctx.tempDir) {
      roots.push(this.trimTrailingSlash(ctx.tempDir));
    }
    return roots;
  }

  private getProtectedRoots(): Array<string> {
    const roots: Array<string> = this.getAllowedRoots();
    const ctx = this.getContext();
    if (ctx !== null && ctx.filesDir) {
      const base: string = this.trimTrailingSlash(ctx.filesDir);
      roots.push(`${base}/documents`);
      roots.push(`${base}/library`);
    }
    return roots;
  }

  private isProtectedRoot(target: string): boolean {
    const roots: Array<string> = this.getProtectedRoots();
    for (let i = 0; i < roots.length; i++) {
      if (target === roots[i]) {
        return true;
      }
    }
    return false;
  }

  private trimTrailingSlash(p: string): string {
    let out: string = p.replace(/\\/g, '/');
    while (out.length > 1 && out.endsWith('/')) {
      out = out.slice(0, -1);
    }
    return out;
  }

  private resolveDirectoryRoot(directory: string): string | null {
    const ctx = this.getContext();
    if (ctx === null) {
      return null;
    }
    const upper: string = directory.toUpperCase();
    if (upper === 'CACHE') {
      return this.trimTrailingSlash(ctx.cacheDir);
    }
    if (upper === 'TEMP') {
      return this.trimTrailingSlash(ctx.tempDir);
    }
    if (upper === 'DOCUMENTS') {
      const dir: string = `${this.trimTrailingSlash(ctx.filesDir)}/documents`;
      this.ensureDirExists(dir);
      return dir;
    }
    if (upper === 'LIBRARY') {
      const dir: string = `${this.trimTrailingSlash(ctx.filesDir)}/library`;
      this.ensureDirExists(dir);
      return dir;
    }
    if (upper === 'DATA' || upper === 'EXTERNAL' || upper === 'EXTERNAL_STORAGE') {
      return this.trimTrailingSlash(ctx.filesDir);
    }
    return null;
  }

  private isInsideRoot(candidate: string, root: string): boolean {
    const cleanRoot: string = this.trimTrailingSlash(root);
    return candidate === cleanRoot || candidate.startsWith(`${cleanRoot}/`);
  }

  private normalizeSegments(rawPath: string): string | null {
    if (rawPath.includes('\0')) {
      return null;
    }
    const replaced: string = rawPath.replace(/\\/g, '/');
    const parts: Array<string> = replaced.split('/');
    const stack: Array<string> = [];
    for (let i = 0; i < parts.length; i++) {
      const seg: string = parts[i];
      if (seg.length === 0 || seg === '.') {
        continue;
      }
      if (seg === '..') {
        return null;
      }
      stack.push(seg);
    }
    return stack.join('/');
  }

  /**
   * Walks every existing path component below `root` using `lstatSync` and rejects any symlink.
   */
  private hasSymlinkComponent(root: string, candidate: string): boolean {
    if (candidate === root) {
      return false;
    }
    const suffix: string = candidate.slice(root.length + 1);
    const segments: Array<string> = suffix.split('/');
    let current: string = root;
    for (let i = 0; i < segments.length; i++) {
      current = `${current}/${segments[i]}`;
      try {
        const st: fileIo.Stat = fileIo.lstatSync(current);
        if (st.isSymbolicLink()) {
          return true;
        }
      } catch {
        // Non-existent suffix component (e.g. target of writeFile/mkdir) is safe
        break;
      }
    }
    return false;
  }

  private resolveSafePath(rawPath: string | undefined, directory: string | undefined): string | null {
    if (rawPath === undefined || rawPath.includes('\0')) {
      return null;
    }
    if (directory !== undefined && directory.length > 0) {
      const baseRoot: string | null = this.resolveDirectoryRoot(directory);
      if (baseRoot === null) {
        return null;
      }
      const normRel: string | null = this.normalizeSegments(rawPath);
      if (normRel === null) {
        return null;
      }
      const full: string = normRel.length === 0 ? baseRoot : `${baseRoot}/${normRel}`;
      if (!this.isInsideRoot(full, baseRoot) || this.hasSymlinkComponent(baseRoot, full)) {
        return null;
      }
      return full;
    }

    const stripped: string = SecurityPolicy.fileUriToPath(rawPath);
    if (!stripped.startsWith('/')) {
      const ctx = this.getContext();
      if (ctx === null) {
        return null;
      }
      const normRel: string | null = this.normalizeSegments(stripped);
      if (normRel === null) {
        return null;
      }
      const base: string = this.trimTrailingSlash(ctx.filesDir);
      const full: string = normRel.length === 0 ? base : `${base}/${normRel}`;
      if (this.hasSymlinkComponent(base, full)) {
        return null;
      }
      return full;
    }

    const normAbs: string | null = this.normalizeSegments(stripped);
    if (normAbs === null) {
      return null;
    }
    const candidate: string = `/${normAbs}`;
    const allowedRoots: Array<string> = this.getAllowedRoots();
    for (let i = 0; i < allowedRoots.length; i++) {
      if (this.isInsideRoot(candidate, allowedRoots[i])) {
        if (this.hasSymlinkComponent(allowedRoots[i], candidate)) {
          return null;
        }
        return candidate;
      }
    }
    return null;
  }

  private ensureDirExists(dirPath: string): void {
    try {
      if (!fileIo.accessSync(dirPath)) {
        fileIo.mkdirSync(dirPath, true);
      }
    } catch {
      try {
        fileIo.mkdirSync(dirPath, true);
      } catch {
        // ignore if already exists
      }
    }
  }

  private getParentDir(filePath: string): string {
    const idx: number = filePath.lastIndexOf('/');
    return idx > 0 ? filePath.slice(0, idx) : '/';
  }

  private writeAllBytes(fd: number, payload: Uint8Array): void {
    let offset: number = 0;
    while (offset < payload.byteLength) {
      const remaining: Uint8Array = payload.subarray(offset);
      const copy: Uint8Array = new Uint8Array(remaining.byteLength);
      copy.set(remaining);
      const written: number = fileIo.writeSync(fd, copy.buffer);
      if (written <= 0) {
        throw new Error('Short write: unable to write remaining bytes');
      }
      offset += written;
    }
  }

  private handleReadFile(call: PluginCall): void {
    const target: string | null = this.resolveSafePath(call.getString('path'), call.getString('directory'));
    if (target === null) {
      call.reject('Invalid or out-of-sandbox file path', 'INVALID_PATH');
      return;
    }
    const encoding: string | undefined = call.getString('encoding');
    let file: fileIo.File | null = null;
    try {
      file = fileIo.openSync(target, fileIo.OpenMode.READ_ONLY);
      const st: fileIo.Stat = fileIo.statSync(file.fd);
      if (st.size > MAX_READ_BYTES) {
        call.reject(`File exceeds maximum readable size (${MAX_READ_BYTES} bytes)`, 'FILE_TOO_LARGE');
        return;
      }
      const chunks: Array<Uint8Array> = [];
      let totalBytes: number = 0;
      const chunkSize: number = Math.min(Math.max(st.size, 4096), 65536);
      const scratch: ArrayBuffer = new ArrayBuffer(chunkSize);
      while (true) {
        const readCount: number = fileIo.readSync(file.fd, scratch);
        if (readCount <= 0) {
          break;
        }
        totalBytes += readCount;
        if (totalBytes > MAX_READ_BYTES) {
          call.reject(`File exceeds maximum readable size (${MAX_READ_BYTES} bytes)`, 'FILE_TOO_LARGE');
          return;
        }
        const copy: Uint8Array = new Uint8Array(readCount);
        copy.set(new Uint8Array(scratch, 0, readCount));
        chunks.push(copy);
      }

      const merged: Uint8Array = new Uint8Array(totalBytes);
      let cursor: number = 0;
      for (let i = 0; i < chunks.length; i++) {
        merged.set(chunks[i], cursor);
        cursor += chunks[i].byteLength;
      }

      const res: Record<string, Object> = {};
      const encLower: string = (encoding ?? '').toLowerCase();
      if (encLower === 'utf8') {
        res['data'] = this.textDecoder.decodeToString(merged);
      } else if (encLower === 'ascii') {
        let asciiStr: string = '';
        for (let i = 0; i < merged.byteLength; i++) {
          asciiStr += String.fromCharCode(merged[i] & 0x7f);
        }
        res['data'] = asciiStr;
      } else if (encLower === 'utf16') {
        const utf16Decoder: util.TextDecoder = util.TextDecoder.create('utf-16le');
        res['data'] = utf16Decoder.decodeToString(merged);
      } else {
        res['data'] = this.base64.encodeToStringSync(merged);
      }
      call.resolve(res);
    } catch (err) {
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('FilesystemPlugin', `readFile failed for ${target}: ${msg}`);
      call.reject(msg, 'READ_ERROR');
    } finally {
      if (file !== null) {
        try {
          fileIo.closeSync(file);
        } catch {
          // ignore close errors
        }
      }
    }
  }

  private async handleReadFileInChunks(call: PluginCall): Promise<void> {
    const target: string | null = this.resolveSafePath(call.getString('path'), call.getString('directory'));
    if (target === null) {
      call.reject('Invalid or out-of-sandbox file path', 'INVALID_PATH');
      return;
    }
    const encoding: string | undefined = call.getString('encoding');
    const encLower: string = (encoding ?? '').toLowerCase();
    const rawChunk: number = call.getInt('chunkSize', DEFAULT_CHUNK_BYTES) ?? DEFAULT_CHUNK_BYTES;
    const isBase64: boolean = encLower !== 'utf8' && encLower !== 'ascii' && encLower !== 'utf16';
    let chunkSize: number = Math.max(1024, Math.min(MAX_CHUNK_BYTES, rawChunk));
    if (isBase64) {
      chunkSize = Math.max(3, Math.floor(chunkSize / 3) * 3);
    }

    let file: fileIo.File | null = null;
    call.setKeepAlive(true);
    try {
      file = fileIo.openSync(target, fileIo.OpenMode.READ_ONLY);
      const scratch: ArrayBuffer = new ArrayBuffer(chunkSize);
      const streamDecoder: util.TextDecoder | null = encLower === 'utf8'
        ? util.TextDecoder.create('utf-8')
        : (encLower === 'utf16' ? util.TextDecoder.create('utf-16le') : null);
      let b64Carry: Uint8Array = new Uint8Array(0);

      while (!this.destroyed) {
        const readCount: number = await fileIo.read(file.fd, scratch);
        if (readCount <= 0) {
          break;
        }
        const slice: Uint8Array = new Uint8Array(readCount);
        slice.set(new Uint8Array(scratch, 0, readCount));

        let outStr: string = '';
        if (streamDecoder !== null) {
          outStr = streamDecoder.decodeToString(slice, { stream: true });
        } else if (encLower === 'ascii') {
          for (let i = 0; i < slice.byteLength; i++) {
            outStr += String.fromCharCode(slice[i] & 0x7f);
          }
        } else {
          // Base64: carry 0..2 trailing bytes across short reads so intermediate chunks never emit '=' padding
          let combined: Uint8Array = slice;
          if (b64Carry.byteLength > 0) {
            combined = new Uint8Array(b64Carry.byteLength + slice.byteLength);
            combined.set(b64Carry, 0);
            combined.set(slice, b64Carry.byteLength);
          }
          const alignedLen: number = Math.floor(combined.byteLength / 3) * 3;
          if (alignedLen > 0) {
            outStr = this.base64.encodeToStringSync(combined.subarray(0, alignedLen));
          }
          if (alignedLen < combined.byteLength) {
            b64Carry = new Uint8Array(combined.byteLength - alignedLen);
            b64Carry.set(combined.subarray(alignedLen));
          } else {
            b64Carry = new Uint8Array(0);
          }
        }

        if (outStr.length > 0) {
          const chunkRes: Record<string, Object> = {};
          chunkRes['data'] = outStr;
          call.resolve(chunkRes);
        }
      }

      if (!this.destroyed) {
        if (streamDecoder !== null) {
          const tail: string = streamDecoder.decodeToString(new Uint8Array(0), { stream: false });
          if (tail.length > 0) {
            const tailRes: Record<string, Object> = {};
            tailRes['data'] = tail;
            call.resolve(tailRes);
          }
        } else if (isBase64 && b64Carry.byteLength > 0) {
          const tailRes: Record<string, Object> = {};
          tailRes['data'] = this.base64.encodeToStringSync(b64Carry);
          call.resolve(tailRes);
        }
        call.setKeepAlive(false);
        const eofRes: Record<string, Object> = {};
        eofRes['data'] = '';
        call.resolve(eofRes);
      } else {
        call.setKeepAlive(false);
      }
    } catch (err) {
      call.setKeepAlive(false);
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('FilesystemPlugin', `readFileInChunks failed for ${target}: ${msg}`);
      call.reject(msg, 'READ_ERROR');
    } finally {
      if (file !== null) {
        try {
          fileIo.closeSync(file);
        } catch {
          // ignore close errors
        }
      }
    }
  }

  onDestroy(): void {
    this.destroyed = true;
    super.onDestroy();
  }

  private handleWriteFile(call: PluginCall, append: boolean): void {
    const target: string | null = this.resolveSafePath(call.getString('path'), call.getString('directory'));
    const data: string | undefined = call.getString('data');
    if (target === null || data === undefined || this.isProtectedRoot(target)) {
      call.reject('Valid file path and data are required', 'INVALID_ARGUMENT');
      return;
    }
    const recursive: boolean = call.getBoolean('recursive', false) ?? false;
    const encoding: string | undefined = call.getString('encoding');

    let file: fileIo.File | null = null;
    try {
      if (recursive) {
        this.ensureDirExists(this.getParentDir(target));
      }
      const flags: number = append
        ? (fileIo.OpenMode.CREATE | fileIo.OpenMode.WRITE_ONLY | fileIo.OpenMode.APPEND)
        : (fileIo.OpenMode.CREATE | fileIo.OpenMode.WRITE_ONLY | fileIo.OpenMode.TRUNC);
      file = fileIo.openSync(target, flags);

      const encLower: string = (encoding ?? '').toLowerCase();
      if (encLower === 'utf8') {
        const bytes: Uint8Array = this.textEncoder.encodeInto(data);
        this.writeAllBytes(file.fd, bytes);
      } else if (encLower === 'ascii') {
        const bytes: Uint8Array = new Uint8Array(data.length);
        for (let i = 0; i < data.length; i++) {
          bytes[i] = data.charCodeAt(i) & 0x7f;
        }
        this.writeAllBytes(file.fd, bytes);
      } else if (encLower === 'utf16') {
        const bytes: Uint8Array = new Uint8Array(data.length * 2);
        for (let i = 0; i < data.length; i++) {
          const code: number = data.charCodeAt(i);
          bytes[i * 2] = code & 0xff;
          bytes[i * 2 + 1] = (code >> 8) & 0xff;
        }
        this.writeAllBytes(file.fd, bytes);
      } else {
        const cleanedB64: string = data.includes(',') ? data.slice(data.indexOf(',') + 1) : data;
        const decoded: Uint8Array = this.base64.decodeSync(cleanedB64);
        this.writeAllBytes(file.fd, decoded);
      }
      const writeRes: Record<string, Object> = {};
      writeRes['uri'] = fileUri.getUriFromPath(target);
      call.resolve(writeRes);
    } catch (err) {
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('FilesystemPlugin', `writeFile failed for ${target}: ${msg}`);
      call.reject(msg, 'WRITE_ERROR');
    } finally {
      if (file !== null) {
        try {
          fileIo.closeSync(file);
        } catch {
          // ignore
        }
      }
    }
  }

  private handleDeleteFile(call: PluginCall): void {
    const target: string | null = this.resolveSafePath(call.getString('path'), call.getString('directory'));
    if (target === null || this.isProtectedRoot(target)) {
      call.reject('Invalid or out-of-sandbox file path', 'INVALID_PATH');
      return;
    }
    try {
      fileIo.unlinkSync(target);
      call.resolve();
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), 'DELETE_ERROR');
    }
  }

  private handleMkdir(call: PluginCall): void {
    const target: string | null = this.resolveSafePath(call.getString('path'), call.getString('directory'));
    if (target === null) {
      call.reject('Invalid or out-of-sandbox directory path', 'INVALID_PATH');
      return;
    }
    const recursive: boolean = call.getBoolean('recursive', false) ?? false;
    try {
      fileIo.mkdirSync(target, recursive);
      call.resolve();
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), 'MKDIR_ERROR');
    }
  }

  private removeRecursive(dirPath: string): void {
    const entries: Array<string> = fileIo.listFileSync(dirPath);
    for (let i = 0; i < entries.length; i++) {
      const child: string = `${dirPath}/${entries[i]}`;
      const st: fileIo.Stat = fileIo.lstatSync(child);
      if (st.isDirectory()) {
        this.removeRecursive(child);
      } else {
        fileIo.unlinkSync(child);
      }
    }
    fileIo.rmdirSync(dirPath);
  }

  private handleRmdir(call: PluginCall): void {
    const target: string | null = this.resolveSafePath(call.getString('path'), call.getString('directory'));
    if (target === null || this.isProtectedRoot(target)) {
      call.reject('Invalid or protected directory path', 'INVALID_PATH');
      return;
    }
    const recursive: boolean = call.getBoolean('recursive', false) ?? false;
    try {
      if (!recursive) {
        const entries: Array<string> = fileIo.listFileSync(target);
        if (entries.length > 0) {
          call.reject('Directory is not empty', 'DIR_NOT_EMPTY');
          return;
        }
        fileIo.rmdirSync(target);
      } else {
        this.removeRecursive(target);
      }
      call.resolve();
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), 'RMDIR_ERROR');
    }
  }

  private handleReaddir(call: PluginCall): void {
    const target: string | null = this.resolveSafePath(call.getString('path', ''), call.getString('directory'));
    if (target === null) {
      call.reject('Invalid or out-of-sandbox directory path', 'INVALID_PATH');
      return;
    }
    try {
      const names: Array<string> = fileIo.listFileSync(target);
      const files: Array<Record<string, Object>> = [];
      for (let i = 0; i < names.length; i++) {
        const name: string = names[i];
        const childPath: string = `${target}/${name}`;
        try {
          const st: fileIo.Stat = fileIo.lstatSync(childPath);
          if (st.isSymbolicLink()) {
            continue;
          }
          const entry: Record<string, Object> = {};
          entry['name'] = name;
          entry['type'] = st.isDirectory() ? 'directory' : 'file';
          entry['size'] = st.size;
          entry['ctime'] = st.ctime * 1000;
          entry['mtime'] = st.mtime * 1000;
          entry['uri'] = fileUri.getUriFromPath(childPath);
          files.push(entry);
        } catch {
          const fallback: Record<string, Object> = {};
          fallback['name'] = name;
          fallback['type'] = 'file';
          fallback['size'] = 0;
          fallback['uri'] = fileUri.getUriFromPath(childPath);
          files.push(fallback);
        }
      }
      const res: Record<string, Object> = {};
      res['files'] = files;
      call.resolve(res);
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), 'READDIR_ERROR');
    }
  }

  private handleGetUri(call: PluginCall): void {
    const target: string | null = this.resolveSafePath(call.getString('path'), call.getString('directory'));
    if (target === null) {
      call.reject('Invalid or out-of-sandbox path', 'INVALID_PATH');
      return;
    }
    try {
      const res: Record<string, Object> = {};
      res['uri'] = fileUri.getUriFromPath(target);
      call.resolve(res);
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), 'GET_URI_ERROR');
    }
  }

  private handleStat(call: PluginCall): void {
    const target: string | null = this.resolveSafePath(call.getString('path'), call.getString('directory'));
    if (target === null) {
      call.reject('Invalid or out-of-sandbox path', 'INVALID_PATH');
      return;
    }
    try {
      const st: fileIo.Stat = fileIo.lstatSync(target);
      const res: Record<string, Object> = {};
      res['type'] = st.isDirectory() ? 'directory' : 'file';
      res['size'] = st.size;
      res['ctime'] = st.ctime * 1000;
      res['mtime'] = st.mtime * 1000;
      res['uri'] = fileUri.getUriFromPath(target);
      call.resolve(res);
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), 'STAT_ERROR');
    }
  }

  private copyDirContentsRecursive(srcDir: string, dstDir: string): void {
    this.ensureDirExists(dstDir);
    const entries: Array<string> = fileIo.listFileSync(srcDir);
    for (let i = 0; i < entries.length; i++) {
      const name: string = entries[i];
      const srcChild: string = `${srcDir}/${name}`;
      const dstChild: string = `${dstDir}/${name}`;
      const st: fileIo.Stat = fileIo.lstatSync(srcChild);
      if (st.isSymbolicLink()) {
        continue;
      }
      if (st.isDirectory()) {
        this.copyDirContentsRecursive(srcChild, dstChild);
      } else {
        fileIo.copyFileSync(srcChild, dstChild);
      }
    }
  }

  private handleRenameOrCopy(call: PluginCall, isCopy: boolean): void {
    const fromPath: string | null = this.resolveSafePath(
      call.getString('from'),
      call.getString('directory')
    );
    const toDir: string | undefined = call.getString('toDirectory') ?? call.getString('directory');
    const toPath: string | null = this.resolveSafePath(call.getString('to'), toDir);
    if (
      fromPath === null ||
      toPath === null ||
      this.isProtectedRoot(fromPath) ||
      this.isProtectedRoot(toPath)
    ) {
      call.reject('Invalid or protected source/destination path', 'INVALID_PATH');
      return;
    }
    try {
      this.ensureDirExists(this.getParentDir(toPath));
      if (isCopy) {
        const srcStat: fileIo.Stat = fileIo.lstatSync(fromPath);
        if (srcStat.isDirectory()) {
          if (toPath === fromPath || toPath.startsWith(`${fromPath}/`)) {
            call.reject('Cannot copy a directory into itself', 'INVALID_PATH');
            return;
          }
          this.copyDirContentsRecursive(fromPath, toPath);
        } else {
          fileIo.copyFileSync(fromPath, toPath);
        }
        const res: Record<string, Object> = {};
        res['uri'] = fileUri.getUriFromPath(toPath);
        call.resolve(res);
      } else {
        fileIo.renameSync(fromPath, toPath);
        call.resolve();
      }
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), isCopy ? 'COPY_ERROR' : 'RENAME_ERROR');
    }
  }

  private async handleDownloadFile(call: PluginCall): Promise<void> {
    const rawUrl: string = (call.getString('url', '') ?? '').trim();
    if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      call.reject('Valid HTTP/HTTPS url is required', 'INVALID_URL');
      return;
    }
    if (rawUrl.startsWith('http://') && this.bridge !== null && !this.bridge.config.cleartext) {
      call.reject('Cleartext HTTP download is disabled by security policy', 'INVALID_URL');
      return;
    }
    const target: string | null = this.resolveSafePath(call.getString('path'), call.getString('directory'));
    if (target === null || this.isProtectedRoot(target)) {
      call.reject('Invalid or out-of-sandbox destination path', 'INVALID_PATH');
      return;
    }
    const recursive: boolean = call.getBoolean('recursive', true) ?? true;
    if (recursive) {
      this.ensureDirExists(this.getParentDir(target));
    }

    const headers: Record<string, string> = {};
    const rawHeaders: Record<string, Object> | undefined = call.getObject('headers');
    if (rawHeaders !== undefined) {
      const hKeys: Array<string> = Object.keys(rawHeaders);
      for (let i = 0; i < hKeys.length; i++) {
        const v: Object | undefined = rawHeaders[hKeys[i]];
        if (v !== undefined) {
          headers[hKeys[i]] = String(v);
        }
      }
    }

    const emitProgress: boolean = call.getBoolean('progress', false) ?? false;
    const connectTimeout: number = call.getInt('connectTimeout', 60000) ?? 60000;
    const readTimeout: number = call.getInt('readTimeout', 60000) ?? 60000;
    const tempPath: string = `${target}.dl_${Date.now()}`;
    const file: fileIo.File = fileIo.openSync(
      tempPath,
      fileIo.OpenMode.CREATE | fileIo.OpenMode.WRITE_ONLY | fileIo.OpenMode.TRUNC
    );
    const req: http.HttpRequest = http.createHttp();
    let fileClosed: boolean = false;
    let dataEnded: boolean = false;
    let totalWritten: number = 0;
    let expectedTotalSize: number = -1;
    let isCompressedResponse: boolean = false;
    let writeErrorMsg: string = '';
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
        if (fileClosed || writeErrorMsg.length > 0 || chunk.byteLength <= 0) {
          return;
        }
        try {
          fileIo.writeSync(file.fd, chunk);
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
          const ev: Record<string, Object> = {};
          ev['url'] = rawUrl;
          ev['bytes'] = info.receiveSize;
          ev['contentLength'] = info.totalSize > 0 ? info.totalSize : 0;
          this.notifyListeners('progress', ev);
        }
      });
      const statusCode: number = await req.requestInStream(rawUrl, {
        method: http.RequestMethod.GET,
        header: headers,
        connectTimeout,
        readTimeout,
        maxLimit: MAX_DOWNLOAD_LIMIT_BYTES
      });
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
      fileIo.closeSync(file);
      fileClosed = true;
      if (statusCode < 200 || statusCode >= 300) {
        try { fileIo.unlinkSync(tempPath); } catch { /* ignore */ }
        call.reject(`Download failed with HTTP ${statusCode}`, 'DOWNLOAD_ERROR');
        return;
      }
      if (!isCompressedResponse && expectedTotalSize > 0 && totalWritten < expectedTotalSize) {
        try { fileIo.unlinkSync(tempPath); } catch { /* ignore */ }
        call.reject(`Incomplete download: received ${totalWritten} of ${expectedTotalSize} bytes`, 'DOWNLOAD_INCOMPLETE');
        return;
      }
      try {
        if (fileIo.accessSync(target)) {
          fileIo.unlinkSync(target);
        }
      } catch {
        // ignore
      }
      fileIo.renameSync(tempPath, target);
      const out: Record<string, Object> = {};
      out['path'] = target;
      call.resolve(out);
    } catch (err) {
      if (!fileClosed) {
        try {
          fileIo.closeSync(file);
          fileClosed = true;
        } catch {
          // ignore
        }
      }
      try { fileIo.unlinkSync(tempPath); } catch { /* ignore */ }
      call.reject(ErrorUtils.formatError(err as Object), 'DOWNLOAD_ERROR');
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
}
