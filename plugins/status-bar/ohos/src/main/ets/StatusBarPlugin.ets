import { ConfigurationConstant } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import {
  CapacitorPlugin,
  ErrorUtils,
  Logger,
  PluginCall,
  PluginHeader,
  SharedSystemBarsState
} from '@ohos-capacitor/runtime';

const HEX_COLOR_RE: RegExp = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

/**
 * Pure ArkTS `@ohos-capacitor/status-bar` plugin (drop-in replacement for `@capacitor/status-bar`).
 * Shares unified bar state with built-in `SystemBars` via `CapacitorBridge.getSystemBarsState()`
 * and adapts `DEFAULT` style to system dark mode (`ConfigurationConstant.ColorMode`).
 */
export class StatusBarPlugin extends CapacitorPlugin {
  private readonly fallbackState: SharedSystemBarsState = {
    statusBarVisible: true,
    navigationBarVisible: true,
    navigationBarVisibilitySet: false,
    statusBarStyle: 'DEFAULT',
    statusBarBackgroundColor: '#00000000',
    overlaysWebView: false
  };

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

  getPluginHeader(): PluginHeader {
    return {
      name: 'StatusBar',
      methods: [
        { name: 'setStyle', rtype: 'promise' },
        { name: 'setBackgroundColor', rtype: 'promise' },
        { name: 'show', rtype: 'promise' },
        { name: 'hide', rtype: 'promise' },
        { name: 'getInfo', rtype: 'promise' },
        { name: 'setOverlaysWebView', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    switch (methodName) {
      case 'setStyle':
        return this.handleSetStyle(call);
      case 'setBackgroundColor':
        return this.handleSetBackgroundColor(call);
      case 'show':
        return this.handleSetVisible(call, true);
      case 'hide':
        return this.handleSetVisible(call, false);
      case 'getInfo': {
        const state: SharedSystemBarsState = this.getBarsState();
        const res: Record<string, Object> = {};
        res['visible'] = state.statusBarVisible;
        res['style'] = state.statusBarStyle;
        res['color'] = state.statusBarBackgroundColor;
        res['overlays'] = state.overlaysWebView;
        call.resolve(res);
        return;
      }
      case 'setOverlaysWebView':
        return this.handleSetOverlays(call);
      default:
        call.unimplemented(`StatusBar.${methodName} is not implemented on OpenHarmony`);
    }
  }

  private async handleSetStyle(call: PluginCall): Promise<void> {
    const win: window.Window | null = this.getMainWindow();
    if (win === null) {
      call.reject('Main window unavailable', 'UNAVAILABLE');
      return;
    }
    const rawStyle: string = (call.getString('style', 'DEFAULT') ?? 'DEFAULT').toUpperCase();
    if (rawStyle !== 'DARK' && rawStyle !== 'LIGHT' && rawStyle !== 'DEFAULT') {
      call.reject(`Invalid status bar style "${rawStyle}"; expected DARK, LIGHT, or DEFAULT`, 'INVALID_ARGUMENT');
      return;
    }
    try {
      const isLightIcons: boolean = rawStyle === 'DARK' || (rawStyle === 'DEFAULT' && this.isSystemDarkMode());
      await win.setWindowSystemBarProperties({
        statusBarContentColor: isLightIcons ? '#FFFFFF' : '#000000'
      });
      this.getBarsState().statusBarStyle = rawStyle;
      call.resolve();
    } catch (err) {
      if (ErrorUtils.getErrorCode(err as Object) === 801) {
        this.getBarsState().statusBarStyle = rawStyle;
        call.resolve();
        return;
      }
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('StatusBarPlugin', `setStyle failed: ${msg}`);
      call.reject(msg, 'STATUS_BAR_ERROR');
    }
  }

  private async handleSetBackgroundColor(call: PluginCall): Promise<void> {
    const win: window.Window | null = this.getMainWindow();
    if (win === null) {
      call.reject('Main window unavailable', 'UNAVAILABLE');
      return;
    }
    const color: string | undefined = call.getString('color');
    if (color === undefined || !HEX_COLOR_RE.test(color)) {
      call.reject('Invalid hex color; expected #RRGGBB or #AARRGGBB', 'INVALID_ARGUMENT');
      return;
    }
    try {
      await win.setWindowSystemBarProperties({ statusBarColor: color });
      this.getBarsState().statusBarBackgroundColor = color;
      call.resolve();
    } catch (err) {
      if (ErrorUtils.getErrorCode(err as Object) === 801) {
        this.getBarsState().statusBarBackgroundColor = color;
        call.resolve();
        return;
      }
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('StatusBarPlugin', `setBackgroundColor failed: ${msg}`);
      call.reject(msg, 'STATUS_BAR_ERROR');
    }
  }

  private async handleSetVisible(call: PluginCall, show: boolean): Promise<void> {
    const win: window.Window | null = this.getMainWindow();
    if (win === null) {
      call.reject('Main window unavailable', 'UNAVAILABLE');
      return;
    }
    try {
      const state: SharedSystemBarsState = this.getBarsState();
      let navVisible: boolean = state.navigationBarVisible;
      if (!state.navigationBarVisibilitySet) {
        try {
          const navArea: window.AvoidArea = win.getWindowAvoidArea(window.AvoidAreaType.TYPE_NAVIGATION_INDICATOR);
          navVisible = navArea.visible;
          state.navigationBarVisible = navVisible;
        } catch {
          navVisible = state.navigationBarVisible;
        }
      }
      const enabledBars: Array<'status' | 'navigation'> = [];
      if (show) {
        enabledBars.push('status');
      }
      if (navVisible) {
        enabledBars.push('navigation');
      }
      const anim: string = (call.getString('animation', 'NONE') ?? 'NONE').toUpperCase();
      if (anim === 'FADE' || anim === 'SLIDE') {
        try {
          await win.setWindowSystemBarProperties({ enableStatusBarAnimation: true });
        } catch {
          // ignore on unsupported devices / 2in1
        }
      }
      await win.setWindowSystemBarEnable(enabledBars);
      state.statusBarVisible = show;
      call.resolve();
    } catch (err) {
      if (ErrorUtils.getErrorCode(err as Object) === 801) {
        this.getBarsState().statusBarVisible = show;
        call.resolve();
        return;
      }
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('StatusBarPlugin', `setVisible(${show}) failed: ${msg}`);
      call.reject(msg, 'STATUS_BAR_ERROR');
    }
  }

  private async handleSetOverlays(call: PluginCall): Promise<void> {
    const win: window.Window | null = this.getMainWindow();
    if (win === null) {
      call.reject('Main window unavailable', 'UNAVAILABLE');
      return;
    }
    const overlay: boolean = call.getBoolean('overlay', true) ?? true;
    try {
      await win.setWindowLayoutFullScreen(overlay);
      this.getBarsState().overlaysWebView = overlay;
      call.resolve();
    } catch (err) {
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('StatusBarPlugin', `setOverlaysWebView(${overlay}) failed: ${msg}`);
      call.reject(msg, 'STATUS_BAR_ERROR');
    }
  }
}
