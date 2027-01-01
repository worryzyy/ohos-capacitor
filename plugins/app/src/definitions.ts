export interface AppInfo {
  name: string;
  id: string;
  build: string;
  version: string;
}
export interface AppState { isActive: boolean; }
export interface AppLaunchUrl { url?: string; }
export interface URLOpenListenerEvent { url: string; }
export interface BackButtonListenerEvent { canGoBack: boolean; }
export interface RestoredListenerEvent {
  pluginId: string;
  methodName: string;
  data?: Record<string, unknown>;
  success: boolean;
  error?: { message: string };
}
export interface PluginListenerHandle { remove: () => Promise<void>; }

export interface AppLanguageResult { value: string; }
export interface ToggleBackButtonHandlerOptions { enabled: boolean; }

export interface AppPlugin {
  exitApp(): Promise<void>;
  getInfo(): Promise<AppInfo>;
  getState(): Promise<AppState>;
  getLaunchUrl(): Promise<AppLaunchUrl>;
  minimizeApp(): Promise<void>;
  toggleBackButtonHandler(options: ToggleBackButtonHandlerOptions): Promise<void>;
  getAppLanguage(): Promise<AppLanguageResult>;
  addListener(eventName: "appStateChange", listenerFunc: (state: AppState) => void): Promise<PluginListenerHandle>;
  addListener(eventName: "appUrlOpen", listenerFunc: (event: URLOpenListenerEvent) => void): Promise<PluginListenerHandle>;
  addListener(eventName: "appRestoredResult", listenerFunc: (event: RestoredListenerEvent) => void): Promise<PluginListenerHandle>;
  addListener(eventName: "backButton", listenerFunc: (event: BackButtonListenerEvent) => void): Promise<PluginListenerHandle>;
  addListener(eventName: "pause" | "resume", listenerFunc: () => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}
