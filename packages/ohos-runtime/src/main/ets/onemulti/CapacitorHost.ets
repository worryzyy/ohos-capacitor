import { common, Configuration, UIAbility, Want } from '@kit.AbilityKit';
import { UIContext, window } from '@kit.ArkUI';
import { CapacitorBridge } from '../bridge/CapacitorBridge';
import { CapacitorConfig } from '../core/CapacitorConfig';
import { Logger } from '../core/Logger';
import { CapacitorPlugin } from '../plugin/CapacitorPlugin';
import { PluginRegistry } from '../plugin/PluginRegistry';
import { CapacitorCookiesPlugin } from '../plugins/CapacitorCookiesPlugin';
import { CapacitorHttpPlugin } from '../plugins/CapacitorHttpPlugin';
import { ConsolePlugin } from '../plugins/ConsolePlugin';
import { SystemBarsPlugin } from '../plugins/SystemBarsPlugin';
import { WebViewPlugin } from '../plugins/WebViewPlugin';
import { registerBuiltinNativeEmbeds } from './BuiltinNativeEmbeds';
import { NativeEmbedRegistry } from './NativeEmbedRegistry';
import { OneMultiController } from './OneMultiController';

/**
 * Unified top-level runtime facade owned by the UIAbility / WindowStage.
 * Combines Bridge, PluginRegistry, 5 built-in Capacitor 8 plugins, OneMultiController, and NativeEmbedRegistry.
 */
export class CapacitorHost {
  private static nextWebId: number = 1;

  readonly webId: string;
  readonly bridge: CapacitorBridge;
  readonly plugins: PluginRegistry;
  readonly oneMulti: OneMultiController;
  readonly nativeEmbed: NativeEmbedRegistry;
  readonly systemBarsPlugin: SystemBarsPlugin;
  private destroyed: boolean = false;

  private launchWantDispatched: boolean = false;

  constructor(
    context: common.Context,
    config?: CapacitorConfig,
    extraPlugins: Array<CapacitorPlugin> = [],
    webId?: string,
    launchWant?: Want,
    ability?: UIAbility
  ) {
    this.webId = webId !== undefined && webId.length > 0 ? webId : `cap_web_${CapacitorHost.nextWebId++}`;
    this.bridge = new CapacitorBridge(context, config);
    this.plugins = new PluginRegistry(this.bridge);
    this.oneMulti = new OneMultiController(this.bridge);
    this.bridge.setOrientationManager(this.oneMulti.orientationManager);
    if (ability !== undefined) {
      this.bridge.setAbility(ability);
    }
    if (launchWant !== undefined) {
      this.bridge.setLaunchWant(launchWant);
      this.launchWantDispatched = true;
    }
    this.nativeEmbed = new NativeEmbedRegistry();
    registerBuiltinNativeEmbeds(this.nativeEmbed, this.bridge);
    this.systemBarsPlugin = new SystemBarsPlugin(() => this.oneMulti.getMainWindow());

    this.plugins.registerAll([
      new CapacitorHttpPlugin(),
      new CapacitorCookiesPlugin(),
      this.systemBarsPlugin,
      new WebViewPlugin(),
      new ConsolePlugin()
    ]);

    if (extraPlugins.length > 0) {
      this.plugins.registerAll(extraPlugins);
    }
  }

  static initializeEngine(config?: CapacitorConfig): void {
    const scheme: string = config ? config.scheme : 'capacitor';
    const allowRemoteDisplay: boolean = config !== undefined && config.serverUrl.length > 0;
    CapacitorBridge.initializeEngine(scheme, allowRemoteDisplay);
  }

  setLaunchWant(want: Want): void {
    if (!this.destroyed) {
      this.bridge.setLaunchWant(want);
      if (!this.launchWantDispatched) {
        this.launchWantDispatched = true;
        this.plugins.dispatchNewWant(want);
      }
    }
  }

  attachWindow(win: window.Window, uiContext?: UIContext): void {
    if (this.destroyed) {
      return;
    }
    this.bridge.setMainWindow(win);
    this.oneMulti.attachWindow(win, uiContext);
    this.plugins.dispatchWindowAttached(win);
  }

  // ---- UIAbility lifecycle forwarding ----
  onStart(): void {
    if (!this.destroyed) {
      this.plugins.dispatchStart();
    }
  }

  onNewWant(want: Want): void {
    if (!this.destroyed) {
      this.bridge.setLaunchWant(want);
      this.plugins.dispatchNewWant(want);
    }
  }

  onForeground(): void {
    if (!this.destroyed) {
      this.plugins.dispatchForeground();
    }
  }

  onBackground(): void {
    if (this.destroyed) {
      return;
    }
    this.oneMulti.orientationManager.releaseAll().catch((err: Object) => {
      Logger.warn('CapacitorHost', `onBackground releaseAll warning: ${String(err)}`);
    });
    this.plugins.dispatchBackground();
  }

  onStop(): void {
    if (!this.destroyed) {
      this.plugins.dispatchStop();
    }
  }

  onBackPress(): boolean {
    if (this.destroyed) {
      return false;
    }
    if (this.plugins.dispatchBackPress()) {
      return true;
    }
    return this.bridge.goBack();
  }

  onConfigurationUpdate(config: Configuration): void {
    if (!this.destroyed) {
      this.plugins.dispatchConfigurationUpdate(config);
    }
  }

  /**
   * Idempotent full teardown owned by EntryAbility.onWindowStageDestroy / onDestroy.
   */
  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.nativeEmbed.destroyAll();
    this.oneMulti.destroy();
    this.bridge.destroy();
    this.plugins.clear();
  }
}
