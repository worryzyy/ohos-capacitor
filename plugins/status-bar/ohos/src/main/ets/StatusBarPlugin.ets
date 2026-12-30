import { window } from '@kit.ArkUI';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

const HEX_COLOR_RE: RegExp = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

/**
 * Pure ArkTS `@ohos-capacitor/status-bar` plugin (drop-in replacement for `@capacitor/status-bar`).
 */
export class StatusBarPlugin extends CapacitorPlugin {
  private visible: boolean = true;
  private overlays: boolean = false;
  private style: string = 'DEFAULT';
  private backgroundColor: string = '#00000000';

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
        const res: Record<string, Object> = {};
        res['visible'] = this.visible;
        res['style'] = this.style;
        res['color'] = this.backgroundColor;
        res['overlays'] = this.overlays;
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
      if (rawStyle === 'DARK') {
        await win.setWindowSystemBarProperties({ statusBarContentColor: '#FFFFFF' });
      } else if (rawStyle === 'LIGHT') {
        await win.setWindowSystemBarProperties({ statusBarContentColor: '#000000' });
      } else {
        await win.setWindowSystemBarProperties({});
      }
      this.style = rawStyle;
      call.resolve();
    } catch (err) {
      Logger.warn('StatusBarPlugin', `setStyle failed: ${String(err)}`);
      call.reject(String(err), 'STATUS_BAR_ERROR');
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
      this.backgroundColor = color;
      call.resolve();
    } catch (err) {
      Logger.warn('StatusBarPlugin', `setBackgroundColor failed: ${String(err)}`);
      call.reject(String(err), 'STATUS_BAR_ERROR');
    }
  }

  private async handleSetVisible(call: PluginCall, show: boolean): Promise<void> {
    const win: window.Window | null = this.getMainWindow();
    if (win === null) {
      call.reject('Main window unavailable', 'UNAVAILABLE');
      return;
    }
    try {
      // Preserve navigation bar visibility instead of forcibly re-enabling it
      let navVisible: boolean = true;
      try {
        const navArea: window.AvoidArea = win.getWindowAvoidArea(window.AvoidAreaType.TYPE_NAVIGATION_INDICATOR);
        navVisible = navArea.visible;
      } catch {
        navVisible = true;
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
      this.visible = show;
      call.resolve();
    } catch (err) {
      Logger.warn('StatusBarPlugin', `setVisible(${show}) failed: ${String(err)}`);
      call.reject(String(err), 'STATUS_BAR_ERROR');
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
      this.overlays = overlay;
      call.resolve();
    } catch (err) {
      Logger.warn('StatusBarPlugin', `setOverlaysWebView(${overlay}) failed: ${String(err)}`);
      call.reject(String(err), 'STATUS_BAR_ERROR');
    }
  }
}
