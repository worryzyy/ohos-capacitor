export interface PositionOptions { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number; }
export interface Position {
  timestamp: number;
  coords: {
    latitude: number;
    longitude: number;
    accuracy: number;
    altitude?: number | null;
    speed?: number | null;
    heading?: number | null;
  };
}
export interface PermissionStatus { location: string; coarseLocation: string; }
export type WatchPositionCallback = (position: Position | null, err?: unknown) => void;
export interface GeolocationPlugin {
  getCurrentPosition(options?: PositionOptions): Promise<Position>;
  watchPosition(options: PositionOptions, callback: WatchPositionCallback): Promise<string>;
  clearWatch(options: { id: string }): Promise<void>;
  checkPermissions(): Promise<PermissionStatus>;
  requestPermissions(): Promise<PermissionStatus>;
}
