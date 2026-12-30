import { promptAction } from '@kit.ArkUI';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

interface ActionOptionItem {
  title?: string;
  style?: string;
}

/**
 * Pure ArkTS `@ohos-capacitor/action-sheet` plugin (drop-in replacement for `@capacitor/action-sheet`).
 */
export class ActionSheetPlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'ActionSheet',
      methods: [{ name: 'showActions', rtype: 'promise' }]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName !== 'showActions') {
      call.unimplemented(`ActionSheet.${methodName} is not implemented on OpenHarmony`);
      return;
    }
    return this.handleShowActions(call);
  }

  private async handleShowActions(call: PluginCall): Promise<void> {
    const title: string = call.getString('title', '') ?? '';
    const rawOptions: Array<ActionOptionItem> | undefined = call.getArray<ActionOptionItem>('options');
    if (rawOptions === undefined || rawOptions.length === 0) {
      call.reject('Must provide non-empty options array', 'INVALID_ARGUMENT');
      return;
    }
    const buttons: Array<promptAction.Button> = [];
    const maxButtons: number = Math.min(rawOptions.length, 6);
    for (let i = 0; i < maxButtons; i++) {
      const item: ActionOptionItem = rawOptions[i];
      const text: string = typeof item?.title === 'string' && item.title.length > 0 ? item.title : `Option ${i + 1}`;
      const color: string = item?.style === 'DESTRUCTIVE'
        ? '#EF4444'
        : (item?.style === 'CANCEL' ? '#64748B' : '#0A84FF');
      buttons.push({ text, color });
    }
    try {
      const res = await promptAction.showActionMenu({
        title: title.length > 0 ? title : undefined,
        buttons: buttons as [promptAction.Button, promptAction.Button?, promptAction.Button?, promptAction.Button?, promptAction.Button?, promptAction.Button?]
      });
      const out: Record<string, Object> = {};
      out['index'] = res.index;
      call.resolve(out);
    } catch (err) {
      Logger.warn('ActionSheetPlugin', `showActionMenu cancelled/failed: ${String(err)}`);
      call.reject('User cancelled action sheet', 'CANCELLED');
    }
  }
}
