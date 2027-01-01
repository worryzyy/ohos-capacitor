import { ComponentContent, promptAction, UIContext } from '@kit.ArkUI';
import { CapacitorPlugin, ErrorUtils, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

class PromptDialogParams {
  title: string;
  message: string;
  placeholder: string;
  value: string;
  okText: string;
  cancelText: string;
  onConfirm: (val: string) => void;
  onCancel: () => void;

  constructor(
    title: string,
    message: string,
    placeholder: string,
    value: string,
    okText: string,
    cancelText: string,
    onConfirm: (val: string) => void,
    onCancel: () => void
  ) {
    this.title = title;
    this.message = message;
    this.placeholder = placeholder;
    this.value = value;
    this.okText = okText;
    this.cancelText = cancelText;
    this.onConfirm = onConfirm;
    this.onCancel = onCancel;
  }
}

@Builder
function buildNativePromptDialog(params: PromptDialogParams): void {
  Column({ space: 12 }) {
    if (params.title.length > 0) {
      Text(params.title)
        .fontSize(18)
        .fontWeight(FontWeight.Bold)
        .fontColor('#0F172A')
        .width('100%')
        .textAlign(TextAlign.Center)
    }
    if (params.message.length > 0) {
      Text(params.message)
        .fontSize(14)
        .fontColor('#475569')
        .width('100%')
        .textAlign(TextAlign.Center)
    }
    TextInput({ text: params.value, placeholder: params.placeholder })
      .width('100%')
      .height(44)
      .borderRadius(10)
      .backgroundColor('#F1F5F9')
      .fontColor('#0F172A')
      .padding({ left: 12, right: 12 })
      .onChange((val: string) => {
        params.value = val;
      })
    Row({ space: 12 }) {
      Button(params.cancelText)
        .layoutWeight(1)
        .height(42)
        .backgroundColor('#E2E8F0')
        .fontColor('#334155')
        .borderRadius(10)
        .onClick(() => {
          params.onCancel();
        })
      Button(params.okText)
        .layoutWeight(1)
        .height(42)
        .backgroundColor('#0A84FF')
        .fontColor('#FFFFFF')
        .borderRadius(10)
        .onClick(() => {
          params.onConfirm(params.value);
        })
    }
    .width('100%')
    .margin({ top: 4 })
  }
  .width('86%')
  .padding(20)
  .backgroundColor('#FFFFFF')
  .borderRadius(20)
}

/**
 * 1:1 Pure ArkTS `@ohos-capacitor/dialog` plugin (official `@capacitor/dialog` v8 parity).
 * - `alert`: native ArkUI alert dialog
 * - `confirm`: native ArkUI two-button confirm dialog
 * - `prompt`: genuine native ArkUI custom dialog with `TextInput`, `inputPlaceholder`, and `inputText`
 */
export class DialogPlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'Dialog',
      methods: [
        { name: 'alert', rtype: 'promise' },
        { name: 'confirm', rtype: 'promise' },
        { name: 'prompt', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'alert') {
      return this.handleAlert(call);
    }
    if (methodName === 'confirm') {
      return this.handleConfirm(call);
    }
    if (methodName === 'prompt') {
      return this.handlePrompt(call);
    }
    call.unimplemented(`Dialog.${methodName} is not implemented on OpenHarmony`);
  }

  private getUIContextSafe(): UIContext | null {
    const win = this.getMainWindow();
    if (win === null) {
      return null;
    }
    try {
      return win.getUIContext();
    } catch {
      return null;
    }
  }

  private static isUserCancelError(err: Object): boolean {
    const code: number | null = ErrorUtils.getErrorCode(err);
    // ArkUI promptAction returns no error code or a cancel message when the user taps outside / presses back
    const lower: string = ErrorUtils.formatError(err).toLowerCase();
    if (lower.includes('cancel') || lower.includes('dismiss')) {
      return true;
    }
    return code === null && lower.length === 0;
  }

  private async handleAlert(call: PluginCall): Promise<void> {
    const title: string = call.getString('title', '') ?? '';
    const message: string = call.getString('message', '') ?? '';
    const buttonTitle: string = call.getString('buttonTitle', 'OK') ?? 'OK';
    const uiCtx: UIContext | null = this.getUIContextSafe();
    try {
      if (uiCtx !== null) {
        await uiCtx.getPromptAction().showDialog({
          title: title.length > 0 ? title : undefined,
          message,
          buttons: [{ text: buttonTitle, color: '#0A84FF' }]
        });
      } else {
        await promptAction.showDialog({
          title: title.length > 0 ? title : undefined,
          message,
          buttons: [{ text: buttonTitle, color: '#0A84FF' }]
        });
      }
      call.resolve();
    } catch (err) {
      if (DialogPlugin.isUserCancelError(err as Object)) {
        call.resolve();
        return;
      }
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('DialogPlugin', `alert failed: ${msg}`);
      call.reject(msg, 'DIALOG_ERROR');
    }
  }

  private async handleConfirm(call: PluginCall): Promise<void> {
    const title: string = call.getString('title', '') ?? '';
    const message: string = call.getString('message', '') ?? '';
    const okButtonTitle: string = call.getString('okButtonTitle', 'OK') ?? 'OK';
    const cancelButtonTitle: string = call.getString('cancelButtonTitle', 'Cancel') ?? 'Cancel';
    const uiCtx: UIContext | null = this.getUIContextSafe();
    try {
      const opts: promptAction.ShowDialogOptions = {
        title: title.length > 0 ? title : undefined,
        message,
        buttons: [
          { text: cancelButtonTitle, color: '#64748B' },
          { text: okButtonTitle, color: '#0A84FF' }
        ]
      };
      const res = uiCtx !== null
        ? await uiCtx.getPromptAction().showDialog(opts)
        : await promptAction.showDialog(opts);
      const out: Record<string, Object> = {};
      out['value'] = res.index === 1;
      call.resolve(out);
    } catch (err) {
      if (DialogPlugin.isUserCancelError(err as Object)) {
        const out: Record<string, Object> = {};
        out['value'] = false;
        call.resolve(out);
        return;
      }
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('DialogPlugin', `confirm failed: ${msg}`);
      call.reject(msg, 'DIALOG_ERROR');
    }
  }

  private async handlePrompt(call: PluginCall): Promise<void> {
    const title: string = call.getString('title', '') ?? '';
    const message: string = call.getString('message', '') ?? '';
    const inputPlaceholder: string = call.getString('inputPlaceholder', '') ?? '';
    const inputText: string = call.getString('inputText', '') ?? '';
    const okButtonTitle: string = call.getString('okButtonTitle', 'OK') ?? 'OK';
    const cancelButtonTitle: string = call.getString('cancelButtonTitle', 'Cancel') ?? 'Cancel';

    const uiCtx: UIContext | null = this.getUIContextSafe();
    if (uiCtx === null) {
      call.reject('UIContext is unavailable for Dialog.prompt()', 'UNAVAILABLE');
      return;
    }

    const pa = uiCtx.getPromptAction();
    let settled: boolean = false;
    let contentNode: ComponentContent<PromptDialogParams> | null = null;

    const finish = (value: string, cancelled: boolean): void => {
      if (settled) {
        return;
      }
      settled = true;
      if (contentNode !== null) {
        pa.closeCustomDialog(contentNode).catch(() => {});
        contentNode = null;
      }
      const out: Record<string, Object> = {};
      out['value'] = value;
      out['cancelled'] = cancelled;
      call.resolve(out);
    };

    const params: PromptDialogParams = new PromptDialogParams(
      title,
      message,
      inputPlaceholder,
      inputText,
      okButtonTitle,
      cancelButtonTitle,
      (val: string) => finish(val, false),
      () => finish('', true)
    );
    contentNode = new ComponentContent<PromptDialogParams>(
      uiCtx,
      wrapBuilder<[PromptDialogParams]>(buildNativePromptDialog),
      params
    );

    try {
      await pa.openCustomDialog(contentNode, {
        autoCancel: true,
        alignment: DialogAlignment.Center,
        onWillDismiss: (action: DismissDialogAction) => {
          action.dismiss();
          finish('', true);
        }
      });
    } catch (err) {
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('DialogPlugin', `openCustomDialog prompt failed: ${msg}`);
      if (!settled) {
        settled = true;
        contentNode = null;
        call.reject(msg, 'DIALOG_ERROR');
      }
    }
  }
}
