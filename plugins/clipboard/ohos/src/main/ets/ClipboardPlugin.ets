import { Permissions } from '@kit.AbilityKit';
import { util } from '@kit.ArkTS';
import { pasteboard } from '@kit.BasicServicesKit';
import { image } from '@kit.ImageKit';
import { ErrorUtils, CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/clipboard` plugin (1:1 Capacitor v8 `@capacitor/clipboard` parity).
 *
 * Aligns with official `@kit.BasicServicesKit` `pasteboard` MIME types:
 * - `string` -> `pasteboard.MIMETYPE_TEXT_PLAIN`
 * - `url` -> `pasteboard.MIMETYPE_TEXT_URI`
 * - `image` -> `pasteboard.MIMETYPE_PIXELMAP` via `@kit.ImageKit`
 * - Requests `ohos.permission.READ_PASTEBOARD` (API 12+ `system_basic` ACL permission) before reading
 */
export class ClipboardPlugin extends CapacitorPlugin {
  private readonly base64: util.Base64Helper = new util.Base64Helper();

  getPluginHeader(): PluginHeader {
    return {
      name: 'Clipboard',
      methods: [
        { name: 'write', rtype: 'promise' },
        { name: 'read', rtype: 'promise' },
        { name: 'checkPermissions', rtype: 'promise' },
        { name: 'requestPermissions', rtype: 'promise' }
      ]
    };
  }

  protected getPermissionAliases(): Map<string, Array<Permissions>> {
    const map: Map<string, Array<Permissions>> = new Map<string, Array<Permissions>>();
    map.set('read', ['ohos.permission.READ_PASTEBOARD']);
    return map;
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'write') {
      return this.handleWrite(call);
    }
    if (methodName === 'read') {
      return this.handleRead(call);
    }
    call.unimplemented(`Clipboard.${methodName} is not implemented on OpenHarmony`);
  }

  private async handleWrite(call: PluginCall): Promise<void> {
    const strVal: string | undefined = call.getString('string');
    const urlVal: string | undefined = call.getString('url');
    const imgVal: string | undefined = call.getString('image');

    if (strVal === undefined && urlVal === undefined && imgVal === undefined) {
      call.reject('Must provide string, url, or image to write to clipboard', 'INVALID_ARGUMENT');
      return;
    }

    const sysBoard: pasteboard.SystemPasteboard = pasteboard.getSystemPasteboard();
    try {
      if (strVal !== undefined) {
        const data: pasteboard.PasteData = pasteboard.createData(pasteboard.MIMETYPE_TEXT_PLAIN, strVal);
        await sysBoard.setData(data);
        call.resolve();
        return;
      }

      if (urlVal !== undefined) {
        const data: pasteboard.PasteData = pasteboard.createData(pasteboard.MIMETYPE_TEXT_URI, urlVal);
        await sysBoard.setData(data);
        call.resolve();
        return;
      }

      if (imgVal !== undefined) {
        const cleanB64: string = imgVal.includes(',') ? imgVal.split(',')[1] : imgVal;
        const decoded: Uint8Array = this.base64.decodeSync(cleanB64);
        const copyBuf: ArrayBuffer = new ArrayBuffer(decoded.byteLength);
        new Uint8Array(copyBuf).set(decoded);
        const imgSource: image.ImageSource = image.createImageSource(copyBuf);
        try {
          const pixelMap: image.PixelMap = await imgSource.createPixelMap();
          try {
            const data: pasteboard.PasteData = pasteboard.createData(pasteboard.MIMETYPE_PIXELMAP, pixelMap);
            await sysBoard.setData(data);
            call.resolve();
          } finally {
            await pixelMap.release();
          }
        } finally {
          await imgSource.release();
        }
      }
    } catch (err) {
      Logger.warn('ClipboardPlugin', `write failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'CLIPBOARD_WRITE_ERROR');
    }
  }

  private async handleRead(call: PluginCall): Promise<void> {
    if (this.permissions !== null) {
      let state: string = this.permissions.checkPermission('ohos.permission.READ_PASTEBOARD');
      if (state !== 'granted') {
        try {
          const reqRes: Record<string, Object> = await this.permissions.requestAliases(
            this.getPermissionAliases(),
            ['read']
          );
          state = typeof reqRes['read'] === 'string' ? reqRes['read'] as string : 'denied';
        } catch {
          state = 'denied';
        }
      }
      if (state !== 'granted') {
        call.reject(
          'Clipboard read requires ohos.permission.READ_PASTEBOARD (HarmonyOS API 12+ system_basic ACL permission).',
          'PERMISSION_DENIED'
        );
        return;
      }
    }
    try {
      const sysBoard: pasteboard.SystemPasteboard = pasteboard.getSystemPasteboard();
      const hasData: boolean = await sysBoard.hasData();
      if (!hasData) {
        const emptyRes: Record<string, Object> = {};
        emptyRes['value'] = '';
        emptyRes['type'] = 'text/plain';
        call.resolve(emptyRes);
        return;
      }

      const data: pasteboard.PasteData = await sysBoard.getData();
      const mimeType: string = data.getPrimaryMimeType() || 'text/plain';
      const res: Record<string, Object> = {};

      if (mimeType === pasteboard.MIMETYPE_PIXELMAP) {
        const pm: image.PixelMap = data.getPrimaryPixelMap();
        const packer: image.ImagePacker = image.createImagePacker();
        try {
          const buf: ArrayBuffer = await packer.packToData(pm, { format: 'image/png', quality: 100 });
          const b64: string = this.base64.encodeToStringSync(new Uint8Array(buf));
          res['value'] = `data:image/png;base64,${b64}`;
          res['type'] = 'image/png';
        } finally {
          await packer.release();
        }
      } else if (mimeType === pasteboard.MIMETYPE_TEXT_URI) {
        res['value'] = data.getPrimaryUri() ?? '';
        res['type'] = 'text/uri';
      } else if (mimeType === pasteboard.MIMETYPE_TEXT_HTML) {
        res['value'] = data.getPrimaryHtml() ?? '';
        res['type'] = 'text/html';
      } else {
        res['value'] = data.getPrimaryText() ?? '';
        res['type'] = 'text/plain';
      }

      call.resolve(res);
    } catch (err) {
      Logger.warn('ClipboardPlugin', `read failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'CLIPBOARD_READ_ERROR');
    }
  }
}
