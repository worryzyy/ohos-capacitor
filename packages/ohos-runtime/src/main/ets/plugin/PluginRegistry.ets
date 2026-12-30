import { Configuration, Want } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { CapacitorBridge } from '../bridge/CapacitorBridge';
import { Logger } from '../core/Logger';
import { CapacitorPlugin } from './CapacitorPlugin';

/**
 * Coordinates registration and Ability/Window lifecycle fan-out across all CapacitorPlugin instances.
 */
export class PluginRegistry {
  private readonly bridge: CapacitorBridge;
  private readonly plugins: Array<CapacitorPlugin> = [];

  constructor(bridge: CapacitorBridge) {
    this.bridge = bridge;
  }

  register(plugin: CapacitorPlugin): void {
    this.plugins.push(plugin);
    this.bridge.registerPlugin(plugin);
  }

  registerAll(plugins: Array<CapacitorPlugin>): void {
    for (let i = 0; i < plugins.length; i++) {
      this.register(plugins[i]);
    }
  }

  getRegisteredPlugins(): Array<CapacitorPlugin> {
    return [...this.plugins];
  }

  dispatchWindowAttached(win: window.Window): void {
    for (let i = 0; i < this.plugins.length; i++) {
      try {
        this.plugins[i].handleOnWindowAttached(win);
      } catch (err) {
        Logger.warn('PluginRegistry', `handleOnWindowAttached error: ${String(err)}`);
      }
    }
  }

  dispatchNewWant(want: Want): void {
    for (let i = 0; i < this.plugins.length; i++) {
      try {
        this.plugins[i].handleOnNewWant(want);
      } catch (err) {
        Logger.warn('PluginRegistry', `handleOnNewWant error: ${String(err)}`);
      }
    }
  }

  dispatchStart(): void {
    for (let i = 0; i < this.plugins.length; i++) {
      try {
        this.plugins[i].handleOnStart();
      } catch (err) {
        Logger.warn('PluginRegistry', `handleOnStart error: ${String(err)}`);
      }
    }
  }

  dispatchForeground(): void {
    for (let i = 0; i < this.plugins.length; i++) {
      try {
        this.plugins[i].handleOnForeground();
      } catch (err) {
        Logger.warn('PluginRegistry', `handleOnForeground error: ${String(err)}`);
      }
    }
  }

  dispatchBackground(): void {
    for (let i = 0; i < this.plugins.length; i++) {
      try {
        this.plugins[i].handleOnBackground();
      } catch (err) {
        Logger.warn('PluginRegistry', `handleOnBackground error: ${String(err)}`);
      }
    }
  }

  dispatchStop(): void {
    for (let i = 0; i < this.plugins.length; i++) {
      try {
        this.plugins[i].handleOnStop();
      } catch (err) {
        Logger.warn('PluginRegistry', `handleOnStop error: ${String(err)}`);
      }
    }
  }

  dispatchBackPress(): boolean {
    for (let i = 0; i < this.plugins.length; i++) {
      try {
        if (this.plugins[i].handleOnBackPress()) {
          return true;
        }
      } catch (err) {
        Logger.warn('PluginRegistry', `handleOnBackPress error: ${String(err)}`);
      }
    }
    return false;
  }

  dispatchConfigurationUpdate(config: Configuration): void {
    for (let i = 0; i < this.plugins.length; i++) {
      try {
        this.plugins[i].handleOnConfigurationUpdate(config);
      } catch (err) {
        Logger.warn('PluginRegistry', `handleOnConfigurationUpdate error: ${String(err)}`);
      }
    }
  }

  destroyAll(): void {
    for (let i = 0; i < this.plugins.length; i++) {
      try {
        this.plugins[i].onDestroy();
      } catch (err) {
        Logger.warn('PluginRegistry', `onDestroy error: ${String(err)}`);
      }
    }
    this.plugins.splice(0, this.plugins.length);
  }

  clear(): void {
    this.plugins.splice(0, this.plugins.length);
  }
}
