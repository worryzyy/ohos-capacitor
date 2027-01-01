import { common, UIAbility, Want } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { webview } from '@kit.ArkWeb';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { CapacitorConfig } from '../core/CapacitorConfig';
import { ErrorUtils } from '../core/ErrorUtils';
import { Logger } from '../core/Logger';
import { ParsedUrl, SecurityPolicy } from '../core/SecurityPolicy';
import { OrientationManager } from '../onemulti/OrientationManager';
import { LocalSchemeHandler } from '../server/LocalSchemeHandler';
import {
  BridgeCallEnvelope,
  BridgeEventEnvelope,
  BridgeHandshakePayload,
  BridgeReplyEnvelope,
  PluginHeader,
  PluginMethodHeader
} from './BridgeProtocol';
import { NativeBridgeScript } from './NativeBridgeScript';
import { PluginCall } from './PluginCall';

const STANDARD_EVENT_METHODS: Set<string> = new Set<string>([
  'addListener',
  'removeListener',
  'removeAllListeners'
]);

/**
 * Shared state between built-in `SystemBars` and `@ohos-capacitor/status-bar`.
 */
export interface SharedSystemBarsState {
  statusBarVisible: boolean;
  navigationBarVisible: boolean;
  navigationBarVisibilitySet: boolean;
  statusBarStyle: string;
  statusBarBackgroundColor: string;
  overlaysWebView: boolean;
}

/**
 * Minimal plugin contract invoked by CapacitorBridge.
 */
export interface BridgePluginHandler {
  getPluginHeader(): PluginHeader;
  invoke(methodName: string, call: PluginCall): void | Promise<void>;
  onLoad?(bridge: CapacitorBridge): void;
  onPageReset?(): void;
  onDestroy?(): void;
}

/**
 * Core Capacitor 8 ArkWeb Bridge Host.
 *
 * Security & lifecycle guarantees:
 * - Custom scheme asset serving via `LocalSchemeHandler`
 * - ArkWeb-compliant `scriptRules` (`<scheme>://` for custom schemes + runtime origin self-check)
 * - Per-instance random handshake token for `WebMessagePort` binding (blocks iframe port hijacking)
 * - Per-navigation `portGeneration` isolation (drops stale async replies & clears saved calls/events)
 * - Strict method whitelist & plain-object options validation on inbound bridge calls
 */
export class CapacitorBridge {
  readonly context: common.Context;
  readonly config: CapacitorConfig;
  readonly policy: SecurityPolicy;
  readonly localServer: LocalSchemeHandler;

  private controller: webview.WebviewController | null = null;
  private mainWindow: window.Window | null = null;
  private ability: UIAbility | null = null;
  private orientationManager: OrientationManager | null = null;
  private launchWant: Want | null = null;
  private splashVisible: boolean = false;
  private splashListener: ((visible: boolean) => void) | null = null;
  private nativePort: webview.WebMessagePort | null = null;
  private activeAuthorizedOrigin: string | null = null;
  private portGeneration: number = 0;
  private readonly portHandshakeToken: string;
  private readonly plugins: Map<string, BridgePluginHandler> = new Map<string, BridgePluginHandler>();
  private readonly savedCalls: Map<string, PluginCall> = new Map<string, PluginCall>();
  private readonly pendingOutgoingEvents: Array<string> = [];
  private readonly systemBarsState: SharedSystemBarsState = {
    statusBarVisible: true,
    navigationBarVisible: true,
    navigationBarVisibilitySet: false,
    statusBarStyle: 'DEFAULT',
    statusBarBackgroundColor: '#00000000',
    overlaysWebView: false
  };
  private destroyed: boolean = false;

  constructor(context: common.Context, config?: CapacitorConfig) {
    this.context = context;
    this.config = config ?? CapacitorConfig.loadFromRawfile(context);
    this.policy = new SecurityPolicy(
      this.config.scheme,
      this.config.hostname,
      this.config.serverUrl,
      this.config.allowNavigation
    );
    this.localServer = new LocalSchemeHandler(this.context, this.config, this.policy);
    this.portHandshakeToken = CapacitorBridge.generateHandshakeToken();
  }

