import { util } from '@kit.ArkTS';
import { camera, cameraPicker } from '@kit.CameraKit';
import { fileIo } from '@kit.CoreFileKit';
import { photoAccessHelper } from '@kit.MediaLibraryKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

const MAX_PHOTO_BYTES: number = 16 * 1024 * 1024; // 16 MB OOM guard for base64/dataUrl encoding

/**
 * Pure ArkTS `@ohos-capacitor/camera` plugin (drop-in replacement for `@capacitor/camera`).
 *
 * Uses HarmonyOS privacy-first system pickers (`cameraPicker.pick` & `PhotoViewPicker.select`)
 * requiring ZERO invasive permanent media/camera storage permissions.
 */
export class CameraPlugin extends CapacitorPlugin {
  private readonly base64: util.Base64Helper = new util.Base64Helper();

  getPluginHeader(): PluginHeader {
    return {
      name: 'Camera',
      methods: [
        { name: 'getPhoto', rtype: 'promise' },
        { name: 'pickImages', rtype: 'promise' },
        { name: 'checkPermissions', rtype: 'promise' },
        { name: 'requestPermissions', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'getPhoto') {
      return this.handleGetPhoto(call);
    }
    if (methodName === 'pickImages') {
      return this.handlePickImages(call);
    }
    call.unimplemented(`Camera.${methodName} is not implemented on OpenHarmony`);
  }

  private readUriAsBase64(uri: string): string {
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
      return this.base64.encodeToStringSync(merged);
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

  private async handleGetPhoto(call: PluginCall): Promise<void> {
    const uiCtx = this.getUIAbilityContext();
    if (uiCtx === null) {
      call.reject('UIAbilityContext unavailable', 'UNAVAILABLE');
      return;
    }
    const source: string = (call.getString('source', 'PROMPT') ?? 'PROMPT').toUpperCase();
    const resultType: string = (call.getString('resultType', 'uri') ?? 'uri').toLowerCase();
    const direction: string = (call.getString('direction', 'REAR') ?? 'REAR').toUpperCase();

    try {
      let pickedUri: string = '';
      if (source === 'CAMERA') {
        const profile: cameraPicker.PickerProfile = {
          cameraPosition: direction === 'FRONT'
            ? camera.CameraPosition.CAMERA_POSITION_FRONT
            : camera.CameraPosition.CAMERA_POSITION_BACK
        };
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

      const format: string = CameraPlugin.inferFormat(pickedUri);
      const res: Record<string, Object> = {};
      res['format'] = format;
      res['saved'] = false;
      if (resultType === 'base64') {
        res['base64String'] = this.readUriAsBase64(pickedUri);
      } else if (resultType === 'dataurl') {
        const b64: string = this.readUriAsBase64(pickedUri);
        res['dataUrl'] = `data:image/${format};base64,${b64}`;
      } else {
        res['path'] = pickedUri;
        res['webPath'] = pickedUri;
      }
      call.resolve(res);
    } catch (err) {
      Logger.warn('CameraPlugin', `getPhoto failed: ${String(err)}`);
      call.reject(String(err), 'CAMERA_ERROR');
    }
  }

  private async handlePickImages(call: PluginCall): Promise<void> {
    const rawLimit: number = call.getDouble('limit', 5) ?? 5;
    const limit: number = Math.max(1, Math.min(20, Math.floor(rawLimit)));
    try {
      const picker: photoAccessHelper.PhotoViewPicker = new photoAccessHelper.PhotoViewPicker();
      const opts: photoAccessHelper.PhotoSelectOptions = new photoAccessHelper.PhotoSelectOptions();
      opts.MIMEType = photoAccessHelper.PhotoViewMIMETypes.IMAGE_TYPE;
      opts.maxSelectNumber = limit;
      const result: photoAccessHelper.PhotoSelectResult = await picker.select(opts);
      const photos: Array<Record<string, Object>> = [];
      const uris: Array<string> = result.photoUris ?? [];
      for (let i = 0; i < uris.length; i++) {
        const item: Record<string, Object> = {};
        item['path'] = uris[i];
        item['webPath'] = uris[i];
        item['format'] = CameraPlugin.inferFormat(uris[i]);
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
