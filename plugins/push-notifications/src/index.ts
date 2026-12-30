export type PermissionState = "prompt" | "prompt-with-rationale" | "granted" | "denied";

export interface Token {
  value: string;
}

export interface RegistrationError {
  error: string;
}

export interface DeliveredPushNotifications {
  notifications: Array<{ id: string; title?: string; body?: string }>;
}

export interface PermissionStatus {
  receive: PermissionState;
}

export interface PluginListenerHandle {
  remove(): Promise<void>;
}

export interface PushNotificationsPlugin {
  register(): Promise<void>;
  unregister(): Promise<void>;
  getDeliveredNotifications(): Promise<DeliveredPushNotifications>;
  removeAllDeliveredNotifications(): Promise<void>;
  checkPermissions(): Promise<PermissionStatus>;
  requestPermissions(): Promise<PermissionStatus>;
  addListener(eventName: "registration", listenerFunc: (token: Token) => void): Promise<PluginListenerHandle>;
  addListener(eventName: "registrationError", listenerFunc: (error: RegistrationError) => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}

class PushNotificationsWeb implements PushNotificationsPlugin {
  async register(): Promise<void> { throw new Error("PushNotifications.register is not available on web"); }
  async unregister(): Promise<void> {}
  async getDeliveredNotifications(): Promise<DeliveredPushNotifications> { return { notifications: [] }; }
  async removeAllDeliveredNotifications(): Promise<void> {}
  async checkPermissions(): Promise<PermissionStatus> { return { receive: "denied" }; }
  async requestPermissions(): Promise<PermissionStatus> { return { receive: "denied" }; }
  async addListener(_eventName: string, _listenerFunc: (e: never) => void): Promise<PluginListenerHandle> {
    return { remove: async () => {} };
  }
  async removeAllListeners(): Promise<void> {}
}

function createProxy(): PushNotificationsPlugin {
  const web = new PushNotificationsWeb();
  return new Proxy(web, {
    get(target, prop, receiver) {
      if (typeof prop === "string") {
        const cap = (globalThis as Record<string, unknown>)["Capacitor"] as { Plugins?: Record<string, Record<string, unknown>> } | undefined;
        const native = cap?.Plugins?.["PushNotifications"];
        if (native && typeof native === "object" && Object.prototype.hasOwnProperty.call(native, prop) && typeof native[prop] === "function") {
          return (...args: unknown[]) => Reflect.apply(native[prop] as (...a: unknown[]) => unknown, native, args);
        }
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === "function" ? val.bind(target) : val;
    },
  });
}

export const PushNotifications: PushNotificationsPlugin = createProxy();
