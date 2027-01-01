import { connection } from '@kit.NetworkKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

interface NetworkStatusPayload {
  connected: boolean;
  connectionType: string;
}

/**
 * Pure ArkTS `@ohos-capacitor/network` plugin (drop-in replacement for `@capacitor/network`).
 * Uses `@kit.NetworkKit` `connection` with symmetric `NetConnection.unregister()` cleanup on `onDestroy()`.
 */
export class NetworkPlugin extends CapacitorPlugin {
  private netCon: connection.NetConnection | null = null;
  private registered: boolean = false;
  private registering: boolean = false;

  getPluginHeader(): PluginHeader {
    return {
      name: 'Network',
      methods: [
        { name: 'getStatus', rtype: 'promise' }
      ]
    };
  }

  protected load(): void {
    this.startMonitoring();
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void {
    if (methodName === 'getStatus') {
      const status: NetworkStatusPayload = this.queryCurrentStatus();
      const res: Record<string, Object> = {};
      res['connected'] = status.connected;
      res['connectionType'] = status.connectionType;
      call.resolve(res);
      return;
    }
    call.unimplemented(`Network.${methodName} is not implemented on OpenHarmony`);
  }

  private mapBearerTypes(bearerTypes: Array<connection.NetBearType>): string {
    for (let i = 0; i < bearerTypes.length; i++) {
      const b: connection.NetBearType = bearerTypes[i];
      if (b === connection.NetBearType.BEARER_WIFI) {
        return 'wifi';
      }
      if (b === connection.NetBearType.BEARER_CELLULAR) {
        return 'cellular';
      }
      if (b === connection.NetBearType.BEARER_ETHERNET) {
        return 'unknown';
      }
    }
    return 'unknown';
  }

  private queryCurrentStatus(): NetworkStatusPayload {
    try {
      const netHandle: connection.NetHandle = connection.getDefaultNetSync();
      if (!netHandle || netHandle.netId === 0) {
        return { connected: false, connectionType: 'none' };
      }
      const caps: connection.NetCapabilities = connection.getNetCapabilitiesSync(netHandle);
      const hasInternet: boolean =
        caps.networkCap !== undefined &&
        caps.networkCap.includes(connection.NetCap.NET_CAPABILITY_INTERNET);
      if (!hasInternet) {
        return { connected: false, connectionType: 'none' };
      }
      const connType: string = this.mapBearerTypes(caps.bearerTypes ?? []);
      return { connected: true, connectionType: connType };
    } catch (err) {
      Logger.warn('NetworkPlugin', `queryCurrentStatus fallback: ${String(err)}`);
      return { connected: false, connectionType: 'none' };
    }
  }

  private emitCurrentStatus(): void {
    const status: NetworkStatusPayload = this.queryCurrentStatus();
    const ev: Record<string, Object> = {};
    ev['connected'] = status.connected;
    ev['connectionType'] = status.connectionType;
    this.notifyListeners('networkStatusChange', ev);
  }

  private emitDisconnected(): void {
    const ev: Record<string, Object> = {};
    ev['connected'] = false;
    ev['connectionType'] = 'none';
    this.notifyListeners('networkStatusChange', ev);
  }

  private startMonitoring(): void {
    if (this.registered || this.registering) {
      return;
    }
    this.registering = true;
    try {
      const nc: connection.NetConnection = connection.createNetConnection();
      nc.on('netAvailable', () => {
        this.emitCurrentStatus();
      });
      nc.on('netCapabilitiesChange', () => {
        this.emitCurrentStatus();
      });
      nc.on('netLost', () => {
        // Re-query the active default network instead of assuming total offline
        // (e.g. Wi-Fi lost while cellular remains active).
        this.emitCurrentStatus();
      });
      nc.on('netUnavailable', () => {
        this.emitCurrentStatus();
      });
      this.netCon = nc;
      nc.register((err) => {
        this.registering = false;
        if (err) {
          Logger.warn('NetworkPlugin', `NetConnection register error: ${JSON.stringify(err)}`);
          if (this.netCon === nc) {
            this.netCon = null;
            this.registered = false;
          }
          try {
            nc.unregister(() => {});
          } catch {
            // ignore cleanup errors
          }
          return;
        }
        if (this.netCon === nc) {
          this.registered = true;
        }
      });
    } catch (err) {
      this.registering = false;
      this.netCon = null;
      this.registered = false;
      Logger.warn('NetworkPlugin', `startMonitoring warning: ${String(err)}`);
    }
  }

  onDestroy(): void {
    this.registering = false;
    if (this.netCon !== null) {
      const nc: connection.NetConnection = this.netCon;
      this.netCon = null;
      this.registered = false;
      try {
        nc.unregister((err) => {
          if (err) {
            Logger.warn('NetworkPlugin', `NetConnection unregister warning: ${JSON.stringify(err)}`);
          }
        });
      } catch {
        // ignore teardown errors
      }
    }
    super.onDestroy();
  }
}
