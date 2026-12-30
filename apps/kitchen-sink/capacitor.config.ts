import type { CapacitorOhosConfig } from "@ohos-capacitor/types";

const config: CapacitorOhosConfig = {
  appId: "com.ohoscapacitor.kitchensink",
  appName: "OHOS Capacitor Kitchen Sink",
  webDir: "dist",
  server: {
    hostname: "localhost",
    ohosScheme: "capacitor",
  },
  ohos: {
    path: "ohos",
    deviceTypes: ["phone", "tablet", "2in1"],
    targetSdkVersion: "6.0.0(20)",
    compatibleSdkVersion: "5.0.0(12)",
    scheme: "capacitor",
    webContentsDebuggingEnabled: true,
    keyboardAvoidMode: "resize",
  },
};

export default config;
