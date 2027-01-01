import { display, KeyboardAvoidMode, window } from '@kit.ArkUI';
import { deviceInfo } from '@kit.BasicServicesKit';
import { inputMethod } from '@kit.IMEKit';
import { CapacitorPlugin, ErrorUtils, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/keyboard` plugin (drop-in replacement for `@capacitor/keyboard`).
 * Coordinates with `@kit.IMEKit` and window `keyboardHeightChange` with symmetric teardown.
 */
export class KeyboardPlugin extends CapacitorPlugin {
  private attachedWindow: window.Window | null = null;
  private lastHeightPx: number = 0;
  private resizeMode: string = 'body';

  private readonly onKeyboardHeightChange = (heightPx: number): void => {
    const prev: number = this.lastHeightPx;
    this.lastHeightPx = heightPx;
    const heightVp: number = this.pxToVp(heightPx);

    if (heightPx > 0 && prev === 0) {
      const ev: Record<string, Object> = {};
      ev['keyboardHeight'] = heightVp;
      this.notifyListeners('keyboardWillShow', ev);
      this.notifyListeners('keyboardDidShow', ev);
    } else if (heightPx === 0 && prev > 0) {
      this.notifyListeners('keyboardWillHide', {});
      this.notifyListeners('keyboardDidHide', {});
    } else if (heightPx > 0 && heightPx !== prev) {
      const ev: Record<string, Object> = {};
      ev['keyboardHeight'] = heightVp;
      this.notifyListeners('keyboardDidShow', ev);
    }
  };

  getPluginHeader(): PluginHeader {
    return {
      name: 'Keyboard',
      methods: [
        { name: 'show', rtype: 'promise' },
        { name: 'hide', rtype: 'promise' },
        { name: 'setAccessoryBarVisible', rtype: 'promise' },
        { name: 'setScroll', rtype: 'promise' },
        { name: 'setStyle', rtype: 'promise' },
        { name: 'setResizeMode', rtype: 'promise' },
        { name: 'getResizeMode', rtype: 'promise' }
      ]
    };
  }

  protected load(): void {
    this.resizeMode = this.bridge?.config.keyboardAvoidMode === 'overlays' ? 'none' : 'body';
    const win: window.Window | null = this.getMainWindow();
    if (win !== null) {
      this.attachToWindow(win);
    }
  }

  handleOnWindowAttached(win: window.Window): void {
    this.attachToWindow(win);
  }

  private attachToWindow(win: window.Window): void {
    this.detachFromWindow();
    this.lastHeightPx = 0;
    this.attachedWindow = win;
    try {
      win.on('keyboardHeightChange', this.onKeyboardHeightChange);
    } catch (err) {
      Logger.warn('KeyboardPlugin', `keyboardHeightChange registration warning: ${String(err)}`);
    }
  }

  private detachFromWindow(): void {
    this.lastHeightPx = 0;
    if (this.attachedWindow !== null) {
      try {
        this.attachedWindow.off('keyboardHeightChange', this.onKeyboardHeightChange);
      } catch {
        // ignore teardown errors
      }
      this.attachedWindow = null;
    }
  }

  private pxToVp(px: number): number {
    if (px <= 0) {
      return 0;
    }
    try {
      const density: number = display.getDefaultDisplaySync().densityPixels;
      if (density > 0) {
        return Math.round((px / density) * 100) / 100;
      }
    } catch {
      // fallback
    }
    return px;
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'show') {
      return this.handleShow(call);
    }
    if (methodName === 'hide') {
      return this.handleHide(call);
    }
    if (methodName === 'getResizeMode') {
      const res: Record<string, Object> = {};
      res['mode'] = this.resizeMode;
      call.resolve(res);
      return;
    }
    if (methodName === 'setResizeMode') {
      const mode: string = (call.getString('mode', 'body') ?? 'body').toLowerCase();
      if (mode !== 'body' && mode !== 'ionic' && mode !== 'native' && mode !== 'none') {
        call.reject(`Invalid keyboard resize mode "${mode}"`, 'INVALID_ARGUMENT');
        return;
      }
      const win: window.Window | null = this.getMainWindow();
      if (win !== null) {
        try {
          const uiCtx = win.getUIContext();
          if (mode === 'none') {
            if (deviceInfo.sdkApiVersion >= 14) {
              uiCtx.setKeyboardAvoidMode(KeyboardAvoidMode.NONE);
            } else {
              Logger.warn(
                'KeyboardPlugin',
                `KeyboardAvoidMode.NONE requires API 14+ (current API ${deviceInfo.sdkApiVersion}); falling back to OFFSET`
              );
              uiCtx.setKeyboardAvoidMode(KeyboardAvoidMode.OFFSET);
            }
          } else {
            uiCtx.setKeyboardAvoidMode(KeyboardAvoidMode.RESIZE);
          }
        } catch (err) {
          Logger.warn('KeyboardPlugin', `setKeyboardAvoidMode warning: ${ErrorUtils.formatError(err as Object)}`);
        }
      }
      this.resizeMode = mode;
      call.resolve();
      return;
    }
    if (
      methodName === 'setAccessoryBarVisible' ||
      methodName === 'setScroll' ||
      methodName === 'setStyle'
    ) {
      call.unimplemented(`Keyboard.${methodName} is not supported on OpenHarmony`);
      return;
    }
    call.unimplemented(`Keyboard.${methodName} is not implemented on OpenHarmony`);
  }

  private async handleShow(call: PluginCall): Promise<void> {
    try {
      await inputMethod.getController().showTextInput();
      call.resolve();
    } catch (err) {
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('KeyboardPlugin', `showTextInput failed: ${msg}`);
      call.reject(msg, 'KEYBOARD_SHOW_FAILED');
    }
  }

  private async handleHide(call: PluginCall): Promise<void> {
    try {
      await inputMethod.getController().hideTextInput();
      call.resolve();
    } catch (err) {
      try {
        await inputMethod.getController().stopInputSession();
        call.resolve();
      } catch (stopErr) {
        const msg: string = ErrorUtils.formatError(stopErr as Object);
        Logger.warn('KeyboardPlugin', `hide keyboard failed: ${msg}`);
        call.reject(msg, 'KEYBOARD_HIDE_FAILED');
      }
    }
  }

  onDestroy(): void {
    this.detachFromWindow();
    super.onDestroy();
  }
}
