import { display, window } from '@kit.ArkUI';
import { CapacitorPlugin, ErrorUtils, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/screen-orientation` plugin (drop-in replacement for `@capacitor/screen-orientation`).
 */
export class ScreenOrientationPlugin extends CapacitorPlugin {
  private displayListener: ((displayId: number) => void) | null = null;
  private lastType: string = 'portrait-primary';

  getPluginHeader(): PluginHeader {
    return {
      name: 'ScreenOrientation',
      methods: [
        { name: 'orientation', rtype: 'promise' },
        { name: 'lock', rtype: 'promise' },
        { name: 'unlock', rtype: 'promise' }
      ]
    };
  }

  protected load(): void {
    this.lastType = this.readCurrentOrientation();
    try {
      this.displayListener = (_displayId: number) => {
        const current: string = this.readCurrentOrientation();
        if (current !== this.lastType) {
          this.lastType = current;
          const ev: Record<string, Object> = {};
          ev['type'] = current;
          this.notifyListeners('screenOrientationChange', ev);
        }
      };
      display.on('change', this.displayListener);
    } catch (err) {
      Logger.warn('ScreenOrientationPlugin', `display.on('change') warning: ${String(err)}`);
    }
  }

  onDestroy(): void {
    if (this.displayListener !== null) {
      try {
        display.off('change', this.displayListener);
      } catch {
        // Ignore teardown errors
      }
      this.displayListener = null;
    }
    const om = this.bridge?.getOrientationManager() ?? null;
    if (om !== null) {
      om.release('screen_orientation_plugin').catch(() => {});
    }
    super.onDestroy();
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'orientation') {
      const res: Record<string, Object> = {};
      res['type'] = this.readCurrentOrientation();
      call.resolve(res);
      return;
    }
    if (methodName === 'lock') {
      return this.handleLock(call);
    }
    if (methodName === 'unlock') {
      return this.handleUnlock(call);
    }
    call.unimplemented(`ScreenOrientation.${methodName} is not implemented on OpenHarmony`);
  }

  private readCurrentOrientation(): string {
    try {
      const d: display.Display = display.getDefaultDisplaySync();
      const rot: number = d.rotation;
      const isLandscape: boolean = d.width > d.height;
      // Handles both portrait-natural phones and landscape-natural tablets / 2in1 PCs accurately:
      // rot 0/1 correspond to primary orientations, rot 2/3 correspond to secondary (inverted) orientations.
      if (isLandscape) {
        return (rot === 2 || rot === 3) ? 'landscape-secondary' : 'landscape-primary';
      }
      return (rot === 2 || rot === 3) ? 'portrait-secondary' : 'portrait-primary';
    } catch {
      return 'portrait-primary';
    }
  }

  private mapOrientation(type: string): window.Orientation {
    if (type === 'portrait' || type === 'portrait-primary') {
      return window.Orientation.PORTRAIT;
    }
    if (type === 'portrait-secondary') {
      return window.Orientation.PORTRAIT_INVERTED;
    }
    if (type === 'landscape' || type === 'landscape-primary') {
      return window.Orientation.LANDSCAPE;
    }
    if (type === 'landscape-secondary') {
      return window.Orientation.LANDSCAPE_INVERTED;
    }
    return window.Orientation.AUTO_ROTATION_RESTRICTED;
  }

  private async handleLock(call: PluginCall): Promise<void> {
    const om = this.bridge?.getOrientationManager() ?? null;
    const win: window.Window | null = this.bridge !== null ? this.bridge.getMainWindow() : null;
    if (win === null || (om !== null && !om.isAttached())) {
      call.reject('Main window is unavailable', 'UNAVAILABLE');
      return;
    }
    const orientation: string = call.getString('orientation', 'any') ?? 'any';
    const target: window.Orientation = this.mapOrientation(orientation);
    try {
      if (om !== null) {
        await om.request('screen_orientation_plugin', target);
      } else {
        await win.setPreferredOrientation(target);
      }
      call.resolve();
    } catch (err) {
      const codeNum: number | null = ErrorUtils.getErrorCode(err as Object);
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('ScreenOrientationPlugin', `setPreferredOrientation failed: ${msg}`);
      call.reject(msg, codeNum === 801 ? 'UNAVAILABLE' : 'LOCK_FAILED');
    }
  }

  private async handleUnlock(call: PluginCall): Promise<void> {
    const om = this.bridge?.getOrientationManager() ?? null;
    const win: window.Window | null = this.bridge !== null ? this.bridge.getMainWindow() : null;
    if (win === null || (om !== null && !om.isAttached())) {
      call.reject('Main window is unavailable', 'UNAVAILABLE');
      return;
    }
    try {
      if (om !== null) {
        await om.release('screen_orientation_plugin');
      } else {
        await win.setPreferredOrientation(window.Orientation.AUTO_ROTATION_RESTRICTED);
      }
      call.resolve();
    } catch (err) {
      if (ErrorUtils.getErrorCode(err as Object) === 801) {
        call.resolve();
        return;
      }
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('ScreenOrientationPlugin', `unlock orientation failed: ${msg}`);
      call.reject(msg, 'UNLOCK_FAILED');
    }
  }
}
