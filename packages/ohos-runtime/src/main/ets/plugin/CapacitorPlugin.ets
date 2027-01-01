import { common, Configuration, Permissions, Want } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { BridgePluginHandler, CapacitorBridge } from '../bridge/CapacitorBridge';
import { PluginHeader } from '../bridge/BridgeProtocol';
import { PluginCall } from '../bridge/PluginCall';
import { ErrorUtils } from '../core/ErrorUtils';
import { Logger } from '../core/Logger';
import { PermissionManager } from './PermissionManager';

const MAX_RETAINED_EVENTS_PER_KEY: number = 16;

/**
 * Abstract base class for all OpenHarmony Capacitor 8 plugins.
 *
 * Implements standard Capacitor 8 features out of the box:
 * - Native keepAlive event listener lifecycle (`addListener`, `removeListener`, `removeAllListeners`, `notifyListeners`)
 * - Retained event delivery for events emitted before JS subscribes
 * - Standard `checkPermissions` / `requestPermissions` via `PermissionManager`
 * - Full UIAbility & configuration lifecycle hooks with automatic cleanup on `onDestroy`
 */
export abstract class CapacitorPlugin implements BridgePluginHandler {
  protected bridge: CapacitorBridge | null = null;
  protected permissions: PermissionManager | null = null;
  private readonly eventListeners: Map<string, Array<PluginCall>> = new Map<string, Array<PluginCall>>();
  private readonly retainedEvents: Map<string, Array<Record<string, Object | null>>> =
    new Map<string, Array<Record<string, Object | null>>>();

  abstract getPluginHeader(): PluginHeader;

  protected abstract invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void>;

  /**
   * Override in subclasses that declare OpenHarmony permissions.
   */
  protected getPermissionAliases(): Map<string, Array<Permissions>> {
    return new Map<string, Array<Permissions>>();
  }

  onLoad(bridge: CapacitorBridge): void {
    this.bridge = bridge;
    this.permissions = new PermissionManager(bridge.context);
    this.load();
  }

  /**
   * Subclass initialization hook called after bridge is attached.
   */
  protected load(): void {
    // optional override
  }

