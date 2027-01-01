import { window } from '@kit.ArkUI';
import { Logger } from '../core/Logger';

export interface OrientationRequestEntry {
  token: string;
  orientation: window.Orientation;
  landscapeMultiWindow: boolean;
}

/**
 * Single authoritative stack-based window orientation manager (Official HarmonyOS One-Multi contract).
 *
 * Concurrency & lifecycle guarantees:
 * - Serializes all `request` / `release` / `releaseAll` / `detachWindow` operations through an internal queue
 * - Tracks `windowGeneration` so stale operations from a detached window never mutate a newly attached window
 * - Captures `originalOrientation` before first lock and restores it reliably even during `detachWindow()`
 * - Pairs `enableLandscapeMultiWindow()` / `disableLandscapeMultiWindow()` cleanly
 */
export class OrientationManager {
  private mainWindow: window.Window | null = null;
  private originalOrientation: window.Orientation | null = null;
  private landscapeMultiWindowActive: boolean = false;
  private windowGeneration: number = 0;
  private readonly stack: Array<OrientationRequestEntry> = [];
  private opChain: Promise<void> = Promise.resolve();

  isAttached(): boolean {
    return this.mainWindow !== null;
  }

  attachWindow(win: window.Window): void {
    this.windowGeneration += 1;
    this.mainWindow = win;
    this.originalOrientation = null;
    this.landscapeMultiWindowActive = false;
    this.stack.splice(0, this.stack.length);
  }

  /**
   * Captures current window + original orientation synchronously before clearing state,
   * then restores original orientation and disables landscape multi-window cleanly.
   */
  detachWindow(): Promise<void> {
    const winToRestore: window.Window | null = this.mainWindow;
    const oriToRestore: window.Orientation | null = this.originalOrientation;
    const shouldDisableLmw: boolean = this.landscapeMultiWindowActive || this.stack.some(
      (e: OrientationRequestEntry) => e.landscapeMultiWindow
    );

    this.windowGeneration += 1;
    this.stack.splice(0, this.stack.length);
    this.mainWindow = null;
    this.originalOrientation = null;
    this.landscapeMultiWindowActive = false;

    return this.enqueue(async () => {
      if (winToRestore === null) {
        return;
      }
      if (shouldDisableLmw) {
        try {
          await winToRestore.disableLandscapeMultiWindow();
        } catch (err) {
          Logger.warn('OrientationManager', `detach disableLandscapeMultiWindow warning: ${String(err)}`);
        }
      }
      if (oriToRestore !== null) {
        try {
          await winToRestore.setPreferredOrientation(oriToRestore);
        } catch (err) {
          Logger.warn('OrientationManager', `detach restore orientation(${oriToRestore}) warning: ${String(err)}`);
        }
      }
    });
  }

  getActiveStackSize(): number {
    return this.stack.length;
  }

  getOriginalOrientation(): window.Orientation | null {
    return this.originalOrientation;
  }

  request(
    token: string,
    orientation: window.Orientation,
    landscapeMultiWindow: boolean = false
  ): Promise<void> {
    if (!token || token.length === 0) {
      return Promise.resolve();
    }
    const expectedGen: number = this.windowGeneration;
    return this.enqueue(async () => {
      if (expectedGen !== this.windowGeneration || this.mainWindow === null) {
        return;
      }
      if (this.originalOrientation === null && this.stack.length === 0) {
        try {
          this.originalOrientation = this.mainWindow.getPreferredOrientation();
        } catch (err) {
          Logger.warn('OrientationManager', `getPreferredOrientation failed: ${String(err)}`);
          this.originalOrientation = window.Orientation.AUTO_ROTATION_RESTRICTED;
        }
      }
      const existingIdx: number = this.findIndex(token);
      if (existingIdx >= 0) {
        this.stack.splice(existingIdx, 1);
      }
      this.stack.push({ token, orientation, landscapeMultiWindow });
      await this.applyTop(expectedGen);
    });
  }

  release(token: string): Promise<void> {
    const expectedGen: number = this.windowGeneration;
    return this.enqueue(async () => {
      if (expectedGen !== this.windowGeneration) {
        return;
      }
      const idx: number = this.findIndex(token);
      if (idx < 0) {
        return; // strictly idempotent
      }
      this.stack.splice(idx, 1);
      if (this.stack.length > 0) {
        await this.applyTop(expectedGen);
      } else {
        await this.restoreOriginal(expectedGen);
      }
    });
  }

  releaseAll(): Promise<void> {
    const expectedGen: number = this.windowGeneration;
    return this.enqueue(async () => {
      if (expectedGen !== this.windowGeneration) {
        return;
      }
      if (this.stack.length === 0 && !this.landscapeMultiWindowActive && this.originalOrientation === null) {
        return;
      }
      this.stack.splice(0, this.stack.length);
      await this.restoreOriginal(expectedGen);
    });
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    const next: Promise<void> = this.opChain.then(task, task);
    this.opChain = next.catch(() => {});
    return next;
  }

  private findIndex(token: string): number {
    for (let i = 0; i < this.stack.length; i++) {
      if (this.stack[i].token === token) {
        return i;
      }
    }
    return -1;
  }

  private async applyTop(expectedGen: number): Promise<void> {
    if (expectedGen !== this.windowGeneration || this.mainWindow === null || this.stack.length === 0) {
      return;
    }
    const top: OrientationRequestEntry = this.stack[this.stack.length - 1];
    try {
      await this.mainWindow.setPreferredOrientation(top.orientation);
    } catch (err) {
      Logger.warn('OrientationManager', `setPreferredOrientation(${top.orientation}) failed: ${String(err)}`);
    }
    if (expectedGen === this.windowGeneration) {
      await this.syncLandscapeMultiWindow(top.landscapeMultiWindow, expectedGen);
    }
  }

  private async restoreOriginal(expectedGen: number): Promise<void> {
    await this.syncLandscapeMultiWindow(false, expectedGen);
    if (expectedGen !== this.windowGeneration) {
      return;
    }
    if (this.mainWindow !== null && this.originalOrientation !== null) {
      const target: window.Orientation = this.originalOrientation;
      this.originalOrientation = null;
      try {
        await this.mainWindow.setPreferredOrientation(target);
      } catch (err) {
        Logger.warn('OrientationManager', `restoreOriginal(${target}) failed: ${String(err)}`);
      }
    } else {
      this.originalOrientation = null;
    }
  }

  private async syncLandscapeMultiWindow(enable: boolean, expectedGen: number): Promise<void> {
    if (expectedGen !== this.windowGeneration || this.mainWindow === null || enable === this.landscapeMultiWindowActive) {
      return;
    }
    try {
      if (enable) {
        await this.mainWindow.enableLandscapeMultiWindow();
      } else {
        await this.mainWindow.disableLandscapeMultiWindow();
      }
      if (expectedGen === this.windowGeneration) {
        this.landscapeMultiWindowActive = enable;
      }
    } catch (err) {
      Logger.warn('OrientationManager', `landscapeMultiWindow(${enable}) warning: ${String(err)}`);
    }
  }
}
