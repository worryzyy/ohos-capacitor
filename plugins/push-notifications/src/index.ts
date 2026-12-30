export type PermissionState = "prompt" | "prompt-with-rationale" | "granted" | "denied";
export type Importance = 0 | 1 | 2 | 3 | 4 | 5;
export type Visibility = -1 | 0 | 1;

export interface PushNotificationSchema {
  title?: string;
  subtitle?: string;
  body?: string;
  id: string;
  tag?: string;
  badge?: number;
  notification?: unknown;
  data: unknown;
  click_action?: string;
  link?: string;
  group?: string;
  groupSummary?: boolean;
}

export interface ActionPerformed {
  actionId: string;
  inputValue?: string;
  notification: PushNotificationSchema;
}

export interface Token {
  value: string;
}

export interface RegistrationError {
  error: string;
}

export interface DeliveredNotifications {
  notifications: PushNotificationSchema[];
}

export interface Channel {
  id: string;
  name: string;
  description?: string;
  sound?: string;
  importance?: Importance;
  visibility?: Visibility;
  lights?: boolean;
  lightColor?: string;
  vibration?: boolean;
}

export interface ListChannelsResult {
  channels: Channel[];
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
  getDeliveredNotifications(): Promise<DeliveredNotifications>;
  removeDeliveredNotifications(delivered: DeliveredNotifications): Promise<void>;
  removeAllDeliveredNotifications(): Promise<void>;
  createChannel(channel: Channel): Promise<void>;
  deleteChannel(args: { id: string }): Promise<void>;
  listChannels(): Promise<ListChannelsResult>;
  checkPermissions(): Promise<PermissionStatus>;
  requestPermissions(): Promise<PermissionStatus>;
  addListener(eventName: "registration", listenerFunc: (token: Token) => void): Promise<PluginListenerHandle>;
  addListener(eventName: "registrationError", listenerFunc: (error: RegistrationError) => void): Promise<PluginListenerHandle>;
  addListener(eventName: "pushNotificationReceived", listenerFunc: (notification: PushNotificationSchema) => void): Promise<PluginListenerHandle>;
  addListener(eventName: "pushNotificationActionPerformed", listenerFunc: (notification: ActionPerformed) => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}

class PushNotificationsWeb implements PushNotificationsPlugin {
  async register(): Promise<void> { throw new Error("PushNotifications.register is not available on web"); }
  async unregister(): Promise<void> {}
  async getDeliveredNotifications(): Promise<DeliveredNotifications> { return { notifications: [] }; }
  async removeDeliveredNotifications(_delivered: DeliveredNotifications): Promise<void> {}
  async removeAllDeliveredNotifications(): Promise<void> {}
  async createChannel(_channel: Channel): Promise<void> {}
  async deleteChannel(_args: { id: string }): Promise<void> {}
  async listChannels(): Promise<ListChannelsResult> { return { channels: [] }; }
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