  /**
   * Call once during Ability initialization before any Web component is mounted.
   */
  static initializeEngine(schemeName: string = 'capacitor', allowRemoteDisplay: boolean = false): void {
    LocalSchemeHandler.registerCustomSchemes(schemeName, allowRemoteDisplay);
  }

  private static generateHandshakeToken(): string {
    try {
      const rand: cryptoFramework.Random = cryptoFramework.createRandom();
      const blob: cryptoFramework.DataBlob = rand.generateRandomSync(16);
      let hex: string = '';
      for (let i = 0; i < blob.data.length; i++) {
        hex += blob.data[i].toString(16).padStart(2, '0');
      }
      if (hex.length === 32) {
        return `__ohos_cap_port_${hex}__`;
      }
    } catch {
      // Fallback only in environments where cryptoFramework is unavailable
    }
    const a: string = Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
    const b: string = Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
    const c: string = Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
    return `__ohos_cap_port_${a}${b}${c}__`;
  }

  getPortHandshakeToken(): string {
    return this.portHandshakeToken;
  }

  getPortGeneration(): number {
    return this.portGeneration;
  }

  setMainWindow(win: window.Window | null): void {
    this.mainWindow = win;
  }

  getMainWindow(): window.Window | null {
    return this.mainWindow;
  }

  setAbility(ability: UIAbility | null): void {
    this.ability = ability;
  }

  getAbility(): UIAbility | null {
    return this.ability;
  }

  setOrientationManager(om: OrientationManager | null): void {
    this.orientationManager = om;
  }

  getOrientationManager(): OrientationManager | null {
    return this.orientationManager;
  }

  getSystemBarsState(): SharedSystemBarsState {
    return this.systemBarsState;
  }

  convertFileSrc(filePath: string): string {
    if (!filePath || filePath.length === 0) {
      return filePath;
    }
    const base: string = this.config.getLocalUrl().replace(/\/+$/, '');
    if (filePath.startsWith('file://')) {
      const fsPath: string = SecurityPolicy.fileUriToPath(filePath);
      const cleanPath: string = fsPath.startsWith('/') ? fsPath : `/${fsPath}`;
      return `${base}/_capacitor_file_${SecurityPolicy.encodePathForUrl(cleanPath)}`;
    }
    if (filePath.startsWith('/')) {
      return `${base}/_capacitor_file_${SecurityPolicy.encodePathForUrl(filePath)}`;
    }
    return filePath;
  }

  setLaunchWant(want: Want | null): void {
    this.launchWant = want;
  }

  getLaunchWant(): Want | null {
    return this.launchWant;
  }

  setSplashVisible(visible: boolean): void {
    this.splashVisible = visible;
    if (this.splashListener !== null) {
      this.splashListener(visible);
    }
  }

  isSplashVisible(): boolean {
    return this.splashVisible;
  }

  setSplashListener(listener: ((visible: boolean) => void) | null): void {
    this.splashListener = listener;
    if (listener !== null) {
      listener(this.splashVisible);
    }
  }

  registerPlugin(plugin: BridgePluginHandler): void {
    const header: PluginHeader = plugin.getPluginHeader();
    this.plugins.set(header.name, plugin);
    if (plugin.onLoad) {
      plugin.onLoad(this);
    }
    Logger.info('CapacitorBridge', `Registered plugin: ${header.name}`);
  }

  registerPluginAlias(aliasName: string, plugin: BridgePluginHandler): void {
    if (aliasName.length > 0 && !this.plugins.has(aliasName)) {
      this.plugins.set(aliasName, plugin);
      Logger.info('CapacitorBridge', `Registered plugin alias: ${aliasName} -> ${plugin.getPluginHeader().name}`);
    }
  }

  getPlugin(name: string): BridgePluginHandler | undefined {
    return this.plugins.get(name);
  }

