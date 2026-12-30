import { deviceInfo } from '@kit.BasicServicesKit';
import { display, KeyboardAvoidMode, UIContext, window } from '@kit.ArkUI';
import { CapacitorBridge } from '../bridge/CapacitorBridge';
import { Logger } from '../core/Logger';
import { OrientationManager } from './OrientationManager';

export type HorizontalBreakpoint = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface SafeAreaInsetsVp {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface WindowSemanticState {
  widthVp: number;
  heightVp: number;
  breakpoint: HorizontalBreakpoint;
  deviceType: string;
  is2in1: boolean;
  foldStatus: number;
  sequence: number;
}

/**
 * Official HarmonyOS One-Multi (一多) ArkTS–H5 container controller.
 *
 * Responsibilities (strictly aligned with HarmonyOS H5-ArkTS contract):
 * - Single-source keyboard avoidance (`KeyboardAvoidMode.RESIZE` paired with Web `RESIZE_CONTENT`)
 * - Single-source safe-area CSS variable delivery (`--native-safe-*`) via authenticated MessagePort
 * - Semantic window/fold/breakpoint event bus (never reloads WebView on resize/fold/rotate)
 * - Full 2in1 (HarmonyOS PC) window management helpers
 * - Symmetric listener teardown on `destroy()`
 */
export class OneMultiController {
  readonly orientationManager: OrientationManager = new OrientationManager();
  private readonly bridge: CapacitorBridge;
  private mainWindow: window.Window | null = null;
  private uiContext: UIContext | null = null;
  private sequence: number = 0;
  private attached: boolean = false;
  private foldListenerRegistered: boolean = false;
  private lastSafeArea: SafeAreaInsetsVp = { top: 0, right: 0, bottom: 0, left: 0 };
  private lastWindowState: WindowSemanticState | null = null;

  private readonly onWindowSizeChange = (size: window.Size): void => {
    this.emitWindowSemanticState(size.width, size.height);
  };

  private readonly onAvoidAreaChange = (_data: window.AvoidAreaOptions): void => {
    this.refreshSafeArea();
  };

  private readonly onFoldStatusChange = (_status: display.FoldStatus): void => {
    if (this.mainWindow !== null) {
      try {
        const rect: window.Rect = this.mainWindow.getWindowProperties().windowRect;
        this.emitWindowSemanticState(rect.width, rect.height);
      } catch {
        // ignore
      }
    }
  };

  constructor(bridge: CapacitorBridge) {
    this.bridge = bridge;
  }

  getMainWindow(): window.Window | null {
    return this.mainWindow;
  }

  getLastSafeArea(): SafeAreaInsetsVp {
    return {
      top: this.lastSafeArea.top,
      right: this.lastSafeArea.right,
      bottom: this.lastSafeArea.bottom,
      left: this.lastSafeArea.left
    };
  }

  getLastWindowState(): WindowSemanticState | null {
    return this.lastWindowState;
  }

  static computeBreakpoint(widthVp: number): HorizontalBreakpoint {
    if (widthVp < 320) {
      return 'xs';
    }
    if (widthVp < 600) {
      return 'sm';
    }
    if (widthVp < 840) {
      return 'md';
    }
    if (widthVp < 1440) {
      return 'lg';
    }
    return 'xl';
  }

  static is2in1Device(): boolean {
    try {
      return deviceInfo.deviceType === '2in1';
    } catch {
      return false;
    }
  }

  /**
   * Call after `windowStage.loadContent(...)` completes so `UIContext` is available.
   */
  attachWindow(win: window.Window, uiContext?: UIContext): void {
    if (this.attached) {
      this.destroy();
    }
    this.mainWindow = win;
    this.uiContext = uiContext ?? this.tryGetUIContext(win);
    this.orientationManager.attachWindow(win);
    this.attached = true;

    // Single-source edge-to-edge immersion on mobile/tablet: extend content behind transparent
    // system bars so `--native-safe-*` CSS variables avoid double safe-area padding & white bars.
    if (!OneMultiController.is2in1Device()) {
      try {
        const fsRes: Promise<void> | undefined = win.setWindowLayoutFullScreen(true);
        if (fsRes !== undefined) {
          fsRes.catch((err: Object) => {
            Logger.warn('OneMultiController', `setWindowLayoutFullScreen(true) warning: ${String(err)}`);
          });
        }
      } catch (err) {
        Logger.warn('OneMultiController', `setWindowLayoutFullScreen(true) warning: ${String(err)}`);
      }
    }

    // Single-source keyboard avoidance: window RESIZE avoids Offset+Web double-shifting
    if (this.uiContext !== null && this.bridge.config.keyboardAvoidMode === 'resize') {
      try {
        this.uiContext.setKeyboardAvoidMode(KeyboardAvoidMode.RESIZE);
      } catch (err) {
        Logger.warn('OneMultiController', `setKeyboardAvoidMode(RESIZE) warning: ${String(err)}`);
      }
    }

    try {
      win.on('windowSizeChange', this.onWindowSizeChange);
      win.on('avoidAreaChange', this.onAvoidAreaChange);
    } catch (err) {
      Logger.warn('OneMultiController', `Window listener registration warning: ${String(err)}`);
    }

    try {
      if (display.isFoldable()) {
        display.on('foldStatusChange', this.onFoldStatusChange);
        this.foldListenerRegistered = true;
      }
    } catch (err) {
      Logger.warn('OneMultiController', `Fold listener registration warning: ${String(err)}`);
    }

    // Emit initial snapshot
    this.refreshSafeArea();
    try {
      const rect: window.Rect = win.getWindowProperties().windowRect;
      this.emitWindowSemanticState(rect.width, rect.height);
    } catch {
      // ignore if windowRect unavailable
    }
  }

  /**
   * Re-emits latest safe-area & window semantic state after a page navigation finishes (`onPageEnd`).
   */
  syncStateToWeb(): void {
    this.refreshSafeArea();
    if (this.lastWindowState !== null) {
      this.pushWindowState(this.lastWindowState);
    }
  }

  /**
   * HarmonyOS 2in1 PC helper: toggle native titlebar decor visibility for immersive desktop apps.
   */
  setWindowDecorVisible(visible: boolean): void {
    if (this.mainWindow === null || !OneMultiController.is2in1Device()) {
      return;
    }
    try {
      this.mainWindow.setWindowDecorVisible(visible);
    } catch (err) {
      Logger.warn('OneMultiController', `setWindowDecorVisible(${visible}) warning: ${String(err)}`);
    }
  }

  /**
   * HarmonyOS 2in1 PC helper: maximize / recover window cleanly.
   */
  async setMaximized(maximize: boolean): Promise<void> {
    if (this.mainWindow === null || !OneMultiController.is2in1Device()) {
      return;
    }
    try {
      if (maximize) {
        await this.mainWindow.maximize();
      } else {
        await this.mainWindow.recover();
      }
    } catch (err) {
      Logger.warn('OneMultiController', `setMaximized(${maximize}) warning: ${String(err)}`);
    }
  }

  /**
   * Releases all window/fold listeners and resets orientation locks cleanly.
   */
  destroy(): void {
    if (!this.attached) {
      return;
    }
    this.attached = false;
    if (this.mainWindow !== null) {
      try {
        this.mainWindow.off('windowSizeChange', this.onWindowSizeChange);
      } catch {
        // ignore
      }
      try {
        this.mainWindow.off('avoidAreaChange', this.onAvoidAreaChange);
      } catch {
        // ignore
      }
    }
    if (this.foldListenerRegistered) {
      try {
        display.off('foldStatusChange', this.onFoldStatusChange);
      } catch {
        // ignore
      }
      this.foldListenerRegistered = false;
    }
    this.orientationManager.detachWindow().catch((err: Object) => {
      Logger.warn('OneMultiController', `orientation detach warning: ${String(err)}`);
    });
    this.mainWindow = null;
    this.uiContext = null;
  }

  private tryGetUIContext(win: window.Window): UIContext | null {
    try {
      return win.getUIContext();
    } catch {
      return null;
    }
  }

  private pxToVp(px: number): number {
    if (px <= 0) {
      return 0;
    }
    if (this.uiContext !== null) {
      try {
        return Math.round(this.uiContext.px2vp(px) * 100) / 100;
      } catch {
        // fallback below
      }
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

  private refreshSafeArea(): void {
    if (this.mainWindow === null) {
      return;
    }
    try {
      const sysArea: window.AvoidArea = this.mainWindow.getWindowAvoidArea(window.AvoidAreaType.TYPE_SYSTEM);
      const navArea: window.AvoidArea = this.mainWindow.getWindowAvoidArea(window.AvoidAreaType.TYPE_NAVIGATION_INDICATOR);
      const cutoutArea: window.AvoidArea = this.mainWindow.getWindowAvoidArea(window.AvoidAreaType.TYPE_CUTOUT);
      const insets: SafeAreaInsetsVp = {
        top: this.pxToVp(Math.max(sysArea.topRect.height, cutoutArea.topRect.height)),
        right: this.pxToVp(Math.max(sysArea.rightRect.width, cutoutArea.rightRect.width)),
        bottom: this.pxToVp(Math.max(sysArea.bottomRect.height, navArea.bottomRect.height)),
        left: this.pxToVp(Math.max(sysArea.leftRect.width, cutoutArea.leftRect.width))
      };
      this.lastSafeArea = insets;
      const safePayload: Record<string, Object> = {};
      safePayload['top'] = insets.top;
      safePayload['right'] = insets.right;
      safePayload['bottom'] = insets.bottom;
      safePayload['left'] = insets.left;
      this.bridge.triggerWindowJSEvent('ohosSafeAreaChange', safePayload);
    } catch (err) {
      Logger.warn('OneMultiController', `refreshSafeArea warning: ${String(err)}`);
    }
  }

  private emitWindowSemanticState(widthPx: number, heightPx: number): void {
    const widthVp: number = this.pxToVp(widthPx);
    const heightVp: number = this.pxToVp(heightPx);
    let foldStatus: number = 0;
    try {
      if (display.isFoldable()) {
        foldStatus = display.getFoldStatus();
      }
    } catch {
      foldStatus = 0;
    }
    let devType: string = 'phone';
    try {
      devType = deviceInfo.deviceType;
    } catch {
      devType = 'phone';
    }
    this.sequence += 1;
    const state: WindowSemanticState = {
      widthVp,
      heightVp,
      breakpoint: OneMultiController.computeBreakpoint(widthVp),
      deviceType: devType,
      is2in1: devType === '2in1',
      foldStatus,
      sequence: this.sequence
    };
    this.lastWindowState = state;
    this.pushWindowState(state);
  }

  private pushWindowState(state: WindowSemanticState): void {
    const payload: Record<string, Object> = {};
    payload['widthVp'] = state.widthVp;
    payload['heightVp'] = state.heightVp;
    payload['breakpoint'] = state.breakpoint;
    payload['deviceType'] = state.deviceType;
    payload['is2in1'] = state.is2in1;
    payload['foldStatus'] = state.foldStatus;
    payload['sequence'] = state.sequence;
    this.bridge.triggerWindowJSEvent('ohosWindowChange', payload);
  }
}
