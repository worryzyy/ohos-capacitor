export type PermissionState = "prompt" | "prompt-with-rationale" | "granted" | "denied";
export type ScheduleEvery = "year" | "month" | "two-weeks" | "week" | "day" | "hour" | "minute" | "second";
export type InterruptionLevel = "active" | "critical" | "passive" | "timeSensitive";
export type NotificationState = "SCHEDULED" | "TRIGGERED";
export type Importance = 0 | 1 | 2 | 3 | 4 | 5;
export type Visibility = -1 | 0 | 1;

export enum Weekday {
  Sunday = 1,
  Monday = 2,
  Tuesday = 3,
  Wednesday = 4,
  Thursday = 5,
  Friday = 6,
  Saturday = 7,
}

export interface ScheduleOn {
  year?: number;
  month?: number;
  day?: number;
  weekday?: Weekday;
  hour?: number;
  minute?: number;
  second?: number;
}

export interface Schedule {
  at?: Date;
  repeats?: boolean;
  allowWhileIdle?: boolean;
  on?: ScheduleOn;
  every?: ScheduleEvery;
  count?: number;
}

export interface Attachment {
  id: string;
  url: string;
  options?: Record<string, string>;
}

export interface LocalNotificationSchema {
  title: string;
  body: string;
  largeBody?: string;
  summaryText?: string;
  id: number;
  schedule?: Schedule;
  sound?: string;
  smallIcon?: string;
  largeIcon?: string;
  iconColor?: string;
  attachments?: Attachment[];
  actionTypeId?: string;
  extra?: unknown;
  threadIdentifier?: string;
  summaryArgument?: string;
  relevanceScore?: number;
  interruptionLevel?: InterruptionLevel;
  group?: string;
  groupSummary?: boolean;
  channelId?: string;
  ongoing?: boolean;
  autoCancel?: boolean;
  inboxList?: string[];
  silent?: boolean;
  badge?: number;
  foreground?: boolean;
  isExactNotification?: boolean;
  isExactMandatory?: boolean;
}

export interface LocalNotificationDescriptor {
  id: number;
}

export interface ScheduleWarning {
  code: string;
  message: string;
}

export interface ScheduleOptions {
  notifications: LocalNotificationSchema[];
}

export interface ScheduleResult {
  notifications: LocalNotificationDescriptor[];
  warning?: ScheduleWarning;
}

export interface PendingLocalNotificationSchema {
  title?: string;
  body?: string;
  id: number;
  schedule?: Schedule;
  extra?: unknown;
}

export interface PendingResult {
  notifications: PendingLocalNotificationSchema[];
}

export interface Action {
  id: string;
  title: string;
  requiresAuthentication?: boolean;
  foreground?: boolean;
  destructive?: boolean;
  input?: boolean;
  inputButtonTitle?: string;
  inputPlaceholder?: string;
}

export interface ActionType {
  id: string;
  actions: Action[];
}

export interface RegisterActionTypesOptions {
  types: ActionType[];
}

export interface CancelOptions {
  notifications: LocalNotificationDescriptor[];
}

export interface EnabledResult {
  value: boolean;
}

export interface DeliveredNotificationSchema {
  id: number;
  tag?: string;
  title?: string;
  body?: string;
  group?: string;
  groupSummary?: boolean;
  data?: unknown;
  extra?: unknown;
}

export interface DeliveredNotifications {
  notifications: DeliveredNotificationSchema[];
}

export interface RemoveByIdsOptions {
  ids: number[];
}

export interface GetByIdsOptions {
  ids: number[];
}

export interface GetAllOptions {
  state?: NotificationState;
}

export interface GetNotificationsResult {
  notifications: LocalNotificationSchema[];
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
  display: PermissionState;
}

export interface SettingsPermissionStatus {
  exact_alarm: PermissionState;
}

export interface ActionPerformed {
  actionId: string;
  inputValue?: string;
  notification: LocalNotificationSchema;
}