  getPluginHeaders(): Array<PluginHeader> {
    const list: Array<PluginHeader> = [];
    this.plugins.forEach((plugin: BridgePluginHandler, registeredName: string) => {
      const baseHeader: PluginHeader = plugin.getPluginHeader();
      const methods: Array<PluginMethodHeader> = [...baseHeader.methods];
      const existing: Set<string> = new Set<string>();
      for (let i = 0; i < methods.length; i++) {
        existing.add(methods[i].name);
      }
      // Always advertise standard Capacitor event methods so real @capacitor/core proxies route listeners natively:
      // addListener MUST use rtype 'callback' (matching upstream Android/iOS PluginHandle);
      // removeListener and removeAllListeners use rtype 'promise'.
      if (!existing.has('addListener')) {
        methods.push({ name: 'addListener', rtype: 'callback' });
      }
      if (!existing.has('removeListener')) {
        methods.push({ name: 'removeListener', rtype: 'promise' });
      }
      if (!existing.has('removeAllListeners')) {
        methods.push({ name: 'removeAllListeners', rtype: 'promise' });
      }
      list.push({ name: registeredName, methods });
    });
    return list;
  }

  /**
   * Generates the script string for ArkWeb `.javaScriptOnDocumentStart([{ script, scriptRules }])`.
   */
  getDocumentStartScript(): string {
    const httpCfg: Record<string, Object> = this.config.getPluginConfig('CapacitorHttp');
    const httpPatched: boolean = httpCfg['enabled'] === true;
    const payload: BridgeHandshakePayload = {
      localUrl: this.config.getLocalUrl(),
      serverUrl: this.config.getStartUrl(),
      authorizedOrigins: this.policy.getAuthorizedOrigins(),
      portHandshakeToken: this.portHandshakeToken,
      platform: 'ohos',
      isLoggingEnabled: this.config.webContentsDebuggingEnabled,
      httpPatched,
      pluginHeaders: this.getPluginHeaders()
    };
    return NativeBridgeScript.build(payload);
  }

  /**
   * ArkWeb `ScriptItem.scriptRules`:
   * Custom schemes registered with `isStandard: true` (e.g. `capacitor://localhost`) are not matched
   * by bare `capacitor://` in ArkWeb's OriginMatcher on HarmonyOS 5+/7+. We therefore pass `['*']`
   * to ArkWeb and enforce strict main-frame + `authorizedOrigins` + cryptographic nonce checks inside
   * `NativeBridgeScript` (which exits immediately on any non-authorized origin or iframe).
   */
  getDocumentStartScriptRules(): Array<string> {
    return ['*'];
  }

  attachController(controller: webview.WebviewController): void {
    this.controller = controller;
    if (this.config.webContentsDebuggingEnabled) {
      try {
        webview.WebviewController.setWebDebuggingAccess(true);
      } catch (err) {
        Logger.warn('CapacitorBridge', `setWebDebuggingAccess warning: ${String(err)}`);
      }
    }
    this.localServer.attachToController(controller);
  }

  getController(): webview.WebviewController | null {
    return this.controller;
  }

  canGoBack(): boolean {
    if (this.controller === null) {
      return false;
    }
    try {
      return this.controller.accessBackward();
    } catch {
      return false;
    }
  }

  goBack(): boolean {
    if (!this.canGoBack() || this.controller === null) {
      return false;
    }
    try {
      this.controller.backward();
      return true;
    } catch (err) {
      Logger.warn('CapacitorBridge', `controller.backward failed: ${String(err)}`);
      return false;
    }
  }

  reload(): void {
    if (this.controller === null) {
      return;
    }
    try {
      this.controller.refresh();
    } catch (err) {
      Logger.warn('CapacitorBridge', `controller.refresh failed: ${String(err)}`);
    }
  }

  loadUrl(url: string): void {
    if (this.controller === null || url.length === 0) {
      return;
    }
    try {
      this.controller.loadUrl(url);
    } catch (err) {
      Logger.warn('CapacitorBridge', `controller.loadUrl failed: ${String(err)}`);
    }
  }

