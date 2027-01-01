import { preferences } from '@kit.ArkData';
import { PluginHeader } from '../bridge/BridgeProtocol';
import { PluginCall } from '../bridge/PluginCall';
import { ErrorUtils } from '../core/ErrorUtils';
import { Logger } from '../core/Logger';
import { CapacitorPlugin } from '../plugin/CapacitorPlugin';

const WEBVIEW_PREFS_NAME: string = 'ohos_capacitor_webview';
const KEY_SERVER_BASE_PATH: string = 'serverBasePath';

/**
 * Built-in Capacitor 8 `WebView` plugin for OTA/dynamic base path switching (`setServerBasePath` etc.).
 * Security: path boundaries are strictly enforced by `LocalSchemeHandler`.
 */
export class WebViewPlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'WebView',
      methods: [
        { name: 'setServerAssetPath', rtype: 'promise' },
        { name: 'setServerBasePath', rtype: 'promise' },
        { name: 'persistServerBasePath', rtype: 'promise' },
        { name: 'getServerBasePath', rtype: 'promise' }
      ]
    };
  }

  protected override load(): void {
    // Restore persisted OTA serverBasePath if previously saved
    const ctx = this.getContext();
    if (ctx === null || this.bridge === null) {
      return;
    }
    try {
      const store: preferences.Preferences = preferences.getPreferencesSync(ctx, { name: WEBVIEW_PREFS_NAME });
      const saved: preferences.ValueType = store.getSync(KEY_SERVER_BASE_PATH, '');
      if (typeof saved === 'string' && saved.length > 0) {
        this.bridge.localServer.setServerBasePath(saved);
      }
    } catch (err) {
      Logger.warn('WebViewPlugin', `Could not restore persisted serverBasePath: ${String(err)}`);
    }
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (this.bridge === null) {
      call.unavailable('Bridge is not initialized');
      return;
    }
    if (methodName === 'setServerAssetPath') {
      const path: string | undefined = call.getString('path');
      if (path === undefined || !this.bridge.localServer.setAssetBaseDir(path)) {
        call.reject('Invalid server asset path', 'INVALID_ARGUMENT');
        return;
      }
      this.bridge.loadUrl(this.bridge.config.getLocalUrl());
      call.resolve();
      return;
    }
    if (methodName === 'setServerBasePath') {
      const path: string | undefined = call.getString('path');
      if (path === undefined || !this.bridge.localServer.setServerBasePath(path)) {
        call.reject('Invalid or disallowed serverBasePath outside app sandbox', 'INVALID_ARGUMENT');
        return;
      }
      this.bridge.loadUrl(this.bridge.config.getLocalUrl());
      call.resolve();
      return;
    }
    if (methodName === 'getServerBasePath') {
      const res: Record<string, Object> = {};
      res['path'] = this.bridge.localServer.getServerBasePath();
      call.resolve(res);
      return;
    }
    if (methodName === 'persistServerBasePath') {
      return this.persistServerBasePath(call);
    }
    call.unimplemented();
  }

  private async persistServerBasePath(call: PluginCall): Promise<void> {
    const ctx = this.getContext();
    if (ctx === null || this.bridge === null) {
      call.unavailable('Context unavailable');
      return;
    }
    try {
      const store: preferences.Preferences = preferences.getPreferencesSync(ctx, { name: WEBVIEW_PREFS_NAME });
      store.putSync(KEY_SERVER_BASE_PATH, this.bridge.localServer.getServerBasePath());
      await store.flush();
      call.resolve();
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), 'PERSIST_ERROR');
    }
  }
}
