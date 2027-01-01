import { common, Want, wantAgent, WantAgent } from '@kit.AbilityKit';
import { preferences } from '@kit.ArkData';
import { reminderAgentManager } from '@kit.BackgroundTasksKit';
import { deviceInfo } from '@kit.BasicServicesKit';
import { notificationManager } from '@kit.NotificationKit';
import { ErrorUtils, CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

interface LocalScheduleOnInput {
  year?: number;
  month?: number;
  day?: number;
  weekday?: number;
  hour?: number;
  minute?: number;
  second?: number;
}

interface LocalScheduleInput {
  at?: string | number;
  repeats?: boolean;
  every?: string;
  count?: number;
  on?: LocalScheduleOnInput;
}

interface LocalActionItem {
  id?: string;
  title?: string;
}

interface LocalActionTypeGroup {
  id?: string;
  actions?: Array<LocalActionItem>;
}

interface LocalNotificationInput {
  id?: number;
  title?: string;
  body?: string;
  largeBody?: string;
  summaryText?: string;
  ongoing?: boolean;
  autoCancel?: boolean;
  badgeNumber?: number;
  schedule?: LocalScheduleInput;
  extra?: Record<string, Object>;
  actionTypeId?: string;
}

interface StoredPendingEntry {
  id: number;
  title: string;
  body: string;
  reminderId: number;
  triggerAtMs?: number;
  repeats?: boolean;
  extra?: Record<string, Object>;
}

const PREF_STORE_NAME: string = 'ohos_cap_local_notifications';
const KEY_PENDING_ENTRIES: string = 'pending_entries';

/**
 * 1:1 Pure ArkTS `@ohos-capacitor/local-notifications` plugin (official `@capacitor/local-notifications` v8.3 parity).
 * - Full v8.3 method surface (`schedule`, `update`, `getPending`, `registerActionTypes`, `cancel`, `cancelAll`,
 *   `areEnabled`, `getDeliveredNotifications`, `removeDeliveredNotifications`, `removeDeliveredNotificationsById`,
 *   `removeAllDeliveredNotifications`, `getByIds`, `getAll`, `createChannel`, `deleteChannel`, `listChannels`,
 *   `checkPermissions`, `requestPermissions`, `checkExactNotificationSetting`, `changeExactNotificationSetting`)
 * - OS-backed scheduled & repeating reminders via `@kit.BackgroundTasksKit` `reminderAgentManager`
 *   (requires `ohos.permission.PUBLISH_AGENT_REMINDER`; fails explicitly rather than silently dropping to in-process timers)
 * - Persistent pending-reminder registry across app restarts (`@kit.ArkData` `preferences`)
 * - Full `WantAgent` click forwarding for both immediate notifications and scheduled reminders, including cold start
 */
export class LocalNotificationsPlugin extends CapacitorPlugin {
  private readonly pendingMap: Map<number, StoredPendingEntry> = new Map<number, StoredPendingEntry>();
  private readonly channelsMap: Map<string, Record<string, Object>> = new Map<string, Record<string, Object>>();
  private readonly actionTypesMap: Map<string, Array<LocalActionItem>> = new Map<string, Array<LocalActionItem>>();
  private store: preferences.Preferences | null = null;

  getPluginHeader(): PluginHeader {
    return {
      name: 'LocalNotifications',
      methods: [
        { name: 'schedule', rtype: 'promise' },
        { name: 'update', rtype: 'promise' },
        { name: 'getPending', rtype: 'promise' },
        { name: 'registerActionTypes', rtype: 'promise' },
        { name: 'cancel', rtype: 'promise' },
        { name: 'cancelAll', rtype: 'promise' },
        { name: 'areEnabled', rtype: 'promise' },
        { name: 'getDeliveredNotifications', rtype: 'promise' },
        { name: 'removeDeliveredNotifications', rtype: 'promise' },
        { name: 'removeDeliveredNotificationsById', rtype: 'promise' },
        { name: 'removeAllDeliveredNotifications', rtype: 'promise' },
        { name: 'getByIds', rtype: 'promise' },
        { name: 'getAll', rtype: 'promise' },
        { name: 'createChannel', rtype: 'promise' },
        { name: 'deleteChannel', rtype: 'promise' },
        { name: 'listChannels', rtype: 'promise' },
        { name: 'checkPermissions', rtype: 'promise' },
        { name: 'requestPermissions', rtype: 'promise' },
        { name: 'checkExactNotificationSetting', rtype: 'promise' },
        { name: 'changeExactNotificationSetting', rtype: 'promise' }
      ]
    };
  }

  protected load(): void {
    const ctx = this.getContext();
    if (ctx !== null) {
      try {
        this.store = preferences.getPreferencesSync(ctx, { name: PREF_STORE_NAME });
        this.restorePendingFromStore();
      } catch (err) {
        Logger.warn('LocalNotificationsPlugin', `Failed to init preferences store: ${String(err)}`);
      }
    }
    const launchWant: Want | null = this.bridge !== null ? this.bridge.getLaunchWant() : null;
    if (launchWant !== null) {
      this.handleOnNewWant(launchWant);
    }
  }

  private restorePendingFromStore(): void {
    if (this.store === null) {
      return;
    }
    try {
      const raw: string = String(this.store.getSync(KEY_PENDING_ENTRIES, '[]'));
      const parsed: Array<StoredPendingEntry> = JSON.parse(raw) as Array<StoredPendingEntry>;
      if (Array.isArray(parsed)) {
        for (let i = 0; i < parsed.length; i++) {
          const entry: StoredPendingEntry = parsed[i];
          if (entry && typeof entry.id === 'number') {
            this.pendingMap.set(entry.id, entry);
          }
        }
      }
    } catch (err) {
      Logger.warn('LocalNotificationsPlugin', `Failed to parse persisted pending notifications: ${String(err)}`);
    }
    // Reconcile against OS valid reminders by exact reminderId so fired one-shot reminders never linger
    if (this.pendingMap.size > 0) {
      this.reconcilePendingWithSystem().catch(() => {
        // Keep persisted entries if system query is unavailable
      });
    }
  }

  static formatError(err: Object): string {
    if (typeof err === 'object' && err !== null) {
      const rec: Record<string, Object> = err as Record<string, Object>;
      const code: Object | undefined = rec['code'];
      const msg: Object | undefined = rec['message'];
      if (code !== undefined && msg !== undefined) {
        return `code=${String(code)}: ${String(msg)}`;
      }
      if (code !== undefined) {
        return `code=${String(code)}`;
      }
      if (err instanceof Error) {
        return err.message;
      }
      if (msg !== undefined) {
        return String(msg);
      }
      try {
        return JSON.stringify(err);
      } catch {
        return String(err);
      }
    }
    return String(err);
  }

  private async reconcilePendingWithSystem(): Promise<void> {
    if (this.pendingMap.size === 0) {
      return;
    }
    // Snapshot entries BEFORE awaiting OS queries so reminders scheduled mid-await are never clobbered
    const snapshot: Array<StoredPendingEntry> = [];
    this.pendingMap.forEach((entry: StoredPendingEntry) => {
      snapshot.push(entry);
    });
    let changed: boolean = false;
    try {
      const allValid: Array<reminderAgentManager.ReminderInfo> = await reminderAgentManager.getAllValidReminders();
      const validIds: Set<number> = new Set<number>();
      for (let i = 0; i < allValid.length; i++) {
        validIds.add(allValid[i].reminderId);
      }
      for (let i = 0; i < snapshot.length; i++) {
        const snap: StoredPendingEntry = snapshot[i];
        const current: StoredPendingEntry | undefined = this.pendingMap.get(snap.id);
        if (current !== undefined && current.reminderId === snap.reminderId && snap.reminderId >= 0 && !validIds.has(snap.reminderId)) {
          this.pendingMap.delete(snap.id);
          changed = true;
        }
      }
    } catch {
      try {
        const valid: Array<reminderAgentManager.ReminderRequest> = await reminderAgentManager.getValidReminders();
        const nowMs: number = Date.now();
        for (let i = 0; i < snapshot.length; i++) {
          const snap: StoredPendingEntry = snapshot[i];
          const current: StoredPendingEntry | undefined = this.pendingMap.get(snap.id);
          if (current === undefined || current.reminderId !== snap.reminderId) {
            continue;
          }
          if (valid.length === 0 || (snap.repeats !== true && snap.triggerAtMs !== undefined && snap.triggerAtMs <= nowMs)) {
            this.pendingMap.delete(snap.id);
            changed = true;
          }
        }
      } catch {
        // Ignore if reminder agent query is unavailable
      }
    }
    if (changed) {
      this.persistPendingToStore();
    }
  }

  private persistPendingToStore(): void {
    if (this.store === null) {
      return;
    }
    try {
      const list: Array<StoredPendingEntry> = [];
      this.pendingMap.forEach((entry: StoredPendingEntry) => {
        list.push(entry);
      });
      this.store.putSync(KEY_PENDING_ENTRIES, JSON.stringify(list));
      this.store.flushSync();
    } catch (err) {
      Logger.warn('LocalNotificationsPlugin', `Failed to persist pending notifications: ${String(err)}`);
    }
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'schedule' || methodName === 'update') {
      return this.handleSchedule(call, methodName === 'update');
    }
    if (methodName === 'getPending') {
      return this.handleGetPending(call);
    }
    if (methodName === 'registerActionTypes') {
      const types: Array<LocalActionTypeGroup> | undefined = call.getArray<LocalActionTypeGroup>('types');
      if (types !== undefined) {
        for (let i = 0; i < types.length; i++) {
          const g: LocalActionTypeGroup = types[i];
          if (typeof g?.id === 'string' && g.id.length > 0 && Array.isArray(g.actions)) {
            this.actionTypesMap.set(g.id, g.actions);
          }
        }
      }
      call.resolve();
      return;
    }
    if (methodName === 'cancel') {
      return this.handleCancelPending(call);
    }
    if (methodName === 'removeDeliveredNotifications') {
      return this.handleRemoveDelivered(call);
    }
    if (methodName === 'removeDeliveredNotificationsById') {
      return this.handleRemoveByIds(call);
    }
    if (methodName === 'cancelAll') {
      return this.handleCancelAllPending(call);
    }
    if (methodName === 'removeAllDeliveredNotifications') {
      return this.handleRemoveAllDelivered(call);
    }
    if (methodName === 'areEnabled') {
      return this.handleAreEnabled(call);
    }
    if (methodName === 'getDeliveredNotifications') {
      return this.handleGetDelivered(call);
    }
    if (methodName === 'getByIds') {
      return this.handleGetByIds(call);
    }
    if (methodName === 'getAll') {
      return this.handleGetAll(call);
    }
    if (methodName === 'createChannel') {
      return this.handleCreateChannel(call);
    }
    if (methodName === 'deleteChannel') {
      return this.handleDeleteChannel(call);
    }
    if (methodName === 'listChannels') {
      const list: Array<Record<string, Object>> = [];
      this.channelsMap.forEach((ch: Record<string, Object>) => {
        list.push(ch);
      });
      const res: Record<string, Object> = {};
      res['channels'] = list;
      call.resolve(res);
      return;
    }
    if (methodName === 'checkExactNotificationSetting' || methodName === 'changeExactNotificationSetting') {
      const res: Record<string, Object> = {};
      res['exact_alarm'] = 'granted';
      call.resolve(res);
      return;
    }
    call.unimplemented(`LocalNotifications.${methodName} is not implemented on OpenHarmony`);
  }

  handleOnNewWant(want: Want): void {
    const params: Record<string, Object> | undefined = want.parameters as Record<string, Object> | undefined;
    if (params === undefined) {
      return;
    }
    const notifId: Object | undefined = params['__ohos_cap_local_notif_id'];
    if (typeof notifId !== 'number') {
      return;
    }
    const notifPayload: Record<string, Object> = {};
    notifPayload['id'] = notifId;
    notifPayload['title'] = typeof params['__ohos_cap_local_notif_title'] === 'string'
      ? params['__ohos_cap_local_notif_title'] as string
      : '';
    notifPayload['body'] = typeof params['__ohos_cap_local_notif_body'] === 'string'
      ? params['__ohos_cap_local_notif_body'] as string
      : '';
    const actionId: string = typeof params['__ohos_cap_local_notif_action'] === 'string'
      ? params['__ohos_cap_local_notif_action'] as string
      : 'tap';
    const ev: Record<string, Object> = {};
    ev['actionId'] = actionId;
    ev['notification'] = notifPayload;
    this.notifyListeners('localNotificationActionPerformed', ev, true);
  }

  private buildReminderWantAgent(id: number, title: string, body: string): reminderAgentManager.WantAgent | undefined {
    const uiCtx: common.UIAbilityContext | null = this.getUIAbilityContext();
    if (uiCtx === null) {
      return undefined;
    }
    const params: Record<string, Object> = {};
    params['__ohos_cap_local_notif_id'] = id;
    params['__ohos_cap_local_notif_title'] = title;
    params['__ohos_cap_local_notif_body'] = body;
    params['__ohos_cap_local_notif_action'] = 'tap';
    return {
      pkgName: uiCtx.abilityInfo.bundleName,
      abilityName: uiCtx.abilityInfo.name,
      parameters: params
    };
  }

  private async buildTapWantAgent(
    id: number,
    title: string,
    body: string,
    actionId: string = 'tap',
    requestCodeOffset: number = 0
  ): Promise<WantAgent | undefined> {
    const uiCtx: common.UIAbilityContext | null = this.getUIAbilityContext();
    if (uiCtx === null) {
      return undefined;
    }
    try {
      const params: Record<string, Object> = {};
      params['__ohos_cap_local_notif_id'] = id;
      params['__ohos_cap_local_notif_title'] = title;
      params['__ohos_cap_local_notif_body'] = body;
      params['__ohos_cap_local_notif_action'] = actionId;
      const info: wantAgent.WantAgentInfo = {
        wants: [
          {
            bundleName: uiCtx.abilityInfo.bundleName,
            abilityName: uiCtx.abilityInfo.name,
            parameters: params
          }
        ],
        actionType: wantAgent.OperationType.START_ABILITY,
        requestCode: (id + requestCodeOffset) & 0x7fffffff
      };
      return await wantAgent.getWantAgent(info);
    } catch {
      return undefined;
    }
  }

  private async publishImmediate(item: LocalNotificationInput, id: number): Promise<void> {
    const title: string = typeof item.title === 'string' ? item.title : '';
    const body: string = typeof item.body === 'string' ? item.body : '';
    const largeBody: string = typeof item.largeBody === 'string' ? item.largeBody : '';
    const summaryText: string = typeof item.summaryText === 'string' ? item.summaryText : '';
    const agent: WantAgent | undefined = await this.buildTapWantAgent(id, title, body, 'tap', 0);

    const actionButtons: Array<notificationManager.NotificationActionButton> = [];
    if (typeof item.actionTypeId === 'string' && item.actionTypeId.length > 0) {
      const actions: Array<LocalActionItem> | undefined = this.actionTypesMap.get(item.actionTypeId);
      if (actions !== undefined) {
        const maxButtons: number = Math.min(actions.length, 3);
        for (let i = 0; i < maxButtons; i++) {
          const act: LocalActionItem = actions[i];
          const actTitle: string = typeof act?.title === 'string' && act.title.length > 0 ? act.title : (act?.id ?? 'Action');
          const actId: string = typeof act?.id === 'string' && act.id.length > 0 ? act.id : `action_${i}`;
          const btnAgent: WantAgent | undefined = await this.buildTapWantAgent(id, title, body, actId, (i + 1) * 10007);
          if (btnAgent !== undefined) {
            actionButtons.push({ title: actTitle, wantAgent: btnAgent });
          }
        }
      }
    }

    const req: notificationManager.NotificationRequest = {
      id,
      isOngoing: item.ongoing === true,
      tapDismissed: item.autoCancel !== false,
      content: largeBody.length > 0
        ? {
            notificationContentType: notificationManager.ContentType.NOTIFICATION_CONTENT_LONG_TEXT,
            longText: {
              title,
              text: body,
              additionalText: summaryText,
              longText: largeBody,
              briefText: summaryText.length > 0 ? summaryText : body,
              expandedTitle: title
            }
          }
        : {
            notificationContentType: notificationManager.ContentType.NOTIFICATION_CONTENT_BASIC_TEXT,
            normal: {
              title,
              text: body,
              additionalText: summaryText
            }
          }
    };
    if (agent !== undefined) {
      req.wantAgent = agent;
    }
    if (typeof item.badgeNumber === 'number') {
      req.badgeNumber = item.badgeNumber;
    }
    if (actionButtons.length > 0) {
      req.actionButtons = actionButtons;
    }
    await notificationManager.publish(req);
    const ev: Record<string, Object> = {};
    ev['id'] = id;
    ev['title'] = title;
    ev['body'] = body;
    this.notifyListeners('localNotificationReceived', ev);
  }

  /**
   * Converts Capacitor weekday (1 = Sunday, 2 = Monday, ..., 7 = Saturday)
   * to HarmonyOS ReminderRequestCalendar `daysOfWeek` (1 = Monday, ..., 7 = Sunday).
   */
  static capacitorWeekdayToOhos(capWeekday: number): number {
    const normalized: number = Math.trunc(capWeekday);
    if (normalized === 1) {
      return 7; // Sunday
    }
    if (normalized >= 2 && normalized <= 7) {
      return normalized - 1; // Monday(2)->1 .. Saturday(7)->6
    }
    return 1;
  }

  /**
   * Converts JS Date.getDay() (0 = Sunday .. 6 = Saturday) to HarmonyOS daysOfWeek (1 = Monday .. 7 = Sunday).
   */
  static jsDayToOhos(jsDay: number): number {
    return jsDay === 0 ? 7 : jsDay;
  }

  private computeEveryIntervalMs(every: string | undefined): number {
    if (every === undefined) {
      return 0;
    }
    const e: string = every.toLowerCase();
    if (e === 'second') return 1000;
    if (e === 'minute') return 60 * 1000;
    if (e === 'hour') return 3600 * 1000;
    if (e === 'day') return 24 * 3600 * 1000;
    if (e === 'week') return 7 * 24 * 3600 * 1000;
    if (e === 'two-weeks') return 14 * 24 * 3600 * 1000;
    if (e === 'month') return 30 * 24 * 3600 * 1000;
    if (e === 'year') return 365 * 24 * 3600 * 1000;
    return 0;
  }

  private computeNextOnDate(on: LocalScheduleOnInput): Date {
    const now: Date = new Date();
    const target: Date = new Date(
      on.year ?? now.getFullYear(),
      on.month !== undefined ? on.month - 1 : now.getMonth(),
      on.day ?? now.getDate(),
      on.hour ?? now.getHours(),
      on.minute ?? now.getMinutes(),
      on.second ?? 0,
      0
    );

    if (on.weekday !== undefined && on.weekday >= 1 && on.weekday <= 7) {
      const wantedJsDay: number = Math.trunc(on.weekday) - 1; // Capacitor 1=Sun -> JS 0=Sun
      for (let step = 0; step < 8; step++) {
        if (target.getDay() === wantedJsDay && target.getTime() > now.getTime()) {
          break;
        }
        target.setDate(target.getDate() + 1);
      }
      return target;
    }

    if (target.getTime() <= now.getTime()) {
      if (on.month !== undefined) {
        target.setFullYear(target.getFullYear() + 1);
      } else if (on.day !== undefined) {
        target.setMonth(target.getMonth() + 1);
      } else {
        target.setDate(target.getDate() + 1);
      }
    }
    return target;
  }

  private resolveTargetDate(schedule: LocalScheduleInput): Date {
    const nowMs: number = Date.now();
    if (schedule.at !== undefined) {
      const atMs: number = typeof schedule.at === 'number'
        ? schedule.at
        : Date.parse(String(schedule.at));
      if (!isNaN(atMs)) {
        return new Date(Math.max(nowMs + 1000, atMs));
      }
    }
    if (schedule.on !== undefined) {
      return this.computeNextOnDate(schedule.on);
    }
    const everyMs: number = this.computeEveryIntervalMs(schedule.every);
    return new Date(nowMs + Math.max(1000, everyMs));
  }

  private buildScheduledReminder(
    schedule: LocalScheduleInput,
    id: number,
    title: string,
    body: string
  ): reminderAgentManager.ReminderRequest {
    const wantInfo: reminderAgentManager.WantAgent | undefined = this.buildReminderWantAgent(id, title, body);
    const every: string = (schedule.every ?? '').toLowerCase();

    if (schedule.on !== undefined) {
      const target: Date = this.computeNextOnDate(schedule.on);
      const calReminder: reminderAgentManager.ReminderRequestCalendar = {
        reminderType: reminderAgentManager.ReminderType.REMINDER_TYPE_CALENDAR,
        dateTime: {
          year: target.getFullYear(),
          month: target.getMonth() + 1,
          day: target.getDate(),
          hour: target.getHours(),
          minute: target.getMinutes(),
          second: target.getSeconds()
        },
        title,
        content: body,
        wantAgent: wantInfo
      };
      if (schedule.on.weekday !== undefined) {
        calReminder.daysOfWeek = [LocalNotificationsPlugin.capacitorWeekdayToOhos(schedule.on.weekday)];
      } else if (schedule.on.month !== undefined && schedule.on.day !== undefined) {
        calReminder.repeatMonths = [schedule.on.month];
        calReminder.repeatDays = [schedule.on.day];
      } else if (schedule.on.day !== undefined) {
        calReminder.repeatMonths = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
        calReminder.repeatDays = [schedule.on.day];
      } else if (schedule.repeats === true) {
        calReminder.daysOfWeek = [1, 2, 3, 4, 5, 6, 7];
      }
      return calReminder;
    }

    if (every === 'day' || every === 'week' || every === 'month' || every === 'year') {
      const target: Date = this.resolveTargetDate(schedule);
      const calReminder: reminderAgentManager.ReminderRequestCalendar = {
        reminderType: reminderAgentManager.ReminderType.REMINDER_TYPE_CALENDAR,
        dateTime: {
          year: target.getFullYear(),
          month: target.getMonth() + 1,
          day: target.getDate(),
          hour: target.getHours(),
          minute: target.getMinutes(),
          second: target.getSeconds()
        },
        title,
        content: body,
        wantAgent: wantInfo
      };
      if (every === 'day') {
        calReminder.daysOfWeek = [1, 2, 3, 4, 5, 6, 7];
      } else if (every === 'week') {
        calReminder.daysOfWeek = [LocalNotificationsPlugin.jsDayToOhos(target.getDay())];
      } else if (every === 'month') {
        calReminder.repeatMonths = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
        calReminder.repeatDays = [target.getDate()];
      } else if (every === 'year') {
        calReminder.repeatMonths = [target.getMonth() + 1];
        calReminder.repeatDays = [target.getDate()];
      }
      return calReminder;
    }

    if (every === 'second' || every === 'minute' || every === 'hour') {
      throw new Error(
        `UNSUPPORTED_REPEAT: HarmonyOS reminderAgentManager does not support OS-level repeating for every="${every}". Supported repeating intervals are "day", "week", "month", "year" (and "two-weeks" on API 26+).`
      );
    }

    if (every === 'two-weeks') {
      if (deviceInfo.sdkApiVersion < 26) {
        throw new Error(
          `UNSUPPORTED_REPEAT: every="two-weeks" repeating requires HarmonyOS API 26+ (current API ${deviceInfo.sdkApiVersion}).`
        );
      }
      const twoWeeksSec: number = 14 * 24 * 3600;
      const target: Date = this.resolveTargetDate(schedule);
      const delaySec: number = Math.max(1, Math.round((target.getTime() - Date.now()) / 1000));
      const repeatingTimer: reminderAgentManager.ReminderRequestTimer = {
        reminderType: reminderAgentManager.ReminderType.REMINDER_TYPE_TIMER,
        triggerTimeInSeconds: delaySec,
        repeatInterval: twoWeeksSec,
        repeatCount: typeof schedule.count === 'number' && schedule.count > 0 ? Math.trunc(schedule.count) : 0,
        title,
        content: body,
        wantAgent: wantInfo
      };
      return repeatingTimer;
    }

    const target: Date = this.resolveTargetDate(schedule);
    const delaySec: number = Math.max(1, Math.round((target.getTime() - Date.now()) / 1000));
    const timerReminder: reminderAgentManager.ReminderRequestTimer = {
      reminderType: reminderAgentManager.ReminderType.REMINDER_TYPE_TIMER,
      triggerTimeInSeconds: delaySec,
      title,
      content: body,
      wantAgent: wantInfo
    };
    return timerReminder;
  }

  private cancelPendingEntry(id: number): void {
    const existing: StoredPendingEntry | undefined = this.pendingMap.get(id);
    if (existing === undefined) {
      return;
    }
    this.pendingMap.delete(id);
    if (existing.reminderId >= 0) {
      reminderAgentManager.cancelReminder(existing.reminderId).catch(() => {});
    }
  }

  private shouldUseReminderSchedule(schedule: LocalScheduleInput | undefined): boolean {
    if (schedule === undefined) {
      return false;
    }
    if (schedule.on !== undefined) {
      return true;
    }
    if (typeof schedule.every === 'string' && this.computeEveryIntervalMs(schedule.every) > 0) {
      return true;
    }
    if (schedule.at !== undefined) {
      const targetMs: number = typeof schedule.at === 'number'
        ? schedule.at
        : Date.parse(String(schedule.at));
      return !isNaN(targetMs) && targetMs > Date.now();
    }
    return false;
  }

  private async handleSchedule(call: PluginCall, updateOnly: boolean): Promise<void> {
    const rawList: Array<LocalNotificationInput> | undefined = call.getArray<LocalNotificationInput>('notifications');
    if (rawList === undefined || rawList.length === 0) {
      call.reject('Must provide notifications array', 'OS-PLUG-LNOT-0001');
      return;
    }
    const published: Array<Record<string, Object>> = [];
    for (let i = 0; i < rawList.length; i++) {
      const item: LocalNotificationInput = rawList[i];
      const id: number = typeof item?.id === 'number' ? Math.trunc(item.id) : (Date.now() % 1000000) + i;
      if (updateOnly && !this.pendingMap.has(id)) {
        continue;
      }
      const previousEntry: StoredPendingEntry | undefined = this.pendingMap.get(id);
      const title: string = typeof item?.title === 'string' ? item.title : '';
      const body: string = typeof item?.body === 'string' ? item.body : '';
      const sched: LocalScheduleInput | undefined = item?.schedule;

      if (sched !== undefined && this.shouldUseReminderSchedule(sched)) {
        try {
          // Validate, build, and publish the new reminder BEFORE cancelling any previous one
          // so failed updates/unsupported intervals never destroy existing valid reminders.
          const reminderReq: reminderAgentManager.ReminderRequest = this.buildScheduledReminder(sched, id, title, body);
          const reminderId: number = await reminderAgentManager.publishReminder(reminderReq);
          if (previousEntry !== undefined && previousEntry.reminderId >= 0 && previousEntry.reminderId !== reminderId) {
            reminderAgentManager.cancelReminder(previousEntry.reminderId).catch(() => {});
          }
          const targetDate: Date = this.resolveTargetDate(sched);
          const isRepeating: boolean = sched.repeats === true ||
            (typeof sched.every === 'string' && sched.every.length > 0) ||
            (sched.on !== undefined && (sched.on.weekday !== undefined || sched.on.day !== undefined));
          this.pendingMap.set(id, {
            id,
            title,
            body,
            reminderId,
            triggerAtMs: targetDate.getTime(),
            repeats: isRepeating,
            extra: item?.extra
          });
          this.persistPendingToStore();
        } catch (remErr) {
          const formattedErr: string = LocalNotificationsPlugin.formatError(remErr as Object);
          Logger.warn('LocalNotificationsPlugin', `publishReminder(${id}) failed: ${formattedErr}`);
          if (formattedErr.startsWith('UNSUPPORTED_REPEAT:')) {
            call.reject(formattedErr.substring('UNSUPPORTED_REPEAT:'.length).trim(), 'OS-PLUG-LNOT-0007');
          } else {
            call.reject(
              `Failed to schedule agent reminder (ensure ohos.permission.PUBLISH_AGENT_REMINDER is declared/approved in Huawei AGC and notifications are enabled): ${formattedErr}`,
              'OS-PLUG-LNOT-0006'
            );
          }
          return;
        }
      } else {
        try {
          await this.publishImmediate(item, id);
          if (previousEntry !== undefined) {
            this.cancelPendingEntry(id);
            this.persistPendingToStore();
          }
        } catch (err) {
          const formattedErr: string = LocalNotificationsPlugin.formatError(err as Object);
          Logger.warn('LocalNotificationsPlugin', `publish(${id}) failed: ${formattedErr}`);
          call.reject(formattedErr, 'OS-PLUG-LNOT-0005');
          return;
        }
      }
      const entry: Record<string, Object> = {};
      entry['id'] = id;
      published.push(entry);
    }
    const res: Record<string, Object> = {};
    res['notifications'] = published;
    call.resolve(res);
  }

  private async handleGetPending(call: PluginCall): Promise<void> {
    await this.reconcilePendingWithSystem();
    this.resolvePendingList(call);
  }

  private resolvePendingList(call: PluginCall): void {
    const list: Array<Record<string, Object>> = [];
    this.pendingMap.forEach((entry: StoredPendingEntry) => {
      const item: Record<string, Object> = {};
      item['id'] = entry.id;
      item['title'] = entry.title;
      item['body'] = entry.body;
      if (entry.extra !== undefined) {
        item['extra'] = entry.extra;
      }
      list.push(item);
    });
    const res: Record<string, Object> = {};
    res['notifications'] = list;
    call.resolve(res);
  }

  /**
   * Cancels pending (scheduled) notifications without disturbing unrelated delivered notifications.
   */
  private async handleCancelPending(call: PluginCall): Promise<void> {
    const rawList: Array<LocalNotificationInput> | undefined = call.getArray<LocalNotificationInput>('notifications');
    if (rawList !== undefined) {
      for (let i = 0; i < rawList.length; i++) {
        const item: LocalNotificationInput = rawList[i];
        if (typeof item?.id === 'number') {
          this.cancelPendingEntry(Math.trunc(item.id));
        }
      }
      this.persistPendingToStore();
    }
    call.resolve();
  }

  /**
   * Removes already-delivered notifications from the notification tray WITHOUT cancelling pending scheduled reminders.
   */
  private async handleRemoveDelivered(call: PluginCall): Promise<void> {
    const rawList: Array<LocalNotificationInput> | undefined = call.getArray<LocalNotificationInput>('notifications');
    if (rawList !== undefined) {
      for (let i = 0; i < rawList.length; i++) {
        const item: LocalNotificationInput = rawList[i];
        if (typeof item?.id === 'number') {
          try {
            await notificationManager.cancel(Math.trunc(item.id));
          } catch {
            // Ignore if already dismissed
          }
        }
      }
    }
    call.resolve();
  }

  private async handleRemoveByIds(call: PluginCall): Promise<void> {
    const ids: Array<number> | undefined = call.getArray<number>('ids');
    if (ids !== undefined) {
      for (let i = 0; i < ids.length; i++) {
        const id: number = Math.trunc(ids[i]);
        try {
          await notificationManager.cancel(id);
        } catch {
          // Ignore
        }
      }
    }
    call.resolve();
  }

  private async handleCancelAllPending(call: PluginCall): Promise<void> {
    const ids: Array<number> = [];
    this.pendingMap.forEach((_v: StoredPendingEntry, k: number) => ids.push(k));
    for (let i = 0; i < ids.length; i++) {
      this.cancelPendingEntry(ids[i]);
    }
    this.persistPendingToStore();
    try {
      await reminderAgentManager.cancelAllReminders();
    } catch {
      // Ignore if no reminders were active
    }
    call.resolve();
  }

  private async handleRemoveAllDelivered(call: PluginCall): Promise<void> {
    try {
      await notificationManager.cancelAll();
      call.resolve();
    } catch (err) {
      call.reject(ErrorUtils.formatError(err as Object), 'CANCEL_ALL_FAILED');
    }
  }

  private async handleAreEnabled(call: PluginCall): Promise<void> {
    try {
      const enabled: boolean = await notificationManager.isNotificationEnabled();
      const res: Record<string, Object> = {};
      res['value'] = enabled;
      call.resolve(res);
    } catch {
      const res: Record<string, Object> = {};
      res['value'] = false;
      call.resolve(res);
    }
  }

  private async handleGetDelivered(call: PluginCall): Promise<void> {
    try {
      const active: Array<notificationManager.NotificationRequest> = await notificationManager.getActiveNotifications();
      const list: Array<Record<string, Object>> = [];
      for (let i = 0; i < active.length; i++) {
        const req: notificationManager.NotificationRequest = active[i];
        const entry: Record<string, Object> = {};
        entry['id'] = req.id ?? 0;
        const normal = req.content?.normal;
        const longText = req.content?.longText;
        entry['title'] = normal?.title ?? longText?.title ?? '';
        entry['body'] = normal?.text ?? longText?.text ?? '';
        if (longText?.longText !== undefined && longText.longText.length > 0) {
          entry['largeBody'] = longText.longText;
        }
        list.push(entry);
      }
      const res: Record<string, Object> = {};
      res['notifications'] = list;
      call.resolve(res);
    } catch {
      const res: Record<string, Object> = {};
      res['notifications'] = [];
      call.resolve(res);
    }
  }

  private async handleGetByIds(call: PluginCall): Promise<void> {
    await this.reconcilePendingWithSystem();
    const ids: Array<number> = call.getArray<number>('ids') ?? [];
    const idSet: Set<number> = new Set<number>(ids);
    const list: Array<Record<string, Object>> = [];
    this.pendingMap.forEach((entry: StoredPendingEntry) => {
      if (idSet.has(entry.id)) {
        const item: Record<string, Object> = {};
        item['id'] = entry.id;
        item['title'] = entry.title;
        item['body'] = entry.body;
        list.push(item);
      }
    });
    const res: Record<string, Object> = {};
    res['notifications'] = list;
    call.resolve(res);
  }

  private async handleGetAll(call: PluginCall): Promise<void> {
    const state: string = call.getString('state', '') ?? '';
    if (state === 'TRIGGERED') {
      return this.handleGetDelivered(call);
    }
    return this.handleGetPending(call);
  }

  private mapImportanceToSlotType(importance: number): notificationManager.SlotType {
    if (importance >= 4) {
      return notificationManager.SlotType.SOCIAL_COMMUNICATION;
    }
    if (importance === 3) {
      return notificationManager.SlotType.SERVICE_INFORMATION;
    }
    if (importance <= 2) {
      return notificationManager.SlotType.CONTENT_INFORMATION;
    }
    return notificationManager.SlotType.OTHER_TYPES;
  }

  private async handleCreateChannel(call: PluginCall): Promise<void> {
    const id: string = call.getString('id', '') ?? '';
    if (id.length === 0) {
      call.reject('Channel id is required', 'INVALID_ARGUMENT');
      return;
    }
    const importance: number = call.getInt('importance', 3) ?? 3;
    const ch: Record<string, Object> = {};
    ch['id'] = id;
    ch['name'] = call.getString('name', id) ?? id;
    ch['description'] = call.getString('description', '') ?? '';
    ch['importance'] = importance;
    this.channelsMap.set(id, ch);
    try {
      await notificationManager.addSlot(this.mapImportanceToSlotType(importance));
    } catch (err) {
      Logger.warn('LocalNotificationsPlugin', `addSlot warning: ${String(err)}`);
    }
    call.resolve();
  }

  private async handleDeleteChannel(call: PluginCall): Promise<void> {
    const id: string = call.getString('id', '') ?? '';
    const existing: Record<string, Object> | undefined = id.length > 0 ? this.channelsMap.get(id) : undefined;
    if (id.length > 0) {
      this.channelsMap.delete(id);
    }
    if (existing !== undefined && typeof existing['importance'] === 'number') {
      try {
        await notificationManager.removeSlot(this.mapImportanceToSlotType(existing['importance'] as number));
      } catch {
        // Ignore if slot is shared or already removed
      }
    }
    call.resolve();
  }

  protected async handleCheckPermissions(call: PluginCall): Promise<void> {
    try {
      const enabled: boolean = await notificationManager.isNotificationEnabled();
      const res: Record<string, Object> = {};
      res['display'] = enabled ? 'granted' : 'prompt';
      call.resolve(res);
    } catch {
      const res: Record<string, Object> = {};
      res['display'] = 'prompt';
      call.resolve(res);
    }
  }

  protected async handleRequestPermissions(call: PluginCall): Promise<void> {
    const uiCtx: common.UIAbilityContext | null = this.getUIAbilityContext();
    try {
      if (uiCtx !== null) {
        await notificationManager.requestEnableNotification(uiCtx);
      }
      const enabled: boolean = await notificationManager.isNotificationEnabled();
      const res: Record<string, Object> = {};
      res['display'] = enabled ? 'granted' : 'denied';
      call.resolve(res);
    } catch (err) {
      Logger.warn('LocalNotificationsPlugin', `requestEnableNotification warning: ${String(err)}`);
      const res: Record<string, Object> = {};
      res['display'] = 'denied';
      call.resolve(res);
    }
  }

  onDestroy(): void {
    this.pendingMap.clear();
    super.onDestroy();
  }
}
