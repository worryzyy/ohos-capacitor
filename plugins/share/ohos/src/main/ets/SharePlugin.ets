import { uniformTypeDescriptor as utd } from '@kit.ArkData';
import { fileUri } from '@kit.CoreFileKit';
import { systemShare } from '@kit.ShareKit';
import { ErrorUtils, CapacitorPlugin, Logger, ParsedUrl, PluginCall, PluginHeader, SecurityPolicy } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/share` plugin (1:1 Capacitor v8 `@capacitor/share` parity).
 *
 * Aligns directly with Huawei `@kit.ShareKit` (`systemShare.SharedRecord`, `SharedData.addRecord`,
 * `SelectionMode.SINGLE / BATCH`, `SharePreviewMode.DETAIL`) and `@kit.ArkData` `uniformTypeDescriptor`
 * to support text, hyperlinks, and single/multi-file local sharing (`files: string[]`).
 */
export class SharePlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'Share',
      methods: [
        { name: 'canShare', rtype: 'promise' },
        { name: 'share', rtype: 'promise' }
      ]
    };
  }

  private static isShareKitAvailable(): boolean {
    try {
      return canIUse('SystemCapability.Collaboration.SystemShare');
    } catch {
      return false;
    }
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'canShare') {
      const res: Record<string, Object> = {};
      res['value'] = this.getUIAbilityContext() !== null && SharePlugin.isShareKitAvailable();
      call.resolve(res);
      return;
    }
    if (methodName === 'share') {
      return this.handleShare(call);
    }
    call.unimplemented(`Share.${methodName} is not implemented on OpenHarmony`);
  }

  private static isSafeHttpUrl(url: string): boolean {
    const parsed: ParsedUrl | null = SecurityPolicy.parseUrl(url);
    return parsed !== null && (parsed.scheme === 'http' || parsed.scheme === 'https') && parsed.host.length > 0;
  }

  private static resolveShareFileUri(rawPath: string): string {
    const trimmed: string = rawPath.trim();
    if (trimmed.startsWith('file://') || trimmed.startsWith('datashare://')) {
      return trimmed;
    }
    return fileUri.getUriFromPath(trimmed);
  }

  private static inferFileUtd(filePath: string): string {
    const clean: string = filePath.split('?')[0];
    const dotIdx: number = clean.lastIndexOf('.');
    if (dotIdx > 0 && dotIdx < clean.length - 1) {
      const ext: string = clean.slice(dotIdx).toLowerCase();
      try {
        const resolved: string = utd.getUniformDataTypeByFilenameExtension(ext);
        if (resolved && resolved.length > 0) {
          return resolved;
        }
      } catch {
        // fall through to generic file type
      }
    }
    return utd.UniformDataType.FILE;
  }

  private static inferFileLabel(utdType: string): string {
    const lower: string = utdType.toLowerCase();
    if (lower.includes('image') || lower.includes('jpeg') || lower.includes('png') || lower.includes('webp')) {
      return 'IMAGE';
    }
    if (lower.includes('video') || lower.includes('mp4')) {
      return 'VIDEO';
    }
    if (lower.includes('audio') || lower.includes('mp3')) {
      return 'AUDIO';
    }
    return 'FILE';
  }

  private async handleShare(call: PluginCall): Promise<void> {
    if (!SharePlugin.isShareKitAvailable()) {
      call.reject(
        'System share (@kit.ShareKit) is not supported on this device (e.g. 2in1 PC or non-HMS system image)',
        'UNAVAILABLE'
      );
      return;
    }
    const uiCtx = this.getUIAbilityContext();
    if (uiCtx === null) {
      call.reject('UIAbilityContext is unavailable', 'UNAVAILABLE');
      return;
    }

    const title: string = (call.getString('title', '') ?? '').trim();
    const text: string = (call.getString('text', '') ?? '').trim();
    const url: string = (call.getString('url', '') ?? '').trim();
    const dialogTitle: string = (call.getString('dialogTitle', '') ?? '').trim();

    const rawFiles: Array<Object> | undefined = call.getArray('files');
    const files: Array<string> = [];
    if (rawFiles !== undefined) {
      for (let i = 0; i < rawFiles.length; i++) {
        const item: string = String(rawFiles[i] ?? '').trim();
        if (item.length > 0) {
          files.push(item);
        }
      }
    }

    // Capacitor v8 also allows passing a single local file:// path via `url`
    const isLocalFileUrl: boolean = url.startsWith('file://') || url.startsWith('/');
    if (isLocalFileUrl && files.length === 0) {
      files.push(url);
    }

    const httpUrl: string = isLocalFileUrl ? '' : url;
    if (title.length === 0 && text.length === 0 && httpUrl.length === 0 && files.length === 0) {
      call.reject('Must provide title, text, url, or files to share', 'INVALID_ARGUMENT');
      return;
    }
    if (httpUrl.length > 0 && !SharePlugin.isSafeHttpUrl(httpUrl)) {
      call.reject('Invalid share url: expected http://, https://, or local file URI', 'INVALID_ARGUMENT');
      return;
    }

    const effectiveTitle: string = title.length > 0 ? title : dialogTitle;

    try {
      let sharedData: systemShare.SharedData;
      let isBatch: boolean = false;

      if (files.length > 0) {
        const firstPath: string = files[0];
        const firstUtd: string = SharePlugin.inferFileUtd(firstPath);
        const firstRecord: systemShare.SharedRecord = {
          utd: firstUtd,
          uri: SharePlugin.resolveShareFileUri(firstPath),
          title: effectiveTitle.length > 0 ? effectiveTitle : undefined,
          label: SharePlugin.inferFileLabel(firstUtd),
          description: text.length > 0 ? text : undefined
        };
        sharedData = new systemShare.SharedData(firstRecord);
        for (let i = 1; i < files.length; i++) {
          const nextPath: string = files[i];
          const nextUtd: string = SharePlugin.inferFileUtd(nextPath);
          sharedData.addRecord({
            utd: nextUtd,
            uri: SharePlugin.resolveShareFileUri(nextPath),
            label: SharePlugin.inferFileLabel(nextUtd)
          });
        }
        isBatch = files.length > 1;
      } else {
        const useHyperlink: boolean = httpUrl.length > 0 && text.length === 0;
        const content: string = useHyperlink
          ? httpUrl
          : (httpUrl.length > 0 ? `${text}\n${httpUrl}` : (text.length > 0 ? text : effectiveTitle));
        const record: systemShare.SharedRecord = {
          utd: useHyperlink ? utd.UniformDataType.HYPERLINK : utd.UniformDataType.PLAIN_TEXT,
          content,
          title: effectiveTitle.length > 0 ? effectiveTitle : undefined,
          label: useHyperlink ? 'HYPERLINK' : 'TEXT',
          description: text.length > 0 ? text : undefined
        };
        sharedData = new systemShare.SharedData(record);
      }

      const controller: systemShare.ShareController = new systemShare.ShareController(sharedData);
      const options: systemShare.ShareControllerOptions = {
        selectionMode: isBatch ? systemShare.SelectionMode.BATCH : systemShare.SelectionMode.SINGLE,
        previewMode: systemShare.SharePreviewMode.DETAIL
      };
      await controller.show(uiCtx, options);
      const res: Record<string, Object> = {};
      res['activityType'] = 'ohos.systemShare';
      call.resolve(res);
    } catch (err) {
      Logger.warn('SharePlugin', `systemShare failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'SHARE_ERROR');
    }
  }
}