  invoke(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'addListener') {
      this.handleAddListener(call);
      return;
    }
    if (methodName === 'removeListener') {
      this.handleRemoveListener(call);
      return;
    }
    if (methodName === 'removeAllListeners') {
      this.handleRemoveAllListeners(call);
      return;
    }
    if (methodName === 'checkPermissions') {
      return this.handleCheckPermissions(call);
    }
    if (methodName === 'requestPermissions') {
      return this.handleRequestPermissions(call);
    }
    return this.invokePluginMethod(methodName, call);
  }

  protected getContext(): common.Context | null {
    return this.bridge !== null ? this.bridge.context : null;
  }

  protected getUIAbilityContext(): common.UIAbilityContext | null {
    const ctx: common.Context | null = this.getContext();
    if (ctx === null) {
      return null;
    }
    return ctx as common.UIAbilityContext;
  }

  protected getMainWindow(): window.Window | null {
    return this.bridge !== null ? this.bridge.getMainWindow() : null;
  }

  protected getConfig(): Record<string, Object> {
    if (this.bridge === null) {
      return {};
    }
    return this.bridge.config.getPluginConfig(this.getPluginHeader().name);
  }

  protected async startAbilityForResult(want: Want): Promise<common.AbilityResult> {
    const uiCtx: common.UIAbilityContext | null = this.getUIAbilityContext();
    if (uiCtx === null) {
      throw new Error('UIAbilityContext is unavailable');
    }
    return uiCtx.startAbilityForResult(want);
  }

  protected hasListeners(eventName: string): boolean {
    const list: Array<PluginCall> | undefined = this.eventListeners.get(eventName);
    return list !== undefined && list.length > 0;
  }

  /**
   * Emits an event to all registered JS listeners (standard Capacitor 8 `notifyListeners` semantics).
   * If `retainUntilConsumed` is true and no listener is attached yet, queues the event until first `addListener`.
   */
  protected notifyListeners(
    eventName: string,
    data: Record<string, Object | null>,
    retainUntilConsumed: boolean = false
  ): void {
    const listeners: Array<PluginCall> | undefined = this.eventListeners.get(eventName);
    if (listeners === undefined || listeners.length === 0) {
      if (retainUntilConsumed) {
        let queue: Array<Record<string, Object | null>> | undefined = this.retainedEvents.get(eventName);
        if (queue === undefined) {
          queue = [];
          this.retainedEvents.set(eventName, queue);
        }
        if (queue.length < MAX_RETAINED_EVENTS_PER_KEY) {
          queue.push(data);
        }
      }
      return;
    }
    const snapshot: Array<PluginCall> = [...listeners];
    for (let i = 0; i < snapshot.length; i++) {
      snapshot[i].resolve(data);
    }
  }

  private handleAddListener(call: PluginCall): void {
    const eventName: string | undefined = call.getString('eventName');
    if (eventName === undefined || eventName.length === 0) {
      call.reject('Missing eventName for addListener', 'INVALID_ARGUMENT');
      return;
    }
    call.setKeepAlive(true);
    let list: Array<PluginCall> | undefined = this.eventListeners.get(eventName);
    if (list === undefined) {
      list = [];
      this.eventListeners.set(eventName, list);
    }
    list.push(call);
    if (this.bridge !== null) {
      this.bridge.saveCall(call);
    }

    const retained: Array<Record<string, Object | null>> | undefined = this.retainedEvents.get(eventName);
    if (retained !== undefined && retained.length > 0) {
      const batch: Array<Record<string, Object | null>> = retained.splice(0, retained.length);
      this.retainedEvents.delete(eventName);
      for (let i = 0; i < batch.length; i++) {
        call.resolve(batch[i]);
      }
    }
  }

  private handleRemoveListener(call: PluginCall): void {
    const eventName: string | undefined = call.getString('eventName');
    const targetCallbackId: string | undefined = call.getString('callbackId');
    if (eventName !== undefined && targetCallbackId !== undefined) {
      const list: Array<PluginCall> | undefined = this.eventListeners.get(eventName);
      if (list !== undefined) {
        for (let i = list.length - 1; i >= 0; i--) {
          if (list[i].callbackId === targetCallbackId) {
            const removed: PluginCall = list[i];
            list.splice(i, 1);
            if (this.bridge !== null) {
              this.bridge.releaseCall(removed);
            }
          }
        }
        if (list.length === 0) {
          this.eventListeners.delete(eventName);
        }
      }
    }
    call.resolve();
  }

  private handleRemoveAllListeners(call: PluginCall): void {
    this.clearAllListeners(true);
    call.resolve();
  }

  protected clearAllListeners(clearRetained: boolean = true): void {
    if (this.bridge !== null) {
      this.eventListeners.forEach((calls: Array<PluginCall>) => {
        for (let i = 0; i < calls.length; i++) {
          this.bridge?.releaseCall(calls[i]);
        }
      });
    }
    this.eventListeners.clear();
    if (clearRetained) {
      this.retainedEvents.clear();
    }
  }

  protected handleCheckPermissions(call: PluginCall): void | Promise<void> {
    if (this.permissions === null) {
      call.reject('PermissionManager not initialized', 'UNAVAILABLE');
      return;
    }
    const status: Record<string, Object> = this.permissions.checkAliases(this.getPermissionAliases());
    call.resolve(status);
  }

  protected async handleRequestPermissions(call: PluginCall): Promise<void> {
    if (this.permissions === null) {
      call.reject('PermissionManager not initialized', 'UNAVAILABLE');
      return;
    }
    const requested: Array<string> | undefined = call.getArray<string>('permissions');
    try {
      const status: Record<string, Object> = await this.permissions.requestAliases(
        this.getPermissionAliases(),
        requested
      );
      call.resolve(status);
    } catch (err) {
      Logger.error(this.getPluginHeader().name, `requestPermissions failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'PERMISSION_ERROR');
    }
  }

  onPageReset(): void {
    // Clear stale keepAlive listeners on WebView navigation/reload, while preserving
    // unconsumed retained cold-start events (matching upstream Capacitor behavior)
    this.clearAllListeners(false);
  }

  // ---- Lifecycle hooks (override in subclasses as needed) ----
  handleOnWindowAttached(_win: window.Window): void {}
  handleOnNewWant(_want: Want): void {}
  handleOnStart(): void {}
  handleOnForeground(): void {}
  handleOnBackground(): void {}
  handleOnStop(): void {}
  handleOnBackPress(): boolean { return false; }
  handleOnConfigurationUpdate(_config: Configuration): void {}

  onDestroy(): void {
    this.clearAllListeners();
    this.bridge = null;
    this.permissions = null;
  }
}
