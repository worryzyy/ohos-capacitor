import type { BatteryInfo, DeviceId, DeviceInfo, DevicePlugin, GetLanguageCodeResult, LanguageTag } from "./definitions.js";

export class DeviceWeb implements DevicePlugin {
  async getId(): Promise<DeviceId> {
    return { identifier: "web-device" };
  }
  async getInfo(): Promise<DeviceInfo> {
    return {
      model: "web",
      platform: "web",
      operatingSystem: "unknown",
      osVersion: "unknown",
      manufacturer: "unknown",
      isVirtual: false,
      webViewVersion: "unknown",
    };
  }
  async getBatteryInfo(): Promise<BatteryInfo> {
    return { batteryLevel: 1, isCharging: true };
  }
  async getLanguageCode(): Promise<GetLanguageCodeResult> {
    const lang = typeof navigator !== "undefined" ? navigator.language : "en-US";
    return { value: lang.split("-")[0] ?? "en" };
  }
  async getLanguageTag(): Promise<LanguageTag> {
    const lang = typeof navigator !== "undefined" ? navigator.language : "en-US";
    return { value: lang };
  }
}
