import { Want, wantConstant } from '@kit.AbilityKit';
import { util } from '@kit.ArkTS';
import { promptAction } from '@kit.ArkUI';
import { camera, cameraPicker } from '@kit.CameraKit';
import { fileIo, fileUri } from '@kit.CoreFileKit';
import { image } from '@kit.ImageKit';
import { photoAccessHelper } from '@kit.MediaLibraryKit';
import { CapacitorPlugin, ErrorUtils, Logger, PluginCall, PluginHeader, SecurityPolicy } from '@ohos-capacitor/runtime';

const MAX_PHOTO_BYTES: number = 16 * 1024 * 1024; // 16 MB OOM guard for base64/dataUrl encoding
const MAX_STAGE_COPY_BYTES: number = 100 * 1024 * 1024; // 100 MB guard for async cache staging
const MAX_CACHED_STAGED_FILES: number = 24;
const MEDIA_TYPE_PHOTO: number = 0;
const MEDIA_TYPE_VIDEO: number = 1;

interface ProcessedPhoto {
  uri: string;
  webPath: string;
  format: string;
  bytes: Uint8Array | null;
}

/**
 * Pure ArkTS `@ohos-capacitor/camera` plugin (1:1 Capacitor v8.1+ `@capacitor/camera` parity).
 *
 * - Official HarmonyOS privacy-first system pickers (`@kit.CameraKit` `cameraPicker.pick` &
 *   `@kit.MediaLibraryKit` `PhotoViewPicker.select`) requiring ZERO permanent media/camera permissions.
 * - Full v8.1+ method suite: `takePhoto`, `chooseFromGallery`, `recordVideo`, `playVideo`,
 *   `editPhoto`, `editURIPhoto`, plus legacy `getPhoto`, `pickImages`, `pickLimitedLibraryPhotos`, `getLimitedLibraryPhotos`.
 * - Converts `webPath` via `bridge.convertFileSrc()` after staging external media URIs into app `cacheDir`
 *   so ArkWeb (`fileAccess(false)`) renders photos/videos reliably over `/_capacitor_file_/`.
 */
export class CameraPlugin extends CapacitorPlugin {
  private readonly base64: util.Base64Helper = new util.Base64Helper();
  private mediaSeq: number = 0;

