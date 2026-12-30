import type { GeolocationPlugin, PermissionStatus, Position, PositionOptions, WatchPositionCallback } from "./definitions.js";

export class GeolocationWeb implements GeolocationPlugin {
  async getCurrentPosition(_options?: PositionOptions): Promise<Position> {
    return {
      timestamp: Date.now(),
      coords: { latitude: 31.2304, longitude: 121.4737, accuracy: 25, altitude: 10, speed: 0, heading: 0 },
    };
  }
  async watchPosition(_options: PositionOptions, callback: WatchPositionCallback): Promise<string> {
    callback(await this.getCurrentPosition());
    return "web-watch-1";
  }
  async clearWatch(): Promise<void> {}
  async checkPermissions(): Promise<PermissionStatus> {
    return { location: "granted", coarseLocation: "granted" };
  }
  async requestPermissions(): Promise<PermissionStatus> {
    return { location: "granted", coarseLocation: "granted" };
  }
}
