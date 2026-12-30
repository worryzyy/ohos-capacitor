import { common } from '@kit.AbilityKit';
import { util } from '@kit.ArkTS';
import { Logger } from './Logger';

export interface RawServerConfig {
  url?: string;
  hostname?: string;
  ohosScheme?: string;
  allowNavigation?: Array<string>;
  errorPath?: string;
  cleartext?: boolean;
}

export interface RawOhosConfig {
  scheme?: string;
  hostname?: string;
  webContentsDebuggingEnabled?: boolean;
  keyboardAvoidMode?: string;
  textZoomRatio?: number;
  autoReloadOnRenderExit?: boolean;
  deviceTypes?: Array<string>;
}

export interface RawCapacitorConfig {
  appId?: string;
  appName?: string;
  webDir?: string;
  server?: RawServerConfig;
  ohos?: RawOhosConfig;
  plugins?: Record<string, Record<string, Object>>;
}

export class CapacitorConfig {
  readonly appId: string;
  readonly appName: string;
  readonly scheme: string;
  readonly hostname: string;
  readonly serverUrl: string;
  readonly allowNavigation: Array<string>;
  readonly errorPath: string;
  readonly cleartext: boolean;
  readonly webContentsDebuggingEnabled: boolean;
  readonly keyboardAvoidMode: string;
  readonly textZoomRatio: number;
  readonly autoReloadOnRenderExit: boolean;
  readonly pluginsConfig: Record<string, Record<string, Object>>;

  constructor(raw?: RawCapacitorConfig) {
    const server: RawServerConfig = raw?.server ?? {};
    const ohos: RawOhosConfig = raw?.ohos ?? {};

    this.appId = raw?.appId ?? 'com.example.app';
    this.appName = raw?.appName ?? 'CapacitorApp';
    const rawScheme: string = server.ohosScheme ?? ohos.scheme ?? 'capacitor';
    this.scheme = rawScheme.toLowerCase();
    this.hostname = (server.hostname ?? ohos.hostname ?? 'localhost').toLowerCase();
    this.serverUrl = server.url ?? '';
    this.allowNavigation = server.allowNavigation ? [...server.allowNavigation] : [];
    this.errorPath = server.errorPath ?? '';
    this.cleartext = server.cleartext === true;
    // Security default: WebView remote debugging MUST be explicitly opted-in (never on by default in release).
    this.webContentsDebuggingEnabled = ohos.webContentsDebuggingEnabled === true;
    this.keyboardAvoidMode = ohos.keyboardAvoidMode === 'overlays' ? 'overlays' : 'resize';
    const zoom: number = typeof ohos.textZoomRatio === 'number' && !isNaN(ohos.textZoomRatio)
      ? Math.round(ohos.textZoomRatio)
      : 100;
    this.textZoomRatio = Math.min(300, Math.max(50, zoom));
    this.autoReloadOnRenderExit = ohos.autoReloadOnRenderExit !== false;
    this.pluginsConfig = raw?.plugins ?? {};
  }

  /**
   * Canonical local origin served by LocalSchemeHandler, e.g. `capacitor://localhost`.
   */
  getLocalUrl(): string {
    return `${this.scheme}://${this.hostname}`;
  }

  /**
   * Effective entry URL loaded into the main frame (remote `server.url` for live reload, else local origin).
   */
  getStartUrl(): string {
    if (this.serverUrl.length > 0) {
      return this.serverUrl;
    }
    return this.getLocalUrl();
  }

  getPluginConfig(pluginName: string): Record<string, Object> {
    if (!Object.keys(this.pluginsConfig).includes(pluginName)) {
      return {};
    }
    const cfg: Record<string, Object> | undefined = this.pluginsConfig[pluginName];
    return cfg ?? {};
  }

  static loadFromRawfile(context: common.Context, rawfilePath: string = 'capacitor.config.json'): CapacitorConfig {
    try {
      const bytes: Uint8Array = context.resourceManager.getRawFileContentSync(rawfilePath);
      const decoder: util.TextDecoder = util.TextDecoder.create('utf-8');
      const text: string = decoder.decodeToString(bytes);
      const parsed: RawCapacitorConfig = JSON.parse(text) as RawCapacitorConfig;
      return new CapacitorConfig(parsed);
    } catch (err) {
      Logger.warn('CapacitorConfig', `Failed to read ${rawfilePath}, using defaults: ${String(err)}`);
      return new CapacitorConfig();
    }
  }
}