export interface PluginListenerHandle {
  remove(): Promise<void>;
}

export interface LocalNotificationsPlugin {
  schedule(options: ScheduleOptions): Promise<ScheduleResult>;
  update(options: ScheduleOptions): Promise<ScheduleResult>;
  getPending(): Promise<PendingResult>;
  registerActionTypes(options: RegisterActionTypesOptions): Promise<void>;
  cancel(options: CancelOptions): Promise<void>;
  cancelAll(): Promise<void>;
  areEnabled(): Promise<EnabledResult>;
  getDeliveredNotifications(): Promise<DeliveredNotifications>;
  removeDeliveredNotifications(delivered: DeliveredNotifications): Promise<void>;
  removeDeliveredNotificationsById(options: RemoveByIdsOptions): Promise<void>;
  removeAllDeliveredNotifications(): Promise<void>;
  getByIds(options: GetByIdsOptions): Promise<GetNotificationsResult>;
  getAll(options?: GetAllOptions): Promise<GetNotificationsResult>;
  createChannel(channel: Channel): Promise<void>;
  deleteChannel(args: { id: string }): Promise<void>;
  listChannels(): Promise<ListChannelsResult>;
  checkPermissions(): Promise<PermissionStatus>;
  requestPermissions(): Promise<PermissionStatus>;
  changeExactNotificationSetting(): Promise<SettingsPermissionStatus>;
  checkExactNotificationSetting(): Promise<SettingsPermissionStatus>;
  addListener(eventName: "localNotificationReceived", listenerFunc: (notification: LocalNotificationSchema) => void): Promise<PluginListenerHandle>;
  addListener(eventName: "localNotificationActionPerformed", listenerFunc: (notificationAction: ActionPerformed) => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}

class LocalNotificationsWeb implements LocalNotificationsPlugin {
  async schedule(options: ScheduleOptions): Promise<ScheduleResult> {
    return { notifications: options.notifications.map((n) => ({ id: n.id })) };
  }
  async update(options: ScheduleOptions): Promise<ScheduleResult> {
    return { notifications: options.notifications.map((n) => ({ id: n.id })) };
  }
  async getPending(): Promise<PendingResult> { return { notifications: [] }; }
  async registerActionTypes(_options: RegisterActionTypesOptions): Promise<void> {}
  async cancel(_options: CancelOptions): Promise<void> {}
  async cancelAll(): Promise<void> {}
  async areEnabled(): Promise<EnabledResult> { return { value: true }; }
  async getDeliveredNotifications(): Promise<DeliveredNotifications> { return { notifications: [] }; }
  async removeDeliveredNotifications(_delivered: DeliveredNotifications): Promise<void> {}
  async removeDeliveredNotificationsById(_options: RemoveByIdsOptions): Promise<void> {}
  async removeAllDeliveredNotifications(): Promise<void> {}
  async getByIds(_options: GetByIdsOptions): Promise<GetNotificationsResult> { return { notifications: [] }; }
  async getAll(_options?: GetAllOptions): Promise<GetNotificationsResult> { return { notifications: [] }; }
  async createChannel(_channel: Channel): Promise<void> {}
  async deleteChannel(_args: { id: string }): Promise<void> {}
  async listChannels(): Promise<ListChannelsResult> { return { channels: [] }; }
  async checkPermissions(): Promise<PermissionStatus> { return { display: "granted" }; }
  async requestPermissions(): Promise<PermissionStatus> { return { display: "granted" }; }
  async changeExactNotificationSetting(): Promise<SettingsPermissionStatus> { return { exact_alarm: "granted" }; }
  async checkExactNotificationSetting(): Promise<SettingsPermissionStatus> { return { exact_alarm: "granted" }; }
  async addListener(_eventName: string, _listenerFunc: (e: never) => void): Promise<PluginListenerHandle> {
    return { remove: async () => {} };
  }
  async removeAllListeners(): Promise<void> {}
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
