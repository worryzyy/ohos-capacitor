import { deviceInfo } from '@kit.BasicServicesKit';
import { display, window } from '@kit.ArkUI';
import { ErrorUtils, CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/ohos-window` — HarmonyOS 2in1 PC & Multi-Window Superpower Plugin.
 *
 * All dimensions (`width`, `height` in `getWindowInfo()` and `resize()`) are expressed in `vp`
 * (consistent with CSS px & `OneMultiController`), converted to/from physical px via `UIContext`.
 */
export class OhosWindowPlugin extends CapacitorPlugin {
  private attachedWindow: window.Window | null = null;
  private decorVisible: boolean = true;
  private fullScreen: boolean = false;
  private currentWindowStatus: number = 0;

  private readonly onWindowStatusChange = (status: window.WindowStatusType): void => {
    this.currentWindowStatus = Number(status);
    this.emitWindowState();
  };

  private readonly onWindowSizeChange = (_size: window.Size): void => {
    this.emitWindowState();
  };

  getPluginHeader(): PluginHeader {
    return {
      name: 'OhosWindow',
      methods: [
        { name: 'getWindowInfo', rtype: 'promise' },
        { name: 'setTitle', rtype: 'promise' },
        { name: 'setDecorVisible', rtype: 'promise' },
        { name: 'maximize', rtype: 'promise' },
        { name: 'minimize', rtype: 'promise' },
        { name: 'recover', rtype: 'promise' },
        { name: 'resize', rtype: 'promise' },
        { name: 'setFullScreen', rtype: 'promise' }
      ]
    };
  }

  protected load(): void {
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
    this.attachedWindow = win;
    try {
      win.on('windowStatusChange', this.onWindowStatusChange);
      win.on('windowSizeChange', this.onWindowSizeChange);
    } catch (err) {
      Logger.warn('OhosWindowPlugin', `Window listener attach warning: ${String(err)}`);
    }
  }

  private detachFromWindow(): void {
    if (this.attachedWindow !== null) {
      try {
        this.attachedWindow.off('windowStatusChange', this.onWindowStatusChange);
      } catch {
        // ignore
      }
      try {
        this.attachedWindow.off('windowSizeChange', this.onWindowSizeChange);
      } catch {
        // ignore
      }
      this.attachedWindow = null;
    }
  }

  private pxToVp(win: window.Window, px: number): number {
    if (px <= 0) {
      return 0;
    }
    try {
      return Math.round(win.getUIContext().px2vp(px) * 100) / 100;
    } catch {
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
  }

  private vpToPx(win: window.Window, vp: number): number {
    try {
      return Math.round(win.getUIContext().vp2px(vp));
    } catch {
      try {
        const density: number = display.getDefaultDisplaySync().densityPixels;
        if (density > 0) {
          return Math.round(vp * density);
        }
      } catch {
        // fallback
      }
      return Math.round(vp);
    }
  }

  private getSnapshot(): Record<string, Object> {
    const win: window.Window | null = this.getMainWindow();
    let widthVp: number = 0;
    let heightVp: number = 0;
    let isFullScreen: boolean = this.fullScreen;
    if (win !== null) {
      try {
        const props: window.WindowProperties = win.getWindowProperties();
        widthVp = this.pxToVp(win, props.windowRect.width);
        heightVp = this.pxToVp(win, props.windowRect.height);
        isFullScreen = props.isLayoutFullScreen;
        this.fullScreen = isFullScreen;
      } catch {
        // ignore
      }
    }
    let devType: string = 'phone';
    try {
      devType = deviceInfo.deviceType || 'phone';
    } catch {
      devType = 'phone';
    }
    const res: Record<string, Object> = {};
    res['width'] = widthVp;
    res['height'] = heightVp;
    res['deviceType'] = devType;
    res['is2in1'] = devType === '2in1';
    res['decorVisible'] = this.decorVisible;
    res['fullScreen'] = isFullScreen;
    res['windowStatus'] = this.currentWindowStatus;
    return res;
  }

  private emitWindowState(): void {
    this.notifyListeners('windowStateChange', this.getSnapshot());
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    const win: window.Window | null = this.getMainWindow();
    if (methodName === 'getWindowInfo') {
      call.resolve(this.getSnapshot());
      return;
    }
    if (win === null) {
      call.reject('Main window unavailable', 'UNAVAILABLE');
      return;
    }
    switch (methodName) {
      case 'setTitle':
        return this.handleSetTitle(win, call);
      case 'setDecorVisible':
        this.handleSetDecorVisible(win, call);
        return;
      case 'maximize':
        return this.handleWindowAction(call, () => win.maximize(), 'MAXIMIZE_FAILED');
      case 'minimize':
        return this.handleWindowAction(call, () => win.minimize(), 'MINIMIZE_FAILED');
      case 'recover':
        return this.handleWindowAction(call, () => win.recover(), 'RECOVER_FAILED');
      case 'resize':
        return this.handleResize(win, call);
      case 'setFullScreen':
        return this.handleSetFullScreen(win, call);
      default:
        call.unimplemented(`OhosWindow.${methodName} is not implemented on OpenHarmony`);
    }
  }

  private async handleSetTitle(win: window.Window, call: PluginCall): Promise<void> {
    const title: string | undefined = call.getString('title');
    if (title === undefined) {
      call.reject('Missing title', 'INVALID_ARGUMENT');
      return;
    }
    try {
      await win.setWindowTitle(title);
      call.resolve();
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), 'SET_TITLE_FAILED');
    }
  }

  private handleSetDecorVisible(win: window.Window, call: PluginCall): void {
    const visible: boolean = call.getBoolean('visible', true) ?? true;
    try {
      win.setWindowDecorVisible(visible);
      this.decorVisible = visible;
      call.resolve();
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), 'SET_DECOR_FAILED');
    }
  }

  private async handleWindowAction(
    call: PluginCall,
    action: () => Promise<void>,
    code: string
  ): Promise<void> {
    try {
      await action();
      call.resolve();
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), code);
    }
  }

  private async handleResize(win: window.Window, call: PluginCall): Promise<void> {
    const widthVp: number = call.getDouble('width', 0) ?? 0;
    const heightVp: number = call.getDouble('height', 0) ?? 0;
    if (widthVp <= 0 || heightVp <= 0 || widthVp > 16384 || heightVp > 16384) {
      call.reject('Invalid resize dimensions', 'INVALID_ARGUMENT');
      return;
    }
    const widthPx: number = this.vpToPx(win, widthVp);
    const heightPx: number = this.vpToPx(win, heightVp);
    try {
      await win.resize(widthPx, heightPx);
      call.resolve();
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), 'RESIZE_FAILED');
    }
  }

  private async handleSetFullScreen(win: window.Window, call: PluginCall): Promise<void> {
    const enabled: boolean = call.getBoolean('enabled', true) ?? true;
    try {
      await win.setWindowLayoutFullScreen(enabled);
      this.fullScreen = enabled;
      call.resolve();
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), 'FULLSCREEN_FAILED');
    }
  }

  onDestroy(): void {
    this.detachFromWindow();
    super.onDestroy();
  }
}
