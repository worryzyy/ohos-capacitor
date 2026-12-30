import { AbilityConstant, Configuration, UIAbility, Want } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { CapacitorConfig, CapacitorHost, Logger } from '@ohos-capacitor/runtime';
import { getGeneratedCapacitorPlugins } from '../generated/CapacitorPluginRegistry';

export default class EntryAbility extends UIAbility {
  private host: CapacitorHost | null = null;
  private readonly storage: LocalStorage = new LocalStorage();

  onCreate(want: Want, _launchParam: AbilityConstant.LaunchParam): void {
    const config: CapacitorConfig = CapacitorConfig.loadFromRawfile(this.context);
    CapacitorHost.initializeEngine(config);
    this.host = new CapacitorHost(this.context, config, getGeneratedCapacitorPlugins());
    this.host.setLaunchWant(want);
    this.host.onStart();
    this.storage.setOrCreate<CapacitorHost>('capacitorHost', this.host);
    Logger.info('EntryAbility', `Initialized CapacitorHost for ${config.appId}`);
  }

  onNewWant(want: Want, _launchParam: AbilityConstant.LaunchParam): void {
    this.host?.onNewWant(want);
  }

  onWindowStageCreate(windowStage: window.WindowStage): void {
    windowStage.loadContent('pages/Index', this.storage, (err) => {
      if (err && err.code) {
        Logger.error('EntryAbility', `loadContent failed: ${JSON.stringify(err)}`);
        return;
      }
      try {
        const mainWin: window.Window = windowStage.getMainWindowSync();
        this.host?.attachWindow(mainWin, mainWin.getUIContext());
      } catch (winErr) {
        Logger.error('EntryAbility', `attachWindow failed: ${String(winErr)}`);
      }
    });
  }

  onWindowStageDestroy(): void {
    if (this.host !== null) {
      this.host.onStop();
      this.host.destroy();
      this.host = null;
    }
  }

  onForeground(): void {
    this.host?.onForeground();
  }

  onBackground(): void {
    this.host?.onBackground();
  }

  onConfigurationUpdate(newConfig: Configuration): void {
    this.host?.onConfigurationUpdate(newConfig);
  }

  onDestroy(): void {
    if (this.host !== null) {
      this.host.onStop();
      this.host.destroy();
      this.host = null;
    }
  }
}