  /**
   * Generates V8 bytecode code-cache for frequently loaded scripts (ArkWeb optimization).
   */
  async precompileJavaScript(
    url: string,
    script: string | Uint8Array,
    cacheOptions: webview.CacheOptions
  ): Promise<number> {
    if (this.controller === null) {
      return -1;
    }
    return await this.controller.precompileJavaScript(url, script, cacheOptions);
  }

  /**
   * Detaches the current WebviewController without destroying registered plugins,
   * allowing a CapacitorWebView component to unmount and remount safely under the same CapacitorHost.
   */
  detachController(): void {
    this.portGeneration += 1;
    this.closeActivePort();
    this.resetPageState();
    if (this.controller !== null) {
      this.localServer.detachFromController(this.controller);
      this.controller = null;
    }
  }

  private resetPageState(): void {
    this.savedCalls.clear();
    this.pendingOutgoingEvents.splice(0, this.pendingOutgoingEvents.length);
    this.plugins.forEach((plugin: BridgePluginHandler) => {
      if (plugin.onPageReset) {
        try {
          plugin.onPageReset();
        } catch (err) {
          Logger.warn('CapacitorBridge', `Plugin onPageReset warning: ${String(err)}`);
        }
      }
    });
  }

  /**
   * Call from ArkWeb `onPageBegin(event)` for the main frame.
   * Advances `portGeneration`, closes prior MessagePort, and clears stale saved calls, events, and plugin listeners.
   */
  onPageBegin(url: string): void {
    this.portGeneration += 1;
    this.closeActivePort();
    this.resetPageState();
    this.activeAuthorizedOrigin = this.policy.getAuthorizedOrigin(url);
  }

  /**
   * Call from ArkWeb `onPageEnd(event)` for the main frame.
   * Establishes the origin-bound `WebMessagePort` ONLY if the main frame URL is an authorized origin.
   */
  onPageEnd(url: string): void {
    if (this.destroyed || this.controller === null) {
      return;
    }
    const authorizedOrigin: string | null = this.policy.getAuthorizedOrigin(url);
    if (authorizedOrigin === null) {
      this.portGeneration += 1;
      this.closeActivePort();
      this.resetPageState();
      Logger.info('CapacitorBridge', `Bridge disabled for non-authorized origin: ${url}`);
      return;
    }
    this.establishMessagePort(authorizedOrigin);
  }

  /**
   * Navigation guard for ArkWeb `onLoadIntercept(event)`.
   * Returns true to block navigation inside the WebView.
   */
  shouldBlockNavigation(url: string, isMainFrame: boolean): boolean {
    if (!isMainFrame) {
      return false;
    }
    return !this.policy.isNavigationAllowed(url);
  }

  saveCall(call: PluginCall): void {
    this.savedCalls.set(call.callbackId, call);
  }

  getSavedCall(callbackId: string): PluginCall | undefined {
    return this.savedCalls.get(callbackId);
  }

  releaseCall(call: PluginCall): void {
    this.savedCalls.delete(call.callbackId);
  }

  triggerWindowJSEvent(eventName: string, data?: Record<string, Object | null>): void {
    this.sendEvent({
      type: 'event',
      target: 'window',
      eventName,
      data: data ?? {}
    });
  }

  triggerDocumentJSEvent(eventName: string, data?: Record<string, Object | null>): void {
    this.sendEvent({
      type: 'event',
      target: 'document',
      eventName,
      data: data ?? {}
    });
  }

  notifyPluginListeners(pluginId: string, eventName: string, data?: Record<string, Object | null>): void {
    this.sendEvent({
      type: 'event',
      target: 'plugin',
      pluginId,
      eventName,
      data: data ?? {}
    });
  }

  /**
   * Releases all ports, scheme handlers, saved calls, and plugin resources.
   */
  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.portGeneration += 1;
    this.closeActivePort();
    this.mainWindow = null;
    this.ability = null;
    this.orientationManager = null;
    this.launchWant = null;
    this.splashVisible = false;
    this.splashListener = null;
    this.savedCalls.clear();
    this.pendingOutgoingEvents.splice(0, this.pendingOutgoingEvents.length);

