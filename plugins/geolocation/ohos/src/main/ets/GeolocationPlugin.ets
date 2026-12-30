import { Permissions } from '@kit.AbilityKit';
import { geoLocationManager } from '@kit.LocationKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/geolocation` plugin (drop-in replacement for `@capacitor/geolocation`).
 * Uses `@kit.LocationKit` with symmetric `geoLocationManager.off('locationChange')` cleanup.
 */
export class GeolocationPlugin extends CapacitorPlugin {
  private readonly watchers: Map<string, PluginCall> = new Map<string, PluginCall>();
  private watchSeq: number = 0;
  private isListening: boolean = false;

  private readonly onLocationChange = (loc: geoLocationManager.Location): void => {
    const payload: Record<string, Object> = GeolocationPlugin.formatLocation(loc);
    this.watchers.forEach((watchCall: PluginCall) => {
      watchCall.resolve(payload);
    });
  };

  getPluginHeader(): PluginHeader {
    return {
      name: 'Geolocation',
      methods: [
        { name: 'getCurrentPosition', rtype: 'promise' },
        { name: 'watchPosition', rtype: 'callback' },
        { name: 'clearWatch', rtype: 'promise' },
        { name: 'checkPermissions', rtype: 'promise' },
        { name: 'requestPermissions', rtype: 'promise' }
      ]
    };
  }

  protected getPermissionAliases(): Map<string, Array<Permissions>> {
    const map: Map<string, Array<Permissions>> = new Map<string, Array<Permissions>>();
    map.set('coarseLocation', ['ohos.permission.APPROXIMATELY_LOCATION']);
    map.set('location', ['ohos.permission.APPROXIMATELY_LOCATION', 'ohos.permission.LOCATION']);
    return map;
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'getCurrentPosition') {
      return this.handleGetCurrentPosition(call);
    }
    if (methodName === 'watchPosition') {
      this.handleWatchPosition(call);
      return;
    }
    if (methodName === 'clearWatch') {
      this.handleClearWatch(call);
      return;
    }
    call.unimplemented(`Geolocation.${methodName} is not implemented on OpenHarmony`);
  }

  private static formatLocation(loc: geoLocationManager.Location): Record<string, Object> {
    const coords: Record<string, Object> = {};
    coords['latitude'] = loc.latitude;
    coords['longitude'] = loc.longitude;
    coords['accuracy'] = loc.accuracy;
    coords['altitude'] = loc.altitude;
    coords['speed'] = loc.speed;
    coords['heading'] = loc.direction;

    const payload: Record<string, Object> = {};
    payload['timestamp'] = loc.timeStamp > 0 ? loc.timeStamp : Date.now();
    payload['coords'] = coords;
    return payload;
  }

  private hasLocationPermission(): boolean {
    if (this.permissions === null) {
      return false;
    }
    return this.permissions.checkPermission('ohos.permission.APPROXIMATELY_LOCATION') === 'granted';
  }

  private async handleGetCurrentPosition(call: PluginCall): Promise<void> {
    if (!this.hasLocationPermission()) {
      call.reject('Location permission not granted. Call Geolocation.requestPermissions() first.', 'PERMISSION_DENIED');
      return;
    }
    const highAccuracy: boolean = call.getBoolean('enableHighAccuracy', false) ?? false;
    const rawTimeout: number = call.getDouble('timeout', 10000) ?? 10000;
    const timeoutMs: number = Math.max(1000, Math.min(30000, Math.floor(rawTimeout)));

    const req: geoLocationManager.SingleLocationRequest = {
      locatingPriority: highAccuracy
        ? geoLocationManager.LocatingPriority.PRIORITY_ACCURACY
        : geoLocationManager.LocatingPriority.PRIORITY_LOCATING_SPEED,
      locatingTimeoutMs: timeoutMs
    };
    try {
      const loc: geoLocationManager.Location = await geoLocationManager.getCurrentLocation(req);
      call.resolve(GeolocationPlugin.formatLocation(loc));
    } catch (err) {
      Logger.warn('GeolocationPlugin', `getCurrentPosition failed: ${String(err)}`);
      call.reject(String(err), 'LOCATION_ERROR');
    }
  }

  private handleWatchPosition(call: PluginCall): void {
    if (!this.hasLocationPermission()) {
      call.reject('Location permission not granted. Call Geolocation.requestPermissions() first.', 'PERMISSION_DENIED');
      return;
    }
    const highAccuracy: boolean = call.getBoolean('enableHighAccuracy', false) ?? false;
    call.setKeepAlive(true);
    this.watchSeq += 1;
    const watchId: string = `ohos-watch-${this.watchSeq}`;
    this.watchers.set(watchId, call);
    if (this.bridge !== null) {
      this.bridge.saveCall(call);
    }

    if (!this.isListening) {
      const req: geoLocationManager.ContinuousLocationRequest = {
        interval: 1,
        locationScenario: highAccuracy
          ? geoLocationManager.UserActivityScenario.NAVIGATION
          : geoLocationManager.UserActivityScenario.DAILY_LIFE_SERVICE
      };
      try {
        geoLocationManager.on('locationChange', req, this.onLocationChange);
        this.isListening = true;
      } catch (err) {
        this.watchers.delete(watchId);
        call.setKeepAlive(false);
        call.reject(String(err), 'WATCH_LOCATION_ERROR');
        if (this.bridge !== null) {
          this.bridge.releaseCall(call);
        }
        Logger.warn('GeolocationPlugin', `watchPosition failed: ${String(err)}`);
      }
    }
  }

  private handleClearWatch(call: PluginCall): void {
    const id: string | undefined = call.getString('id');
    if (id !== undefined && this.watchers.has(id)) {
      const existing: PluginCall | undefined = this.watchers.get(id);
      this.watchers.delete(id);
      if (existing !== undefined && this.bridge !== null) {
        this.bridge.releaseCall(existing);
      }
    }
    if (this.watchers.size === 0) {
      this.stopListening();
    }
    call.resolve();
  }

  private stopListening(): void {
    if (this.isListening) {
      try {
        geoLocationManager.off('locationChange', this.onLocationChange);
      } catch {
        // ignore teardown errors
      }
      this.isListening = false;
    }
  }

  private clearAllWatchers(): void {
    if (this.bridge !== null) {
      this.watchers.forEach((watchCall: PluginCall) => {
        this.bridge?.releaseCall(watchCall);
      });
    }
    this.watchers.clear();
    this.stopListening();
  }

  onPageReset(): void {
    this.clearAllWatchers();
    super.onPageReset();
  }

  onDestroy(): void {
    this.clearAllWatchers();
    super.onDestroy();
  }
}
