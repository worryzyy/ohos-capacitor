import { Permissions } from '@kit.AbilityKit';
import { geoLocationManager } from '@kit.LocationKit';
import { CapacitorPlugin, ErrorUtils, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

interface GeolocationWatcherEntry {
  call: PluginCall;
  highAccuracy: boolean;
  intervalSec: number;
}

/**
 * Pure ArkTS `@ohos-capacitor/geolocation` plugin (1:1 Capacitor v8 `@capacitor/geolocation` parity).
 *
 * Aligns with official `@kit.LocationKit` (`SingleLocationRequest`, `ContinuousLocationRequest`,
 * `getLastLocation()` for `maximumAge`, and `interval` for `minimumUpdateInterval`), automatically
 * requests permissions when ungranted, and merges highAccuracy + minimum interval across concurrent watchers.
 */
export class GeolocationPlugin extends CapacitorPlugin {
  private readonly watchers: Map<string, GeolocationWatcherEntry> = new Map<string, GeolocationWatcherEntry>();
  private readonly pendingWatchIds: Set<string> = new Set<string>();
  private readonly cancelledWatchIds: Set<string> = new Set<string>();
  private isListening: boolean = false;
  private activeHighAccuracy: boolean = false;
  private activeIntervalSec: number = 0;
  private destroyed: boolean = false;

  private readonly onLocationChange = (loc: geoLocationManager.Location): void => {
    const payload: Record<string, Object> = GeolocationPlugin.formatLocation(loc);
    this.watchers.forEach((entry: GeolocationWatcherEntry) => {
      entry.call.resolve(payload);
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
      return this.handleWatchPosition(call);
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

  private hasLocationPermission(highAccuracy: boolean = false): boolean {
    if (this.permissions === null) {
      return false;
    }
    const coarseGranted: boolean =
      this.permissions.checkPermission('ohos.permission.APPROXIMATELY_LOCATION') === 'granted';
    if (!coarseGranted) {
      return false;
    }
    if (highAccuracy) {
      return this.permissions.checkPermission('ohos.permission.LOCATION') === 'granted';
    }
    return true;
  }

  private async ensureLocationPermission(highAccuracy: boolean): Promise<boolean> {
    if (this.hasLocationPermission(highAccuracy)) {
      return true;
    }
    if (this.permissions === null) {
      return this.hasLocationPermission(false);
    }
    try {
      const requested: Array<string> = highAccuracy ? ['location'] : ['coarseLocation'];
      await this.permissions.requestAliases(this.getPermissionAliases(), requested);
    } catch (err) {
      Logger.warn('GeolocationPlugin', `Auto permission request warning: ${ErrorUtils.formatError(err as Object)}`);
    }
    // Graceful degradation: if user granted APPROXIMATELY_LOCATION only (declined fine LOCATION),
    // allow proceeding and downgrade to coarse accuracy instead of rejecting PERMISSION_DENIED.
    return this.hasLocationPermission(false);
  }

  private async handleGetCurrentPosition(call: PluginCall): Promise<void> {
    const requestedHighAccuracy: boolean = call.getBoolean('enableHighAccuracy', false) ?? false;
    if (!(await this.ensureLocationPermission(requestedHighAccuracy))) {
      call.reject('Location permission not granted.', 'PERMISSION_DENIED');
      return;
    }
    const highAccuracy: boolean = requestedHighAccuracy && this.hasLocationPermission(true);
    const rawTimeout: number = call.getDouble('timeout', 10000) ?? 10000;
    const timeoutMs: number = Math.max(1000, Math.min(30000, Math.floor(rawTimeout)));
    const maximumAge: number = Math.max(0, Math.floor(call.getDouble('maximumAge', 0) ?? 0));

    // Honor Capacitor `maximumAge` using HarmonyOS `geoLocationManager.getLastLocation()`
    if (maximumAge > 0) {
      try {
        const lastLoc: geoLocationManager.Location = geoLocationManager.getLastLocation();
        if (lastLoc && lastLoc.timeStamp > 0 && Date.now() - lastLoc.timeStamp <= maximumAge) {
          call.resolve(GeolocationPlugin.formatLocation(lastLoc));
          return;
        }
      } catch {
        // No cached location available; fall through to fresh fix
      }
    }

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
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.warn('GeolocationPlugin', `getCurrentPosition failed: ${msg}`);
      call.reject(msg, 'LOCATION_ERROR');
    }
  }

  private syncContinuousListener(): void {
    if (this.watchers.size === 0) {
      this.stopListening();
      return;
    }
    let mergedHighAccuracy: boolean = false;
    let mergedIntervalSec: number = 3600;
    const fineGranted: boolean = this.hasLocationPermission(true);
    this.watchers.forEach((entry: GeolocationWatcherEntry) => {
      if (entry.highAccuracy && fineGranted) {
        mergedHighAccuracy = true;
      }
      if (entry.intervalSec < mergedIntervalSec) {
        mergedIntervalSec = entry.intervalSec;
      }
    });
    if (
      this.isListening &&
      this.activeHighAccuracy === mergedHighAccuracy &&
      this.activeIntervalSec === mergedIntervalSec
    ) {
      return;
    }
    if (this.isListening) {
      this.stopListening();
    }
    const req: geoLocationManager.ContinuousLocationRequest = {
      interval: mergedIntervalSec,
      locationScenario: mergedHighAccuracy
        ? geoLocationManager.UserActivityScenario.NAVIGATION
        : geoLocationManager.UserActivityScenario.DAILY_LIFE_SERVICE
    };
    geoLocationManager.on('locationChange', req, this.onLocationChange);
    this.isListening = true;
    this.activeHighAccuracy = mergedHighAccuracy;
    this.activeIntervalSec = mergedIntervalSec;
  }

  private async handleWatchPosition(call: PluginCall): Promise<void> {
    const highAccuracy: boolean = call.getBoolean('enableHighAccuracy', false) ?? false;
    const minIntervalMs: number = call.getDouble('minimumUpdateInterval', 1000) ?? 1000;
    const intervalSec: number = Math.max(1, Math.min(3600, Math.round(minIntervalMs / 1000)));
    // Use call.callbackId directly so clearWatch({ id }) matches the exact watch ID returned by JS nativeCallback
    const watchId: string = call.callbackId;
    this.pendingWatchIds.add(watchId);

    const granted: boolean = await this.ensureLocationPermission(highAccuracy);
    this.pendingWatchIds.delete(watchId);
    if (this.destroyed || this.cancelledWatchIds.has(watchId)) {
      this.cancelledWatchIds.delete(watchId);
      call.setKeepAlive(false);
      if (this.bridge !== null) {
        this.bridge.releaseCall(call);
      }
      return;
    }
    if (!granted) {
      call.reject('Location permission not granted.', 'PERMISSION_DENIED');
      return;
    }

    call.setKeepAlive(true);
    this.watchers.set(watchId, { call, highAccuracy, intervalSec });
    if (this.bridge !== null) {
      this.bridge.saveCall(call);
    }

    try {
      this.syncContinuousListener();
    } catch (err) {
      const msg: string = ErrorUtils.formatError(err as Object);
      this.watchers.delete(watchId);
      call.setKeepAlive(false);
      call.reject(msg, 'WATCH_LOCATION_ERROR');
      if (this.bridge !== null) {
        this.bridge.releaseCall(call);
      }
      try {
        this.syncContinuousListener();
      } catch {
        // ignore rollback error
      }
      Logger.warn('GeolocationPlugin', `watchPosition failed: ${msg}`);
    }
  }

  private handleClearWatch(call: PluginCall): void {
    const id: string | undefined = call.getString('id');
    if (id !== undefined) {
      if (this.pendingWatchIds.has(id)) {
        this.cancelledWatchIds.add(id);
        this.pendingWatchIds.delete(id);
      }
      if (this.watchers.has(id)) {
        const existing: GeolocationWatcherEntry | undefined = this.watchers.get(id);
        this.watchers.delete(id);
        if (existing !== undefined && this.bridge !== null) {
          this.bridge.releaseCall(existing.call);
        }
      }
    }
    try {
      this.syncContinuousListener();
    } catch (err) {
      Logger.warn('GeolocationPlugin', `syncContinuousListener on clearWatch warning: ${ErrorUtils.formatError(err as Object)}`);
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
      this.activeHighAccuracy = false;
      this.activeIntervalSec = 0;
    }
  }

  private clearAllWatchers(): void {
    this.pendingWatchIds.forEach((id: string) => {
      this.cancelledWatchIds.add(id);
    });
    this.pendingWatchIds.clear();
    if (this.bridge !== null) {
      this.watchers.forEach((entry: GeolocationWatcherEntry) => {
        this.bridge?.releaseCall(entry.call);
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
    this.destroyed = true;
    this.clearAllWatchers();
    super.onDestroy();
  }
}
