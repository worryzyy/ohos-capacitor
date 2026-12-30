export type PermissionState = "prompt" | "prompt-with-rationale" | "granted" | "denied";

export interface LocalNotificationSchema {
  id: number;
  title: string;
  body: string;
  largeBody?: string;
  summaryText?: string;
}

export interface ScheduleOptions {
  notifications: LocalNotificationSchema[];
}

export interface ScheduleResult {
  notifications: Array<{ id: number }>;
}

export interface PendingResult {
  notifications: Array<{ id: number }>;
}

export interface CancelOptions {
  notifications: Array<{ id: number }>;
}

export interface DeliveredNotifications {
  notifications: Array<{ id: number; title?: string; body?: string }>;
}

export interface PermissionStatus {
  display: PermissionState;
}

export interface LocalNotificationsPlugin {
  schedule(options: ScheduleOptions): Promise<ScheduleResult>;
  getPending(): Promise<PendingResult>;
  cancel(options: CancelOptions): Promise<void>;
  getDeliveredNotifications(): Promise<DeliveredNotifications>;
  removeDeliveredNotifications(delivered: DeliveredNotifications): Promise<void>;
  removeAllDeliveredNotifications(): Promise<void>;
  checkPermissions(): Promise<PermissionStatus>;
  requestPermissions(): Promise<PermissionStatus>;
}

class LocalNotificationsWeb implements LocalNotificationsPlugin {
  async schedule(options: ScheduleOptions): Promise<ScheduleResult> {
    return { notifications: options.notifications.map((n) => ({ id: n.id })) };
  }
  async getPending(): Promise<PendingResult> { return { notifications: [] }; }
  async cancel(_options: CancelOptions): Promise<void> {}
  async getDeliveredNotifications(): Promise<DeliveredNotifications> { return { notifications: [] }; }
  async removeDeliveredNotifications(_delivered: DeliveredNotifications): Promise<void> {}
  async removeAllDeliveredNotifications(): Promise<void> {}
  async checkPermissions(): Promise<PermissionStatus> { return { display: "granted" }; }
  async requestPermissions(): Promise<PermissionStatus> { return { display: "granted" }; }
}

function createProxy(): LocalNotificationsPlugin {
  const web = new LocalNotificationsWeb();
  return new Proxy(web, {
    get(target, prop, receiver) {
      if (typeof prop === "string") {
        const cap = (globalThis as Record<string, unknown>)["Capacitor"] as { Plugins?: Record<string, Record<string, unknown>> } | undefined;
        const native = cap?.Plugins?.["LocalNotifications"];
        if (native && typeof native === "object" && Object.prototype.hasOwnProperty.call(native, prop) && typeof native[prop] === "function") {
          return (...args: unknown[]) => Reflect.apply(native[prop] as (...a: unknown[]) => unknown, native, args);
        }
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === "function" ? val.bind(target) : val;
    },
  });
}

export const LocalNotifications: LocalNotificationsPlugin = createProxy();
