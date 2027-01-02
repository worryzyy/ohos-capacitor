import { ConfigurationConstant } from '@kit.AbilityKit';
import { display, UIContext, window } from '@kit.ArkUI';
import { PluginHeader } from '../bridge/BridgeProtocol';
import { SharedSystemBarsState } from '../bridge/CapacitorBridge';
import { PluginCall } from '../bridge/PluginCall';
import { ErrorUtils } from '../core/ErrorUtils';
import { Logger } from '../core/Logger';
import { CapacitorPlugin } from '../plugin/CapacitorPlugin';

export type MainWindowProvider = () => window.Window | null;

/**
 * Built-in Capacitor 8 `SystemBars` plugin (Edge-to-Edge standard).
 * Shares state with `@ohos-capacitor/status-bar` via `CapacitorBridge.getSystemBarsState()`,
 * resolves `DEFAULT` style from system dark mode (`ConfigurationConstant.ColorMode`),
 * and reports avoid-area insets in CSS px / vp.
 */
export class SystemBarsPlugin extends CapacitorPlugin {
  private windowProvider: MainWindowProvider;
  private readonly fallbackState: SharedSystemBarsState = {
    statusBarVisible: true,
    navigationBarVisible: true,
    navigationBarVisibilitySet: false,
    statusBarStyle: 'DEFAULT',
    statusBarBackgroundColor: '#00000000',
    overlaysWebView: false
  };

  constructor(windowProvider: MainWindowProvider = () => null) {
    super();
    this.windowProvider = windowProvider;
  }

  private getBarsState(): SharedSystemBarsState {
    return this.bridge !== null ? this.bridge.getSystemBarsState() : this.fallbackState;
  }

  private isSystemDarkMode(): boolean {
    try {
      const uiCtx = this.getUIAbilityContext();
      const mode: ConfigurationConstant.ColorMode | undefined = uiCtx?.config?.colorMode;
      return mode === ConfigurationConstant.ColorMode.COLOR_MODE_DARK;
    } catch {
      return false;
    }
  }

  setWindowProvider(provider: MainWindowProvider): void {
    this.windowProvider = provider;
  }

