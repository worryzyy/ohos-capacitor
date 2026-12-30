import { display, UIContext, window } from '@kit.ArkUI';
import { PluginHeader } from '../bridge/BridgeProtocol';
import { PluginCall } from '../bridge/PluginCall';
import { Logger } from '../core/Logger';
import { CapacitorPlugin } from '../plugin/CapacitorPlugin';

export type MainWindowProvider = () => window.Window | null;

/**
 * Built-in Capacitor 8 `SystemBars` plugin (Edge-to-Edge standard).
 * Controls status bar and navigation indicator visibility/style and reports avoid-area insets
 * in CSS px / vp (merging TYPE_SYSTEM, TYPE_NAVIGATION_INDICATOR, and TYPE_CUTOUT consistently
 * with OneMultiController).
 */
export class SystemBarsPlugin extends CapacitorPlugin {
  private windowProvider: MainWindowProvider;
  private statusBarVisible: boolean = true;
  private navigationBarVisible: boolean = true;

  constructor(windowProvider: MainWindowProvider = () => null) {
    super();
    this.windowProvider = windowProvider;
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
    const isLightContent: boolean = style === 'DARK';
    const props: window.SystemBarProperties = {};
    if (bar === '' || bar === 'statusbar') {
      props.statusBarContentColor = isLightContent ? '#FFFFFF' : '#000000';
    }
    if (bar === '' || bar === 'navigationbar') {
      props.navigationBarContentColor = isLightContent ? '#FFFFFF' : '#000000';
    }
    try {
      await win.setWindowSystemBarProperties(props);
      call.resolve();
    } catch (err) {
      Logger.error('SystemBars', `setStyle failed: ${String(err)}`);
      call.reject(String(err), 'SYSTEM_BARS_ERROR');
    }
  }

  private async setVisibility(call: PluginCall, visible: boolean): Promise<void> {
    const win: window.Window | null = this.windowProvider();
    if (win === null) {
      call.unavailable('Main window is not attached');
      return;
    }
    const bar: string = (call.getString('bar', '') ?? '').toLowerCase();
    if (bar === '' || bar === 'statusbar') {
      this.statusBarVisible = visible;
    }
    if (bar === '' || bar === 'navigationbar') {
      this.navigationBarVisible = visible;
    }

    const enabledBars: Array<'status' | 'navigation'> = [];
    if (this.statusBarVisible) {
      enabledBars.push('status');
    }
    if (this.navigationBarVisible) {
      enabledBars.push('navigation');
    }
    try {
      await win.setWindowSystemBarEnable(enabledBars);
      call.resolve();
    } catch (err) {
      Logger.error('SystemBars', `setVisibility(${visible}) failed: ${String(err)}`);
      call.reject(String(err), 'SYSTEM_BARS_ERROR');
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
      call.reject(String(err), 'SYSTEM_BARS_ERROR');
    }
  }
}
