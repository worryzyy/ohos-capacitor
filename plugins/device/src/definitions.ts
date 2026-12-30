export interface DeviceId {
  identifier: string;
}

export interface DeviceInfo {
  /** The name of the device (e.g. HUAWEI Mate 70 Pro) */
  name?: string;
  /** The device model identifier */
  model: string;
  /** The platform runtime ('ohos' | 'ios' | 'android' | 'web') */
  platform: "ohos" | "ios" | "android" | "web";
  /** The operating system name */
  operatingSystem: string;
  /** The OS version string */
  osVersion: string;
  /** OpenHarmony / HarmonyOS SDK API level */
  sdkApiVersion?: number;
  /** The manufacturer of the device */
  manufacturer: string;
  /** Whether the app is running in an emulator / virtual device */
  isVirtual: boolean;
  /** Approximate memory used by the app in bytes (via @kit.PerformanceAnalysisKit hidebug.getPss) */
  memUsed?: number;
  /** The web view / ArkWeb engine version */
  webViewVersion: string;
  /** HarmonyOS device type ('phone' | 'tablet' | '2in1') */
  deviceType?: string;
  /** Convenience flag for HarmonyOS 2in1 PC */
  is2in1?: boolean;
}

export interface BatteryInfo {
  /** Battery level between 0 and 1 */
  batteryLevel?: number;
  /** Whether the device is currently charging */
  isCharging?: boolean;
}

export interface GetLanguageCodeResult {
  value: string;
}

export interface LanguageTag {
  value: string;
}

export interface DevicePlugin {
  /** Return a unique identifier for the device. */
  getId(): Promise<DeviceId>;
  /** Return information about the underlying device/os/platform. */
  getInfo(): Promise<DeviceInfo>;
  /** Return information about the battery. */
  getBatteryInfo(): Promise<BatteryInfo>;
  /** Get the device's current language locale code (2-letter). */
  getLanguageCode(): Promise<GetLanguageCodeResult>;
  /** Get the device's current language locale tag (IETF BCP 47). */
  getLanguageTag(): Promise<LanguageTag>;
}
