export interface PositionOptions {
  /** High accuracy GPS/GNSS priority (maps to LocatingPriority.PRIORITY_ACCURACY / NAVIGATION) */
  enableHighAccuracy?: boolean;
  /** Maximum time in milliseconds to wait for a single position fix (default: 10000) */
  timeout?: number;
  /** Maximum age in milliseconds of a cached position via geoLocationManager.getLastLocation() */
  maximumAge?: number;
  /** Minimum update interval in milliseconds for watchPosition (maps to ContinuousLocationRequest.interval) */
  minimumUpdateInterval?: number;
}

export interface Position {
  timestamp: number;
  coords: {
    latitude: number;
    longitude: number;
    accuracy: number;
    altitude: number | null;
    altitudeAccuracy?: number | null;
    speed: number | null;
    heading: number | null;
  };
}

export interface PermissionStatus {
  location: string;
  coarseLocation: string;
}

export type WatchPositionCallback = (position: Position | null, err?: unknown) => void;

export interface ClearWatchOptions {
  id: string;
}

export interface GeolocationPlugin {
  /** Get the current GPS location of the device. */
  getCurrentPosition(options?: PositionOptions): Promise<Position>;
  /** Set up a watch for location changes. */
  watchPosition(options: PositionOptions, callback: WatchPositionCallback): Promise<string>;
  /** Clear a given watch by ID. */
  clearWatch(options: ClearWatchOptions): Promise<void>;
  /** Check location permissions. */
  checkPermissions(): Promise<PermissionStatus>;
  /** Request location permissions. */
  requestPermissions(permissions?: { permissions: ("location" | "coarseLocation")[] }): Promise<PermissionStatus>;
}
