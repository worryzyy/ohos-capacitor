import { ComponentContent, promptAction, UIContext } from '@kit.ArkUI';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

interface ActionOptionItem {
  title?: string;
  style?: string;
  icon?: string;
}

interface NormalizedActionOption {
  index: number;
  title: string;
  style: string;
}

class ActionSheetParams {
  title: string;
  message: string;
  items: Array<NormalizedActionOption>;
  onSelect: (index: number, isCancel: boolean) => void;

  constructor(
    title: string,
    message: string,
    items: Array<NormalizedActionOption>,
    onSelect: (index: number, isCancel: boolean) => void
  ) {
    this.title = title;
    this.message = message;
    this.items = items;
    this.onSelect = onSelect;
  }
}

@Builder
function buildNativeActionSheet(params: ActionSheetParams): void {
  Column({ space: 0 }) {
    if (params.title.length > 0 || params.message.length > 0) {
      Column({ space: 4 }) {
        if (params.title.length > 0) {
          Text(params.title)
            .fontSize(15)
            .fontWeight(FontWeight.Bold)
            .fontColor('#0F172A')
            .textAlign(TextAlign.Center)
        }
        if (params.message.length > 0) {
          Text(params.message)
            .fontSize(12.5)
            .fontColor('#64748B')
            .textAlign(TextAlign.Center)
        }
      }
      .width('100%')
      .padding({ top: 14, bottom: 12, left: 16, right: 16 })
      Divider().color('#E2E8F0')
    }
    Scroll() {
      Column({ space: 0 }) {
        ForEach(params.items, (item: NormalizedActionOption) => {
          Button(item.title)
            .width('100%')
            .height(50)
            .backgroundColor('#FFFFFF')
            .fontColor(
              item.style === 'DESTRUCTIVE'
                ? '#EF4444'
                : (item.style === 'CANCEL' ? '#64748B' : '#0A84FF')
            )
            .fontWeight(item.style === 'CANCEL' ? FontWeight.Medium : FontWeight.Regular)
            .borderRadius(0)
            .onClick(() => {
              params.onSelect(item.index, item.style === 'CANCEL');
            })
          Divider().color('#F1F5F9')
        }, (item: NormalizedActionOption) => String(item.index))
      }
      .width('100%')
    }
    .constraintSize({ maxHeight: 380 })
  }
  .width('92%')
  .backgroundColor('#FFFFFF')
  .borderRadius(18)
  .clip(true)
  .margin({ bottom: 20 })
}

/**
 * 1:1 Pure ArkTS `@ohos-capacitor/action-sheet` plugin (official `@capacitor/action-sheet` v8.1 parity).
 * - Supports unlimited options + `message` subtitle via native ArkUI bottom sheet (`ComponentContent`)
 * - Honors `cancelable` (default `false`) and returns `{ index, canceled }` (`index: -1, canceled: true` on dismiss)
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
    const message: string = call.getString('message', '') ?? '';
    const cancelable: boolean = call.getBoolean('cancelable', false) ?? false;
    const rawOptions: Array<ActionOptionItem> | undefined = call.getArray<ActionOptionItem>('options');
    if (rawOptions === undefined || rawOptions.length === 0) {
      call.reject('Must provide non-empty options array', 'INVALID_ARGUMENT');
      return;
    }

    const items: Array<NormalizedActionOption> = [];
    let cancelButtonIndex: number = -1;
    for (let i = 0; i < rawOptions.length; i++) {
      const item: ActionOptionItem = rawOptions[i];
      const text: string = typeof item?.title === 'string' && item.title.length > 0 ? item.title : `Option ${i + 1}`;
      const style: string = typeof item?.style === 'string' ? item.style : 'DEFAULT';
      if (style === 'CANCEL') {
        cancelButtonIndex = i;
      }
      items.push({ index: i, title: text, style });
    }

    const win = this.getMainWindow();
    const uiCtx: UIContext | null = win !== null ? win.getUIContext() : null;

    if (uiCtx !== null) {
      const pa = uiCtx.getPromptAction();
      let settled: boolean = false;
      let contentNode: ComponentContent<ActionSheetParams> | null = null;

      const finish = (index: number, canceled: boolean): void => {
        if (settled) {
          return;
        }
        settled = true;
        if (contentNode !== null) {
          pa.closeCustomDialog(contentNode).catch(() => {});
          contentNode = null;
        }
        const out: Record<string, Object> = {};
        out['index'] = index;
        out['canceled'] = canceled;
        call.resolve(out);
      };

      const params: ActionSheetParams = new ActionSheetParams(
        title,
        message,
        items,
        (idx: number, isCancel: boolean) => finish(idx, isCancel)
      );
      contentNode = new ComponentContent<ActionSheetParams>(
        uiCtx,
        wrapBuilder<[ActionSheetParams]>(buildNativeActionSheet),
        params
      );
      try {
        await pa.openCustomDialog(contentNode, {
          autoCancel: cancelable || cancelButtonIndex >= 0,
          alignment: DialogAlignment.Bottom,
          onWillDismiss: (action: DismissDialogAction) => {
            if (cancelable || cancelButtonIndex >= 0) {
              action.dismiss();
              finish(cancelButtonIndex >= 0 ? cancelButtonIndex : -1, true);
            }
          }
        });
        return;
      } catch (err) {
        Logger.warn('ActionSheetPlugin', `openCustomDialog failed, falling back to showActionMenu: ${String(err)}`);
      }
    }

    // Fallback when UIContext is unavailable
    const buttons: Array<promptAction.Button> = [];
    const maxButtons: number = Math.min(items.length, 6);
    for (let i = 0; i < maxButtons; i++) {
      const it: NormalizedActionOption = items[i];
      const color: string = it.style === 'DESTRUCTIVE'
        ? '#EF4444'
        : (it.style === 'CANCEL' ? '#64748B' : '#0A84FF');
      buttons.push({ text: it.title, color });
    }
    try {
      const res = await promptAction.showActionMenu({
        title: title.length > 0 ? title : undefined,
        buttons: buttons as [promptAction.Button, promptAction.Button?, promptAction.Button?, promptAction.Button?, promptAction.Button?, promptAction.Button?]
      });
      const out: Record<string, Object> = {};
      out['index'] = res.index;
      out['canceled'] = items[res.index]?.style === 'CANCEL';
      call.resolve(out);
    } catch {
      const out: Record<string, Object> = {};
      out['index'] = cancelButtonIndex >= 0 ? cancelButtonIndex : -1;
      out['canceled'] = true;
      call.resolve(out);
    }
  }
}