  getPluginHeader(): PluginHeader {
    return {
      name: 'SystemBars',
      methods: [
        { name: 'setStyle', rtype: 'promise' },
        { name: 'show', rtype: 'promise' },
        { name: 'hide', rtype: 'promise' },
        { name: 'setAnimation', rtype: 'promise' },
        { name: 'getInsets', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'setStyle') {
      return this.setStyle(call);
    }
    if (methodName === 'show') {
      return this.setVisibility(call, true);
    }
    if (methodName === 'hide') {
      return this.setVisibility(call, false);
    }
    if (methodName === 'setAnimation') {
      call.resolve();
      return;
    }
    if (methodName === 'getInsets') {
      this.getInsets(call);
      return;
    }
    call.unimplemented();
  }

  private async setStyle(call: PluginCall): Promise<void> {
    const win: window.Window | null = this.windowProvider();
    if (win === null) {
      call.unavailable('Main window is not attached');
      return;
    }
    const style: string = (call.getString('style', 'DEFAULT') ?? 'DEFAULT').toUpperCase();
    const bar: string = (call.getString('bar', '') ?? '').toLowerCase();
    const isLightContent: boolean = style === 'DARK' || (style === 'DEFAULT' && this.isSystemDarkMode());
    const contentColor: string = isLightContent ? '#FFFFFF' : '#000000';
    const props: window.SystemBarProperties = {};
    if (bar === '' || bar === 'statusbar') {
      props.statusBarContentColor = contentColor;
    }
    if (bar === '' || bar === 'navigationbar') {
      props.navigationBarContentColor = contentColor;
    }
    try {
      await win.setWindowSystemBarProperties(props);
      if (bar === '' || bar === 'statusbar') {
        this.getBarsState().statusBarStyle = style;
      }
      call.resolve();
    } catch (err) {
      if (ErrorUtils.getErrorCode(err as Object) === 801) {
        if (bar === '' || bar === 'statusbar') {
          this.getBarsState().statusBarStyle = style;
        }
        call.resolve();
        return;
      }
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.error('SystemBars', `setStyle failed: ${msg}`);
      call.reject(msg, 'SYSTEM_BARS_ERROR');
    }
  }

  private async setVisibility(call: PluginCall, visible: boolean): Promise<void> {
    const win: window.Window | null = this.windowProvider();
    if (win === null) {
      call.unavailable('Main window is not attached');
      return;
    }
    const state: SharedSystemBarsState = this.getBarsState();
    const bar: string = (call.getString('bar', '') ?? '').toLowerCase();
    const nextStatusVisible: boolean = (bar === '' || bar === 'statusbar') ? visible : state.statusBarVisible;
    const nextNavVisible: boolean = (bar === '' || bar === 'navigationbar') ? visible : state.navigationBarVisible;

    const enabledBars: Array<'status' | 'navigation'> = [];
    if (nextStatusVisible) {
      enabledBars.push('status');
    }
    if (nextNavVisible) {
      enabledBars.push('navigation');
    }
    try {
      await win.setWindowSystemBarEnable(enabledBars);
      state.statusBarVisible = nextStatusVisible;
      state.navigationBarVisible = nextNavVisible;
      if (bar === '' || bar === 'navigationbar') {
        state.navigationBarVisibilitySet = true;
      }
      call.resolve();
    } catch (err) {
      if (ErrorUtils.getErrorCode(err as Object) === 801) {
        state.statusBarVisible = nextStatusVisible;
        state.navigationBarVisible = nextNavVisible;
        if (bar === '' || bar === 'navigationbar') {
          state.navigationBarVisibilitySet = true;
        }
        call.resolve();
        return;
      }
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.error('SystemBars', `setVisibility(${visible}) failed: ${msg}`);
      call.reject(msg, 'SYSTEM_BARS_ERROR');
    }
  }

  private pxToVp(win: window.Window, px: number): number {
    if (px <= 0) {
      return 0;
    }
    try {
      const uiCtx: UIContext = win.getUIContext();
      return Math.round(uiCtx.px2vp(px) * 100) / 100;
    } catch {
      // fallback to display density
    }
    try {
      const density: number = display.getDefaultDisplaySync().densityPixels;
      if (density > 0) {
        return Math.round((px / density) * 100) / 100;
      }
    } catch {
      // ignore
    }
    return px;
  }

  private getInsets(call: PluginCall): void {
    const win: window.Window | null = this.windowProvider();
    if (win === null) {
      call.unavailable('Main window is not attached');
      return;
    }
    try {
      const sysArea: window.AvoidArea = win.getWindowAvoidArea(window.AvoidAreaType.TYPE_SYSTEM);
      const navArea: window.AvoidArea = win.getWindowAvoidArea(window.AvoidAreaType.TYPE_NAVIGATION_INDICATOR);
      const cutoutArea: window.AvoidArea = win.getWindowAvoidArea(window.AvoidAreaType.TYPE_CUTOUT);
      const top: number = this.pxToVp(win, Math.max(sysArea.topRect.height, cutoutArea.topRect.height));
      const bottom: number = this.pxToVp(win, Math.max(sysArea.bottomRect.height, navArea.bottomRect.height));
      const left: number = this.pxToVp(win, Math.max(sysArea.leftRect.width, cutoutArea.leftRect.width));
      const right: number = this.pxToVp(win, Math.max(sysArea.rightRect.width, cutoutArea.rightRect.width));
      const payload: Record<string, Object> = {};
      payload['top'] = top;
      payload['right'] = right;
      payload['bottom'] = bottom;
      payload['left'] = left;
      call.resolve(payload);
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), 'SYSTEM_BARS_ERROR');
    }
  }
}
