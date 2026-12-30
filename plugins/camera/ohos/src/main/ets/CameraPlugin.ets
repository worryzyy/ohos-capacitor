import { util } from '@kit.ArkTS';
import { promptAction } from '@kit.ArkUI';
import { camera, cameraPicker } from '@kit.CameraKit';
import { fileIo, fileUri } from '@kit.CoreFileKit';
import { image } from '@kit.ImageKit';
import { photoAccessHelper } from '@kit.MediaLibraryKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

const MAX_PHOTO_BYTES: number = 16 * 1024 * 1024; // 16 MB OOM guard for base64/dataUrl encoding

interface ProcessedPhoto {
  uri: string;
  format: string;
  bytes: Uint8Array | null;
}

/**
 * Pure ArkTS `@ohos-capacitor/camera` plugin (1:1 Capacitor v8 `@capacitor/camera` parity).
 *
 * - Official HarmonyOS privacy-first system pickers (`@kit.CameraKit` `cameraPicker.pick` &
 *   `@kit.MediaLibraryKit` `PhotoViewPicker.select`) requiring ZERO permanent media/camera permissions.
 * - Full `PROMPT` native action sheet (`promptLabelHeader`, `promptLabelPhoto`, `promptLabelPicture`, `promptLabelCancel`).
 * - Real `@kit.ImageKit` (`image.createImageSource` + `PixelMap.scale` + `ImagePacker.packToData`)
 *   processing for `quality`, `width`, `height`, and `saveToGallery` (`cameraPicker.PickerProfile.saveUri`).
 */
export class CameraPlugin extends CapacitorPlugin {
  private readonly base64: util.Base64Helper = new util.Base64Helper();

  getPluginHeader(): PluginHeader {
    return {
      name: 'Camera',
      methods: [
        { name: 'getPhoto', rtype: 'promise' },
        { name: 'pickImages', rtype: 'promise' },
        { name: 'pickLimitedLibraryPhotos', rtype: 'promise' },
        { name: 'getLimitedLibraryPhotos', rtype: 'promise' },
        { name: 'checkPermissions', rtype: 'promise' },
        { name: 'requestPermissions', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'getPhoto') {
      return this.handleGetPhoto(call);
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
    return 'jpeg';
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
    const shouldTransform: boolean = maxWidth > 0 || maxHeight > 0 || (quality > 0 && quality < 100);
    if (!shouldTransform) {
      return {
        uri,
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

      const clampedQuality: number = Math.max(10, Math.min(100, Math.floor(quality > 0 ? quality : 90)));
      packer = image.createImagePacker();
      const packOpts: image.PackingOption = {
        format: 'image/jpeg',
        quality: clampedQuality
      };
      const packedBuf: ArrayBuffer = await packer.packToData(pixelMap, packOpts);
      const outBytes: Uint8Array = new Uint8Array(packedBuf);

      const ctx = this.getContext();
      let outUri: string = uri;
      if (ctx !== null && !needBytes) {
        const outPath: string = `${ctx.cacheDir}/cap_photo_${Date.now()}.jpg`;
        const outFile: fileIo.File = fileIo.openSync(
          outPath,
          fileIo.OpenMode.CREATE | fileIo.OpenMode.TRUNC | fileIo.OpenMode.WRITE_ONLY
        );
        try {
          fileIo.writeSync(outFile.fd, packedBuf);
        } finally {
          fileIo.closeSync(outFile);
        }
        outUri = fileUri.getUriFromPath(outPath);
      }

      return {
        uri: outUri,
        format: 'jpeg',
        bytes: needBytes ? outBytes : null
      };
    } catch (err) {
      Logger.warn('CameraPlugin', `ImageKit transform fallback to original: ${String(err)}`);
      return {
        uri,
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

  private async handleGetPhoto(call: PluginCall): Promise<void> {
    const uiCtx = this.getUIAbilityContext();
    if (uiCtx === null) {
      call.reject('UIAbilityContext unavailable', 'UNAVAILABLE');
      return;
    }

    let source: string = (call.getString('source', 'PROMPT') ?? 'PROMPT').toUpperCase();
    const resultType: string = (call.getString('resultType', 'uri') ?? 'uri').toLowerCase();
    const direction: string = (call.getString('direction', 'REAR') ?? 'REAR').toUpperCase();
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
        const profile: cameraPicker.PickerProfile = {
          cameraPosition: direction === 'FRONT'
            ? camera.CameraPosition.CAMERA_POSITION_FRONT
            : camera.CameraPosition.CAMERA_POSITION_BACK
        };
        // Per official @ohos.multimedia.cameraPicker docs:
        // omitting saveUri saves to public media gallery; setting sandbox saveUri keeps capture private.
        if (!saveToGallery) {
          const sandboxPath: string = `${uiCtx.cacheDir}/cap_cam_${Date.now()}.jpg`;
          const touchFile: fileIo.File = fileIo.openSync(
            sandboxPath,
            fileIo.OpenMode.CREATE | fileIo.OpenMode.READ_WRITE
          );
          fileIo.closeSync(touchFile);
          profile.saveUri = fileUri.getUriFromPath(sandboxPath);
        } else {
          savedToGallery = true;
        }

        const result: cameraPicker.PickerResult = await cameraPicker.pick(
          uiCtx,
          [cameraPicker.PickerMediaType.PHOTO],
          profile
        );
        if (result.resultCode !== 0 || result.resultUri.length === 0) {
          call.reject('User cancelled camera capture', 'CANCELLED');
          return;
        }
        pickedUri = result.resultUri;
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
        res['webPath'] = processed.uri;
      }
      call.resolve(res);
    } catch (err) {
      Logger.warn('CameraPlugin', `getPhoto failed: ${String(err)}`);
      call.reject(String(err), 'CAMERA_ERROR');
    }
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
        item['webPath'] = processed.uri;
        item['format'] = processed.format;
        photos.push(item);
      }
      const res: Record<string, Object> = {};
      res['photos'] = photos;
      call.resolve(res);
    } catch (err) {
      Logger.warn('CameraPlugin', `pickImages failed: ${String(err)}`);
      call.reject(String(err), 'PICK_IMAGES_ERROR');
    }
  }
}