  getPluginHeader(): PluginHeader {
    return {
      name: 'Camera',
      methods: [
        { name: 'getPhoto', rtype: 'promise' },
        { name: 'pickImages', rtype: 'promise' },
        { name: 'pickLimitedLibraryPhotos', rtype: 'promise' },
        { name: 'getLimitedLibraryPhotos', rtype: 'promise' },
        { name: 'takePhoto', rtype: 'promise' },
        { name: 'chooseFromGallery', rtype: 'promise' },
        { name: 'recordVideo', rtype: 'promise' },
        { name: 'editPhoto', rtype: 'promise' },
        { name: 'editURIPhoto', rtype: 'promise' },
        { name: 'playVideo', rtype: 'promise' },
        { name: 'checkPermissions', rtype: 'promise' },
        { name: 'requestPermissions', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'getPhoto') {
      return this.handleGetPhoto(call);
    }
    if (methodName === 'takePhoto') {
      return this.handleTakePhoto(call);
    }
    if (methodName === 'chooseFromGallery') {
      return this.handleChooseFromGallery(call);
    }
    if (methodName === 'recordVideo') {
      return this.handleRecordVideo(call);
    }
    if (methodName === 'playVideo') {
      return this.handlePlayVideo(call);
    }
    if (methodName === 'editPhoto') {
      return this.handleEditPhoto(call, false);
    }
    if (methodName === 'editURIPhoto') {
      return this.handleEditPhoto(call, true);
    }
    if (methodName === 'pickImages' || methodName === 'pickLimitedLibraryPhotos') {
      return this.handlePickImages(call);
    }
    if (methodName === 'getLimitedLibraryPhotos') {
      const res: Record<string, Object> = {};
      res['photos'] = [];
      call.resolve(res);
      return;
    }
    call.unimplemented(`Camera.${methodName} is not implemented on OpenHarmony`);
  }

  private getSandboxRoots(): Array<string> {
    const ctx = this.getContext();
    if (ctx === null) {
      return [];
    }
    const roots: Array<string> = [];
    if (ctx.filesDir) {
      roots.push(ctx.filesDir);
    }
    if (ctx.cacheDir) {
      roots.push(ctx.cacheDir);
    }
    if (ctx.tempDir) {
      roots.push(ctx.tempDir);
    }
    return roots;
  }

  private pruneStagedCache(cacheDir: string, keepFileName: string = ''): void {
    try {
      const entries: Array<string> = fileIo.listFileSync(cacheDir);
      const staged: Array<Record<string, Object>> = [];
      for (let i = 0; i < entries.length; i++) {
        const name: string = entries[i];
        if (!name.startsWith('cap_media_') && !name.startsWith('cap_photo_')) {
          continue;
        }
        let sortKey: number = 0;
        try {
          const st: fileIo.Stat = fileIo.statSync(`${cacheDir}/${name}`);
          sortKey = st.mtime;
        } catch {
          const m = /_(\d+)_\d+\./.exec(name);
          if (m !== null) {
            sortKey = Number(m[1]);
          }
        }
        const rec: Record<string, Object> = {};
        rec['name'] = name;
        rec['sortKey'] = sortKey;
        staged.push(rec);
      }
      if (staged.length <= MAX_CACHED_STAGED_FILES) {
        return;
      }
      staged.sort((a: Record<string, Object>, b: Record<string, Object>) => {
        const ka: number = a['sortKey'] as number;
        const kb: number = b['sortKey'] as number;
        if (ka !== kb) {
          return ka - kb;
        }
        return (a['name'] as string).localeCompare(b['name'] as string);
      });
      let toRemove: number = staged.length - MAX_CACHED_STAGED_FILES;
      for (let i = 0; i < staged.length && toRemove > 0; i++) {
        const name: string = staged[i]['name'] as string;
        if (keepFileName.length > 0 && name === keepFileName) {
          continue;
        }
        try {
          fileIo.unlinkSync(`${cacheDir}/${name}`);
          toRemove -= 1;
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore cache cleanup failures
    }
  }

  private safeUnlink(filePath: string): void {
    if (filePath.length === 0) {
      return;
    }
    try {
      if (fileIo.accessSync(filePath)) {
        fileIo.unlinkSync(filePath);
      }
    } catch {
      // ignore cleanup error
    }
  }

  /**
   * Ensures a media URI (which may be an external `file://media/Photo/...` picker URI) is accessible
   * inside app sandbox so `LocalSchemeHandler`'s `/_capacitor_file_/` can serve it to ArkWeb.
   * Uses async `fileIo.copyFile(srcFd, dstFd)` off the main thread with size cap and cache pruning.
   */
  private async toWebServeableUri(rawUri: string, format: string): Promise<string> {
    const ctx = this.getContext();
    if (ctx === null || rawUri.length === 0) {
      return rawUri;
    }
    const plainPath: string = SecurityPolicy.fileUriToPath(rawUri);
    const roots: Array<string> = this.getSandboxRoots();
    if (plainPath.startsWith('/') && SecurityPolicy.isWithinAllowedRoots(plainPath, roots)) {
      return this.bridge !== null ? this.bridge.convertFileSrc(plainPath) : rawUri;
    }
    this.mediaSeq += 1;
    const ext: string = format.length > 0 ? format : 'jpg';
    const destName: string = `cap_media_${Date.now()}_${this.mediaSeq}.${ext}`;
    const destPath: string = `${ctx.cacheDir}/${destName}`;
    let srcFile: fileIo.File | null = null;
    let dstFile: fileIo.File | null = null;
    try {
      srcFile = fileIo.openSync(rawUri, fileIo.OpenMode.READ_ONLY);
      const st: fileIo.Stat = fileIo.statSync(srcFile.fd);
      if (st.size > MAX_STAGE_COPY_BYTES) {
        Logger.warn('CameraPlugin', `Media file (${st.size} bytes) exceeds ${MAX_STAGE_COPY_BYTES} byte webPath staging cap`);
        return rawUri;
      }
      dstFile = fileIo.openSync(
        destPath,
        fileIo.OpenMode.CREATE | fileIo.OpenMode.WRITE_ONLY | fileIo.OpenMode.TRUNC
      );
      await fileIo.copyFile(srcFile.fd, dstFile.fd);
      this.pruneStagedCache(ctx.cacheDir, destName);
      return this.bridge !== null ? this.bridge.convertFileSrc(destPath) : fileUri.getUriFromPath(destPath);
    } catch (err) {
      this.safeUnlink(destPath);
      Logger.warn('CameraPlugin', `Failed to stage media URI to cache for webPath: ${String(err)}`);
      return this.bridge !== null ? this.bridge.convertFileSrc(rawUri) : rawUri;
    } finally {
      if (dstFile !== null) {
        try { fileIo.closeSync(dstFile); } catch { /* ignore */ }
      }
      if (srcFile !== null) {
        try { fileIo.closeSync(srcFile); } catch { /* ignore */ }
      }
    }
  }

  private readUriBytes(uri: string): Uint8Array {
    let file: fileIo.File | null = null;
    try {
      file = fileIo.openSync(uri, fileIo.OpenMode.READ_ONLY);
      const st: fileIo.Stat = fileIo.statSync(file.fd);
      if (st.size > MAX_PHOTO_BYTES) {
        throw new Error(`Photo exceeds ${MAX_PHOTO_BYTES} byte limit for inline encoding`);
      }
      const chunks: Array<Uint8Array> = [];
      let total: number = 0;
      const buf: ArrayBuffer = new ArrayBuffer(Math.min(Math.max(st.size, 4096), 65536));
      while (true) {
        const n: number = fileIo.readSync(file.fd, buf);
        if (n <= 0) {
          break;
        }
        total += n;
        if (total > MAX_PHOTO_BYTES) {
          throw new Error(`Photo exceeds ${MAX_PHOTO_BYTES} byte limit for inline encoding`);
        }
        const copy: Uint8Array = new Uint8Array(n);
        copy.set(new Uint8Array(buf, 0, n));
        chunks.push(copy);
      }
      const merged: Uint8Array = new Uint8Array(total);
      let offset: number = 0;
      for (let i = 0; i < chunks.length; i++) {
        merged.set(chunks[i], offset);
        offset += chunks[i].byteLength;
      }
      return merged;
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

  private static inferFormat(uri: string): string {
    const lower: string = uri.toLowerCase();
    if (lower.endsWith('.png')) {
      return 'png';
    }
    if (lower.endsWith('.webp')) {
      return 'webp';
    }
    if (lower.endsWith('.gif')) {
      return 'gif';
    }
    if (lower.endsWith('.mp4') || lower.endsWith('.mov') || lower.endsWith('.mkv')) {
      return 'mp4';
    }
    return 'jpeg';
  }

  private static isVideoFormat(format: string): boolean {
    const f: string = format.toLowerCase();
    return f === 'mp4' || f === 'mov' || f === 'mkv' || f === 'webm';
  }

  private async promptSourceSelection(
    header: string,
    photoLabel: string,
    pictureLabel: string
  ): Promise<'CAMERA' | 'PHOTOS' | 'CANCEL'> {
    const win = this.getMainWindow();
    if (win === null) {
      return 'PHOTOS';
    }
    try {
      const uiCtx = win.getUIContext();
      const pa = uiCtx.getPromptAction();
      const resp: promptAction.ActionMenuSuccessResponse = await pa.showActionMenu({
        title: header,
        buttons: [
          { text: pictureLabel, color: '#0A59F7' },
          { text: photoLabel, color: '#0A59F7' }
        ]
      });
      if (resp.index === 0) {
        return 'CAMERA';
      }
      if (resp.index === 1) {
        return 'PHOTOS';
      }
      return 'CANCEL';
    } catch {
      return 'CANCEL';
    }
  }

  /**
   * Applies `@kit.ImageKit` resize (`width` / `height` preserving aspect ratio) and JPEG compression (`quality`).
   */
  private async processImageIfNeeded(
    uri: string,
    quality: number,
    maxWidth: number,
    maxHeight: number,
    needBytes: boolean
  ): Promise<ProcessedPhoto> {
    const origFormat: string = CameraPlugin.inferFormat(uri);
    const shouldTransform: boolean = !CameraPlugin.isVideoFormat(origFormat) &&
      (maxWidth > 0 || maxHeight > 0 || (quality > 0 && quality < 100));
    if (!shouldTransform) {
      return {
        uri,
        webPath: needBytes ? '' : await this.toWebServeableUri(uri, origFormat),
        format: origFormat,
        bytes: needBytes ? this.readUriBytes(uri) : null
      };
    }

    let file: fileIo.File | null = null;
    let imgSource: image.ImageSource | null = null;
    let pixelMap: image.PixelMap | null = null;
    let packer: image.ImagePacker | null = null;
    try {
      file = fileIo.openSync(uri, fileIo.OpenMode.READ_ONLY);
      imgSource = image.createImageSource(file.fd);
      const info: image.ImageInfo = await imgSource.getImageInfo();
      pixelMap = await imgSource.createPixelMap();

      if ((maxWidth > 0 || maxHeight > 0) && info.size.width > 0 && info.size.height > 0) {
        let scale: number = 1.0;
        if (maxWidth > 0 && info.size.width > maxWidth) {
          scale = Math.min(scale, maxWidth / info.size.width);
        }
        if (maxHeight > 0 && info.size.height > maxHeight) {
          scale = Math.min(scale, maxHeight / info.size.height);
        }
        if (scale < 1.0 && scale > 0) {
          await pixelMap.scale(scale, scale);
        }
      }

      const preservePng: boolean = origFormat === 'png';
      const clampedQuality: number = preservePng
        ? 100
        : Math.max(10, Math.min(100, Math.floor(quality > 0 ? quality : 90)));
      packer = image.createImagePacker();
      const packOpts: image.PackingOption = {
        format: preservePng ? 'image/png' : 'image/jpeg',
        quality: clampedQuality
      };
      const packedBuf: ArrayBuffer = await packer.packToData(pixelMap, packOpts);
      const outBytes: Uint8Array = new Uint8Array(packedBuf);

      const ctx = this.getContext();
      let outUri: string = uri;
      let outWebPath: string = '';
      if (ctx !== null && !needBytes) {
        this.mediaSeq += 1;
        const outExt: string = preservePng ? 'png' : 'jpg';
        const outName: string = `cap_photo_${Date.now()}_${this.mediaSeq}.${outExt}`;
        const outPath: string = `${ctx.cacheDir}/${outName}`;
        const outFile: fileIo.File = fileIo.openSync(
          outPath,
          fileIo.OpenMode.CREATE | fileIo.OpenMode.TRUNC | fileIo.OpenMode.WRITE_ONLY
        );
        try {
          fileIo.writeSync(outFile.fd, packedBuf);
        } finally {
          fileIo.closeSync(outFile);
        }
        this.pruneStagedCache(ctx.cacheDir, outName);
        outUri = fileUri.getUriFromPath(outPath);
        outWebPath = this.bridge !== null ? this.bridge.convertFileSrc(outPath) : outUri;
      }

      return {
        uri: outUri,
        webPath: outWebPath,
        format: preservePng ? 'png' : 'jpeg',
        bytes: needBytes ? outBytes : null
      };
    } catch (err) {
      Logger.warn('CameraPlugin', `ImageKit transform fallback to original: ${String(err)}`);
      return {
        uri,
        webPath: needBytes ? '' : await this.toWebServeableUri(uri, origFormat),
        format: origFormat,
        bytes: needBytes ? this.readUriBytes(uri) : null
      };
    } finally {
      if (packer !== null) {
        try { await packer.release(); } catch { /* ignore */ }
      }
      if (pixelMap !== null) {
        try { await pixelMap.release(); } catch { /* ignore */ }
      }
      if (imgSource !== null) {
        try { await imgSource.release(); } catch { /* ignore */ }
      }
      if (file !== null) {
        try { fileIo.closeSync(file); } catch { /* ignore */ }
      }
    }
  }

  private async capturePhotoFromCamera(
    direction: string,
    saveToGallery: boolean,
    isPersistent: boolean = false
  ): Promise<string | null> {
    const uiCtx = this.getUIAbilityContext();
    if (uiCtx === null) {
      throw new Error('UIAbilityContext unavailable');
    }
    const profile: cameraPicker.PickerProfile = {
      cameraPosition: direction === 'FRONT'
        ? camera.CameraPosition.CAMERA_POSITION_FRONT
        : camera.CameraPosition.CAMERA_POSITION_BACK
    };
    let preCreatedPath: string = '';
    if (!saveToGallery) {
      this.mediaSeq += 1;
      const baseDir: string = isPersistent ? uiCtx.filesDir : uiCtx.cacheDir;
      preCreatedPath = `${baseDir}/cap_cam_${Date.now()}_${this.mediaSeq}.jpg`;
      const touchFile: fileIo.File = fileIo.openSync(
        preCreatedPath,
        fileIo.OpenMode.CREATE | fileIo.OpenMode.READ_WRITE
      );
      fileIo.closeSync(touchFile);
      profile.saveUri = fileUri.getUriFromPath(preCreatedPath);
    }

    try {
      const result: cameraPicker.PickerResult = await cameraPicker.pick(
        uiCtx,
        [cameraPicker.PickerMediaType.PHOTO],
        profile
      );
      if (result.resultCode !== 0 || result.resultUri.length === 0) {
        this.safeUnlink(preCreatedPath);
        return null;
      }
      return result.resultUri;
    } catch (err) {
      this.safeUnlink(preCreatedPath);
      throw err instanceof Error ? err : new Error(String(err));
    }
  }

  private static resolveCameraDirection(call: PluginCall): 'FRONT' | 'REAR' {
    const data: Record<string, Object> = call.getData();
    const raw: Object | undefined = data['cameraDirection'] ?? data['direction'];
    if (typeof raw === 'number') {
      return raw === 1 ? 'FRONT' : 'REAR';
    }
    if (typeof raw === 'string') {
      const upper: string = raw.trim().toUpperCase();
      if (upper === 'FRONT' || upper === '1') {
        return 'FRONT';
      }
    }
    return 'REAR';
  }

  private static resolveGalleryMediaType(
    call: PluginCall,
    defaultMode: 'PHOTO' | 'VIDEO' | 'ALL'
  ): 'PHOTO' | 'VIDEO' | 'ALL' {
    const data: Record<string, Object> = call.getData();
    const raw: Object | undefined = data['mediaType'];
    if (typeof raw === 'number') {
      if (raw === 0) {
        return 'PHOTO';
      }
      if (raw === 1) {
        return 'VIDEO';
      }
      if (raw === 2) {
        return 'ALL';
      }
    }
    if (typeof raw === 'string') {
      const upper: string = raw.trim().toUpperCase();
      if (upper === 'VIDEO' || upper === 'VIDEOS' || upper === '1') {
        return 'VIDEO';
      }
      if (upper === 'ALL' || upper === 'BOTH' || upper === 'IMAGE_VIDEO' || upper === 'ALLMEDIA' || upper === '2') {
        return 'ALL';
      }
      if (upper === 'PHOTO' || upper === 'PHOTOS' || upper === 'IMAGE' || upper === 'PICTURE' || upper === '0') {
        return 'PHOTO';
      }
    }
    return defaultMode;
  }

  private async buildMediaMetadata(uri: string, format: string, isVideo: boolean): Promise<Record<string, Object>> {
    const meta: Record<string, Object> = {};
    meta['format'] = format;
    let file: fileIo.File | null = null;
    let imgSource: image.ImageSource | null = null;
    try {
      file = fileIo.openSync(uri, fileIo.OpenMode.READ_ONLY);
      const st: fileIo.Stat = fileIo.statSync(file.fd);
      meta['size'] = st.size;
      if (!isVideo) {
        imgSource = image.createImageSource(file.fd);
        const info: image.ImageInfo = await imgSource.getImageInfo();
        if (info.size.width > 0 && info.size.height > 0) {
          meta['resolution'] = `${info.size.width}x${info.size.height}`;
        }
      }
    } catch {
      // Metadata lookup is best-effort
    } finally {
      if (imgSource !== null) {
        try { await imgSource.release(); } catch { /* ignore */ }
      }
      if (file !== null) {
        try { fileIo.closeSync(file); } catch { /* ignore */ }
      }
    }
    return meta;
  }

  private async handleGetPhoto(call: PluginCall): Promise<void> {
    const uiCtx = this.getUIAbilityContext();
    if (uiCtx === null) {
      call.reject('UIAbilityContext unavailable', 'UNAVAILABLE');
      return;
    }

    let source: string = (call.getString('source', 'PROMPT') ?? 'PROMPT').toUpperCase();
    const resultType: string = (call.getString('resultType', 'uri') ?? 'uri').toLowerCase();
    const direction: 'FRONT' | 'REAR' = CameraPlugin.resolveCameraDirection(call);
    const quality: number = call.getDouble('quality', 90) ?? 90;
    const width: number = Math.max(0, Math.floor(call.getDouble('width', 0) ?? 0));
    const height: number = Math.max(0, Math.floor(call.getDouble('height', 0) ?? 0));
    const saveToGallery: boolean = call.getBoolean('saveToGallery', false) ?? false;
    const promptHeader: string = call.getString('promptLabelHeader', 'Photo') ?? 'Photo';
    const promptPhoto: string = call.getString('promptLabelPhoto', 'From Photos') ?? 'From Photos';
    const promptPicture: string = call.getString('promptLabelPicture', 'Take Picture') ?? 'Take Picture';

    if (source === 'PROMPT') {
      const choice = await this.promptSourceSelection(promptHeader, promptPhoto, promptPicture);
      if (choice === 'CANCEL') {
        call.reject('User cancelled photos app', 'CANCELLED');
        return;
      }
      source = choice;
    }

    try {
      let pickedUri: string = '';
      let savedToGallery: boolean = false;
      if (source === 'CAMERA') {
        const captured: string | null = await this.capturePhotoFromCamera(direction, saveToGallery);
        if (captured === null) {
          call.reject('User cancelled camera capture', 'CANCELLED');
          return;
        }
        pickedUri = captured;
        savedToGallery = saveToGallery;
      } else {
        const picker: photoAccessHelper.PhotoViewPicker = new photoAccessHelper.PhotoViewPicker();
        const opts: photoAccessHelper.PhotoSelectOptions = new photoAccessHelper.PhotoSelectOptions();
        opts.MIMEType = photoAccessHelper.PhotoViewMIMETypes.IMAGE_TYPE;
        opts.maxSelectNumber = 1;
        const result: photoAccessHelper.PhotoSelectResult = await picker.select(opts);
        if (!result.photoUris || result.photoUris.length === 0) {
          call.reject('User cancelled photo selection', 'CANCELLED');
          return;
        }
        pickedUri = result.photoUris[0];
      }

      const needBytes: boolean = resultType === 'base64' || resultType === 'dataurl';
      const processed: ProcessedPhoto = await this.processImageIfNeeded(
        pickedUri,
        quality,
        width,
        height,
        needBytes
      );

      const res: Record<string, Object> = {};
      res['format'] = processed.format;
      res['saved'] = savedToGallery;
      if (resultType === 'base64' && processed.bytes !== null) {
        res['base64String'] = this.base64.encodeToStringSync(processed.bytes);
      } else if (resultType === 'dataurl' && processed.bytes !== null) {
        const b64: string = this.base64.encodeToStringSync(processed.bytes);
        res['dataUrl'] = `data:image/${processed.format};base64,${b64}`;
      } else {
        res['path'] = processed.uri;
        res['webPath'] = processed.webPath;
      }
      call.resolve(res);
    } catch (err) {
      Logger.warn('CameraPlugin', `getPhoto failed: ${ErrorUtils.formatError(err as Object)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'CAMERA_ERROR');
    }
  }

  /**
   * Capacitor Camera v8.1+ `takePhoto`: captures a photo directly with the system camera.
   * Accepts both `cameraDirection` (string or CameraDirection enum 0=Rear/1=Front) and legacy `direction`.
   */
  private async handleTakePhoto(call: PluginCall): Promise<void> {
    const direction: 'FRONT' | 'REAR' = CameraPlugin.resolveCameraDirection(call);
    const saveToGallery: boolean = call.getBoolean('saveToGallery', false) ?? false;
    const isPersistent: boolean = call.getBoolean('isPersistent', true) ?? true;
    const includeMetadata: boolean = call.getBoolean('includeMetadata', false) ?? false;
    const quality: number = call.getDouble('quality', 100) ?? 100;
    const rawW: number | undefined = call.getDouble('targetWidth') ?? call.getDouble('width');
    const rawH: number | undefined = call.getDouble('targetHeight') ?? call.getDouble('height');
    const width: number = rawW !== undefined ? Math.max(0, Math.floor(rawW)) : 0;
    const height: number = rawH !== undefined ? Math.max(0, Math.floor(rawH)) : 0;
    const resultType: string = (call.getString('resultType', 'uri') ?? 'uri').toLowerCase();

    try {
      const captured: string | null = await this.capturePhotoFromCamera(direction, saveToGallery, isPersistent);
      if (captured === null) {
        call.reject('User cancelled camera capture', 'CANCELLED');
        return;
      }
      const needBytes: boolean = resultType === 'base64' || resultType === 'dataurl';
      const processed: ProcessedPhoto = await this.processImageIfNeeded(captured, quality, width, height, needBytes);
      const res: Record<string, Object> = {};
      res['type'] = MEDIA_TYPE_PHOTO;
      res['uri'] = processed.uri;
      res['path'] = processed.uri;
      res['webPath'] = processed.webPath;
      res['format'] = processed.format;
      res['saved'] = saveToGallery;
      if (includeMetadata) {
        res['metadata'] = await this.buildMediaMetadata(processed.uri, processed.format, false);
      }
      if (resultType === 'base64' && processed.bytes !== null) {
        res['base64String'] = this.base64.encodeToStringSync(processed.bytes);
      } else if (resultType === 'dataurl' && processed.bytes !== null) {
        res['dataUrl'] = `data:image/${processed.format};base64,${this.base64.encodeToStringSync(processed.bytes)}`;
      }
      call.resolve(res);
    } catch (err) {
      Logger.warn('CameraPlugin', `takePhoto failed: ${ErrorUtils.formatError(err as Object)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'CAMERA_ERROR');
    }
  }

  /**
   * Capacitor Camera v8.1+ `chooseFromGallery`: picks images, videos, or both from the system gallery.
   * Supports both numeric `MediaTypeSelection` enum (0=Photo, 1=Video, 2=All) and string values.
   */
  private async handleChooseFromGallery(call: PluginCall): Promise<void> {
    const allowMultiple: boolean = call.getBoolean('allowMultipleSelection', false) ?? false;
    const includeMetadata: boolean = call.getBoolean('includeMetadata', false) ?? false;
    const rawLimitVal: number | undefined = call.getDouble('limit') ?? call.getDouble('maximumImages');
    const rawLimit: number = rawLimitVal ?? 0;
    const maxSelect: number = allowMultiple
      ? (rawLimit <= 0 ? 20 : Math.max(1, Math.min(20, Math.floor(rawLimit))))
      : 1;
    const mediaMode: 'PHOTO' | 'VIDEO' | 'ALL' = CameraPlugin.resolveGalleryMediaType(call, 'PHOTO');
    const quality: number = call.getDouble('quality', 100) ?? 100;
    const rawW: number | undefined = call.getDouble('targetWidth') ?? call.getDouble('width');
    const rawH: number | undefined = call.getDouble('targetHeight') ?? call.getDouble('height');
    const width: number = rawW !== undefined ? Math.max(0, Math.floor(rawW)) : 0;
    const height: number = rawH !== undefined ? Math.max(0, Math.floor(rawH)) : 0;

    try {
      const picker: photoAccessHelper.PhotoViewPicker = new photoAccessHelper.PhotoViewPicker();
      const opts: photoAccessHelper.PhotoSelectOptions = new photoAccessHelper.PhotoSelectOptions();
      if (mediaMode === 'VIDEO') {
        opts.MIMEType = photoAccessHelper.PhotoViewMIMETypes.VIDEO_TYPE;
      } else if (mediaMode === 'ALL') {
        opts.MIMEType = photoAccessHelper.PhotoViewMIMETypes.IMAGE_VIDEO_TYPE;
      } else {
        opts.MIMEType = photoAccessHelper.PhotoViewMIMETypes.IMAGE_TYPE;
      }
      opts.maxSelectNumber = maxSelect;

      const result: photoAccessHelper.PhotoSelectResult = await picker.select(opts);
      const uris: Array<string> = result.photoUris ?? [];
      const items: Array<Record<string, Object>> = [];
      for (let i = 0; i < uris.length; i++) {
        const processed: ProcessedPhoto = await this.processImageIfNeeded(uris[i], quality, width, height, false);
        const isVid: boolean = CameraPlugin.isVideoFormat(processed.format);
        const item: Record<string, Object> = {};
        item['type'] = isVid ? MEDIA_TYPE_VIDEO : MEDIA_TYPE_PHOTO;
        item['uri'] = processed.uri;
        item['path'] = processed.uri;
        item['webPath'] = processed.webPath;
        item['format'] = processed.format;
        item['saved'] = false;
        if (includeMetadata) {
          item['metadata'] = await this.buildMediaMetadata(processed.uri, processed.format, isVid);
        }
        items.push(item);
      }
      const res: Record<string, Object> = {};
      res['results'] = items;
      res['photos'] = items;
      call.resolve(res);
    } catch (err) {
      Logger.warn('CameraPlugin', `chooseFromGallery failed: ${ErrorUtils.formatError(err as Object)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'PICK_MEDIA_ERROR');
    }
  }

  /**
   * Capacitor Camera v8.1+ `recordVideo`: records a video via HarmonyOS system `cameraPicker`.
   */
  private async handleRecordVideo(call: PluginCall): Promise<void> {
    const uiCtx = this.getUIAbilityContext();
    if (uiCtx === null) {
      call.reject('UIAbilityContext unavailable', 'UNAVAILABLE');
      return;
    }
    const direction: 'FRONT' | 'REAR' = CameraPlugin.resolveCameraDirection(call);
    const saveToGallery: boolean = call.getBoolean('saveToGallery', false) ?? false;
    const isPersistent: boolean = call.getBoolean('isPersistent', true) ?? true;
    const includeMetadata: boolean = call.getBoolean('includeMetadata', false) ?? false;
    const maxDuration: number = Math.max(0, Math.floor(call.getDouble('maximumDuration', 0) ?? 0));
    let preCreatedPath: string = '';

    try {
      const profile: cameraPicker.PickerProfile = {
        cameraPosition: direction === 'FRONT'
          ? camera.CameraPosition.CAMERA_POSITION_FRONT
          : camera.CameraPosition.CAMERA_POSITION_BACK
      };
      if (maxDuration > 0) {
        profile.videoDuration = maxDuration;
      }
      if (!saveToGallery) {
        this.mediaSeq += 1;
        const baseDir: string = isPersistent ? uiCtx.filesDir : uiCtx.cacheDir;
        preCreatedPath = `${baseDir}/cap_vid_${Date.now()}_${this.mediaSeq}.mp4`;
        const touchFile: fileIo.File = fileIo.openSync(
          preCreatedPath,
          fileIo.OpenMode.CREATE | fileIo.OpenMode.READ_WRITE
        );
        fileIo.closeSync(touchFile);
        profile.saveUri = fileUri.getUriFromPath(preCreatedPath);
      }

      const result: cameraPicker.PickerResult = await cameraPicker.pick(
        uiCtx,
        [cameraPicker.PickerMediaType.VIDEO],
        profile
      );
      if (result.resultCode !== 0 || result.resultUri.length === 0) {
        this.safeUnlink(preCreatedPath);
        call.reject('User cancelled video recording', 'CANCELLED');
        return;
      }

      const webPath: string = await this.toWebServeableUri(result.resultUri, 'mp4');
      const res: Record<string, Object> = {};
      res['type'] = MEDIA_TYPE_VIDEO;
      res['uri'] = result.resultUri;
      res['path'] = result.resultUri;
      res['webPath'] = webPath;
      res['format'] = 'mp4';
      res['saved'] = saveToGallery;
      if (includeMetadata) {
        res['metadata'] = await this.buildMediaMetadata(result.resultUri, 'mp4', true);
      }
      call.resolve(res);
    } catch (err) {
      this.safeUnlink(preCreatedPath);
      Logger.warn('CameraPlugin', `recordVideo failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'VIDEO_ERROR');
    }
  }

  /**
   * Capacitor Camera v8.1+ `playVideo`: launches HarmonyOS native video player via `viewData` Want
   * with `FLAG_AUTH_READ_URI_PERMISSION` so external players can read sandbox `file://` videos.
   */
  private async handlePlayVideo(call: PluginCall): Promise<void> {
    const uiCtx = this.getUIAbilityContext();
    if (uiCtx === null) {
      call.reject('UIAbilityContext unavailable', 'UNAVAILABLE');
      return;
    }
    const rawUri: string = (call.getString('uri') ?? call.getString('path') ?? '').trim();
    if (rawUri.length === 0) {
      call.reject('uri is required for playVideo', 'INVALID_ARGUMENT');
      return;
    }
    try {
      const targetUri: string = rawUri.startsWith('file://') || rawUri.startsWith('http://') || rawUri.startsWith('https://')
        ? rawUri
        : fileUri.getUriFromPath(rawUri);
      const want: Want = {
        action: 'ohos.want.action.viewData',
        uri: targetUri,
        type: 'video/*'
      };
      if (targetUri.startsWith('file://')) {
        want.flags = wantConstant.Flags.FLAG_AUTH_READ_URI_PERMISSION;
      }
      await uiCtx.startAbility(want);
      call.resolve();
    } catch (err) {
      Logger.warn('CameraPlugin', `playVideo failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'PLAY_VIDEO_ERROR');
    }
  }

  /**
   * Capacitor Camera v8.1+ `editPhoto` / `editURIPhoto`.
   * HarmonyOS does not ship a system interactive image cropper Ability; reports UNIMPLEMENTED cleanly.
   */
  private async handleEditPhoto(call: PluginCall, isUri: boolean): Promise<void> {
    const methodName: string = isUri ? 'editURIPhoto' : 'editPhoto';
    call.unimplemented(
      `Camera.${methodName} interactive editor UI is not natively provided on HarmonyOS; use a web image cropper component.`
    );
  }

  private async handlePickImages(call: PluginCall): Promise<void> {
    const rawLimit: number = call.getDouble('limit', 0) ?? 0;
    const limit: number = rawLimit <= 0 ? 20 : Math.max(1, Math.min(20, Math.floor(rawLimit)));
    const quality: number = call.getDouble('quality', 100) ?? 100;
    const width: number = Math.max(0, Math.floor(call.getDouble('width', 0) ?? 0));
    const height: number = Math.max(0, Math.floor(call.getDouble('height', 0) ?? 0));

    try {
      const picker: photoAccessHelper.PhotoViewPicker = new photoAccessHelper.PhotoViewPicker();
      const opts: photoAccessHelper.PhotoSelectOptions = new photoAccessHelper.PhotoSelectOptions();
      opts.MIMEType = photoAccessHelper.PhotoViewMIMETypes.IMAGE_TYPE;
      opts.maxSelectNumber = limit;
      const result: photoAccessHelper.PhotoSelectResult = await picker.select(opts);
      const photos: Array<Record<string, Object>> = [];
      const uris: Array<string> = result.photoUris ?? [];
      for (let i = 0; i < uris.length; i++) {
        const processed: ProcessedPhoto = await this.processImageIfNeeded(uris[i], quality, width, height, false);
        const item: Record<string, Object> = {};
        item['path'] = processed.uri;
        item['webPath'] = processed.webPath;
        item['format'] = processed.format;
        photos.push(item);
      }
      const res: Record<string, Object> = {};
      res['photos'] = photos;
      call.resolve(res);
    } catch (err) {
      Logger.warn('CameraPlugin', `pickImages failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'PICK_IMAGES_ERROR');
    }
  }
}
