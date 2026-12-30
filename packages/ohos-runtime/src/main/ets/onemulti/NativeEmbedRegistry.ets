import { NodeController, UIContext } from '@kit.ArkUI';
import { Logger } from '../core/Logger';

export interface NativeEmbedCreateParams {
  embedId: string;
  surfaceId: string;
  embedType: string;
  width: number;
  height: number;
  params: Map<string, string>;
}

export interface NativeEmbedInstance {
  readonly embedId: string;
  readonly controller: NodeController;
  onUpdate?(width: number, height: number): void;
  onTouchEvent?(touchEvent: TouchEvent): void;
  onDestroy?(): void;
}

export type NativeEmbedFactory = (uiContext: UIContext, params: NativeEmbedCreateParams) => NativeEmbedInstance;

/**
 * Pluggable ArkWeb Native Embed (同层渲染) registry.
 * Allows native ArkUI components (maps, camera preview, video players) to render inline inside Web DOM
 * via `<embed type="native/<kind>">`.
 */
export class NativeEmbedRegistry {
  private readonly factories: Map<string, NativeEmbedFactory> = new Map<string, NativeEmbedFactory>();
  private readonly activeInstances: Map<string, NativeEmbedInstance> = new Map<string, NativeEmbedInstance>();

  registerFactory(embedType: string, factory: NativeEmbedFactory): void {
    const norm: string = embedType.trim().toLowerCase();
    if (norm.length === 0) {
      return;
    }
    this.factories.set(norm, factory);
    Logger.info('NativeEmbedRegistry', `Registered native embed factory: ${norm}`);
  }

  unregisterFactory(embedType: string): void {
    this.factories.delete(embedType.trim().toLowerCase());
  }

  hasFactory(embedType: string): boolean {
    return this.factories.has(embedType.trim().toLowerCase());
  }

  getActiveInstance(embedId: string): NativeEmbedInstance | undefined {
    return this.activeInstances.get(embedId);
  }

  getActiveIds(): Array<string> {
    const ids: Array<string> = [];
    this.activeInstances.forEach((_v: NativeEmbedInstance, k: string) => {
      ids.push(k);
    });
    return ids;
  }

  createInstance(uiContext: UIContext, params: NativeEmbedCreateParams): NativeEmbedInstance | null {
    const normType: string = params.embedType.trim().toLowerCase();
    const factory: NativeEmbedFactory | undefined = this.factories.get(normType);
    if (factory === undefined) {
      Logger.warn('NativeEmbedRegistry', `No factory registered for embed type: ${params.embedType}`);
      return null;
    }
    // Clean up any prior instance with the same embedId
    this.destroyInstance(params.embedId);
    try {
      const instance: NativeEmbedInstance = factory(uiContext, params);
      this.activeInstances.set(params.embedId, instance);
      return instance;
    } catch (err) {
      Logger.error('NativeEmbedRegistry', `Factory error for ${params.embedType}: ${String(err)}`);
      return null;
    }
  }

  updateInstance(embedId: string, width: number, height: number): void {
    const inst: NativeEmbedInstance | undefined = this.activeInstances.get(embedId);
    if (inst !== undefined && inst.onUpdate) {
      try {
        inst.onUpdate(width, height);
      } catch (err) {
        Logger.warn('NativeEmbedRegistry', `onUpdate error for ${embedId}: ${String(err)}`);
      }
    }
  }

  dispatchTouch(embedId: string, touchEvent: TouchEvent): boolean {
    const inst: NativeEmbedInstance | undefined = this.activeInstances.get(embedId);
    if (inst !== undefined && inst.onTouchEvent) {
      try {
        inst.onTouchEvent(touchEvent);
        return true;
      } catch (err) {
        Logger.warn('NativeEmbedRegistry', `onTouchEvent error for ${embedId}: ${String(err)}`);
      }
    }
    return false;
  }

  destroyInstance(embedId: string): void {
    const inst: NativeEmbedInstance | undefined = this.activeInstances.get(embedId);
    if (inst === undefined) {
      return;
    }
    this.activeInstances.delete(embedId);
    if (inst.onDestroy) {
      try {
        inst.onDestroy();
      } catch (err) {
        Logger.warn('NativeEmbedRegistry', `onDestroy error for ${embedId}: ${String(err)}`);
      }
    }
  }

  destroyAll(): void {
    const ids: Array<string> = this.getActiveIds();
    for (let i = 0; i < ids.length; i++) {
      this.destroyInstance(ids[i]);
    }
    this.activeInstances.clear();
  }
}