    if (this.controller !== null) {
      this.localServer.detachFromController(this.controller);
      this.controller = null;
    }
    this.plugins.forEach((plugin: BridgePluginHandler) => {
      if (plugin.onDestroy) {
        try {
          plugin.onDestroy();
        } catch (err) {
          Logger.warn('CapacitorBridge', `Plugin onDestroy warning: ${String(err)}`);
        }
      }
    });
    this.plugins.clear();
  }

  private establishMessagePort(authorizedOrigin: string): void {
    if (this.controller === null) {
      return;
    }
    this.portGeneration += 1;
    const currentGen: number = this.portGeneration;
    this.closeActivePort();

    let ports: Array<webview.WebMessagePort> = [];
    try {
      ports = this.controller.createWebMessagePorts(false);
      if (ports.length < 2) {
        Logger.error('CapacitorBridge', 'createWebMessagePorts returned fewer than 2 ports');
        this.closePortArray(ports);
        return;
      }
      const nativeSide: webview.WebMessagePort = ports[0];
      const webSide: webview.WebMessagePort = ports[1];

      // Per @ohos.web.webview.d.ts: `onMessageEvent` receives `type WebMessage = ArrayBuffer | string`
      // (as opposed to `onMessageEventExt` which receives `WebMessageExt`).
      nativeSide.onMessageEvent((message: webview.WebMessage) => {
        if (typeof message === 'string') {
          this.handleIncomingRawMessage(message, currentGen);
        }
      });

      // Note: On HarmonyOS ArkWeb, custom standard schemes (`capacitor://localhost`) require `'*'`
      // as targetOrigin in `postMessage`; origin & anti-hijack security is strictly enforced by our
      // 128-bit cryptographic `portHandshakeToken` + main-frame & origin verification in NativeBridgeScript.
      const postTargetOrigin: string =
        (authorizedOrigin.startsWith('http://') || authorizedOrigin.startsWith('https://'))
          ? authorizedOrigin
          : '*';
      this.controller.postMessage(this.portHandshakeToken, [webSide], postTargetOrigin);
      this.nativePort = nativeSide;
      this.activeAuthorizedOrigin = authorizedOrigin;
      Logger.info('CapacitorBridge', `Bound WebMessagePort (gen=${currentGen}) to ${authorizedOrigin}`);
      this.flushPendingEvents();
    } catch (err) {
      Logger.error('CapacitorBridge', `Failed to establish WebMessagePort: ${String(err)}`);
      this.closePortArray(ports);
      this.closeActivePort();
    }
  }

  private closePortArray(ports: Array<webview.WebMessagePort>): void {
    for (let i = 0; i < ports.length; i++) {
      try {
        ports[i].close();
      } catch {
        // ignore close errors
      }
    }
  }

  private closeActivePort(): void {
    if (this.nativePort !== null) {
      try {
        this.nativePort.close();
      } catch {
        // ignore close errors during teardown
      }
      this.nativePort = null;
    }
    this.activeAuthorizedOrigin = null;
  }

  private isMethodDeclared(plugin: BridgePluginHandler, methodName: string): boolean {
    if (STANDARD_EVENT_METHODS.has(methodName)) {
      return true;
    }
    const methods: Array<PluginMethodHeader> = plugin.getPluginHeader().methods;
    for (let i = 0; i < methods.length; i++) {
      if (methods[i].name === methodName) {
        return true;
      }
    }
    return false;
  }

  private handleIncomingRawMessage(rawJson: string, callGeneration: number): void {
    if (this.destroyed || this.activeAuthorizedOrigin === null || callGeneration !== this.portGeneration) {
      return;
    }
    let parsed: Object;
    try {
      parsed = JSON.parse(rawJson) as Object;
    } catch {
      Logger.warn('CapacitorBridge', 'Ignoring malformed bridge JSON payload');
      return;
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      Logger.warn('CapacitorBridge', 'Ignoring non-object bridge payload');
      return;
    }

    const envelope: BridgeCallEnvelope = parsed as BridgeCallEnvelope;
    if (typeof envelope.callbackId !== 'string' ||
      typeof envelope.pluginId !== 'string' || typeof envelope.methodName !== 'string') {
      Logger.warn('CapacitorBridge', 'Ignoring incomplete bridge call envelope');
      return;
    }

    // Validate options is either undefined or a plain object (reject primitives/arrays)
    let rawOptions: Record<string, Object> = {};
    if (envelope.options !== undefined) {
      if (typeof envelope.options !== 'object' || envelope.options === null || Array.isArray(envelope.options)) {
        const badCall: PluginCall = new PluginCall(
          envelope.callbackId,
          envelope.pluginId,
          envelope.methodName,
          {},
          (reply: BridgeReplyEnvelope) => this.sendReply(reply, callGeneration)
        );
        badCall.reject('Invalid plugin call options: expected plain object', 'INVALID_OPTIONS');
        return;
      }
      rawOptions = envelope.options;
    }

    const call: PluginCall = new PluginCall(
      envelope.callbackId,
      envelope.pluginId,
      envelope.methodName,
      rawOptions,
      (reply: BridgeReplyEnvelope) => this.sendReply(reply, callGeneration)
    );

    const plugin: BridgePluginHandler | undefined = this.plugins.get(envelope.pluginId);
    if (plugin === undefined) {
      call.reject(`Plugin "${envelope.pluginId}" is not implemented on OpenHarmony`, 'UNIMPLEMENTED');
      return;
    }

    if (!this.isMethodDeclared(plugin, envelope.methodName)) {
      call.reject(`Method "${envelope.methodName}" is not exposed on plugin "${envelope.pluginId}"`, 'UNIMPLEMENTED');
      return;
    }

    try {
      const result: void | Promise<void> = plugin.invoke(envelope.methodName, call);
      if (result instanceof Promise) {
        result.catch((err: Object) => {
          Logger.error('CapacitorBridge', `Async plugin error in ${envelope.pluginId}.${envelope.methodName}: ${String(err)}`);
          if (!call.isSettled()) {
            call.reject(ErrorUtils.formatError(err as Object), 'NATIVE_ERROR');
          }
        });
      }
    } catch (err) {
      Logger.error('CapacitorBridge', `Sync plugin error in ${envelope.pluginId}.${envelope.methodName}: ${String(err)}`);
      if (!call.isSettled()) {
        call.reject(ErrorUtils.formatError(err as Object), 'NATIVE_ERROR');
      }
    }
  }

  private sendReply(reply: BridgeReplyEnvelope, expectedGeneration: number): void {
    // Drop stale replies from prior page navigations or destroyed bridges
    if (this.destroyed || this.nativePort === null || expectedGeneration !== this.portGeneration) {
      return;
    }
    if (reply.callbackId === '-1') {
      return;
    }
    try {
      this.nativePort.postMessageEvent(JSON.stringify(reply));
    } catch (err) {
      Logger.warn('CapacitorBridge', `Failed to send reply for ${reply.callbackId}: ${String(err)}`);
    }
  }

  private sendEvent(event: BridgeEventEnvelope): void {
    if (this.destroyed) {
      return;
    }
    const serialized: string = JSON.stringify(event);
    if (this.nativePort === null) {
      if (this.pendingOutgoingEvents.length < 64) {
        this.pendingOutgoingEvents.push(serialized);
      }
      return;
    }
    try {
      this.nativePort.postMessageEvent(serialized);
    } catch (err) {
      Logger.warn('CapacitorBridge', `Failed to send event ${event.eventName}: ${String(err)}`);
    }
  }

  private flushPendingEvents(): void {
    if (this.nativePort === null || this.pendingOutgoingEvents.length === 0) {
      return;
    }
    const batch: Array<string> = this.pendingOutgoingEvents.splice(0, this.pendingOutgoingEvents.length);
    for (let i = 0; i < batch.length; i++) {
      try {
        this.nativePort.postMessageEvent(batch[i]);
      } catch (err) {
        Logger.warn('CapacitorBridge', `Failed flushing queued event: ${String(err)}`);
      }
    }
  }
}
