export interface DeviceId { identifier: string; }
export interface DeviceInfo {
  name?: string;
  model: string;
  platform: "ohos" | "ios" | "android" | "web";
  operatingSystem: string;
  osVersion: string;
  sdkApiVersion?: number;
  manufacturer: string;
  isVirtual: boolean;
  webViewVersion: string;
  deviceType?: string;
  is2in1?: boolean;
}
export interface BatteryInfo { batteryLevel?: number; isCharging?: boolean; }
export interface GetLanguageCodeResult { value: string; }
export interface LanguageTag { value: string; }

export interface DevicePlugin {
  getId(): Promise<DeviceId>;
  getInfo(): Promise<DeviceInfo>;
  getBatteryInfo(): Promise<BatteryInfo>;
  getLanguageCode(): Promise<GetLanguageCodeResult>;
  getLanguageTag(): Promise<LanguageTag>;
}
