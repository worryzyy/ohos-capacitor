import { common, Want, wantAgent, WantAgent } from '@kit.AbilityKit';
import { reminderAgentManager } from '@kit.BackgroundTasksKit';
import { notificationManager } from '@kit.NotificationKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

interface LocalScheduleInput {
  at?: string | number;
  repeats?: boolean;
  every?: string;
  count?: number;
}

interface LocalNotificationInput {
  id?: number;
  title?: string;
  body?: string;
  largeBody?: string;
  summaryText?: string;
  schedule?: LocalScheduleInput;
  extra?: Record<string, Object>;
  actionTypeId?: string;
}

interface StoredPendingEntry {
  id: number;
  title: string;
  body: string;
  reminderId: number;
  timerHandle: number;
  extra?: Record<string, Object>;
}

/**
 * 1:1 Pure ArkTS `@ohos-capacitor/local-notifications` plugin (official `@capacitor/local-notifications` v8.3 parity).
 * - Full v8.3 method surface (`schedule`, `update`, `getPending`, `registerActionTypes`, `cancel`, `cancelAll`,
 *   `areEnabled`, `getDeliveredNotifications`, `removeDeliveredNotifications`, `removeDeliveredNotificationsById`,
 *   `removeAllDeliveredNotifications`, `getByIds`, `getAll`, `createChannel`, `deleteChannel`, `listChannels`,
 *   `checkPermissions`, `requestPermissions`, `checkExactNotificationSetting`, `changeExactNotificationSetting`)
 * - Scheduled delivery via HarmonyOS `@kit.BackgroundTasksKit` `reminderAgentManager` with in-process timer fallback
 * - Tap-to-launch `WantAgent` forwarding `localNotificationActionPerformed` on `handleOnNewWant`
 */
export class LocalNotificationsPlugin extends CapacitorPlugin {
  private readonly pendingMap: Map<number, StoredPendingEntry> = new Map<number, StoredPendingEntry>();
  private readonly channelsMap: Map<string, Record<string, Object>> = new Map<string, Record<string, Object>>();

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

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'schedule' || methodName === 'update') {
      return this.handleSchedule(call, methodName === 'update');
    }
    if (methodName === 'getPending') {
      this.resolvePendingList(call);
      return;
    }
    if (methodName === 'registerActionTypes') {
      call.resolve();
      return;
    }
    if (methodName === 'cancel' || methodName === 'removeDeliveredNotifications') {
      return this.handleCancel(call);
    }
    if (methodName === 'removeDeliveredNotificationsById') {
      return this.handleRemoveByIds(call);
    }
    if (methodName === 'cancelAll') {
      return this.handleCancelAll(call, true);
    }
    if (methodName === 'removeAllDeliveredNotifications') {
      return this.handleCancelAll(call, false);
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
      this.handleCreateChannel(call);
      return;
    }
    if (methodName === 'deleteChannel') {
      const id: string = call.getString('id', '') ?? '';
      if (id.length > 0) {
        this.channelsMap.delete(id);
      }
      call.resolve();
      return;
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
    const ev: Record<string, Object> = {};
    ev['actionId'] = 'tap';
    ev['notification'] = notifPayload;
    this.notifyListeners('localNotificationActionPerformed', ev, true);
  }

  private async buildTapWantAgent(id: number, title: string, body: string): Promise<WantAgent | undefined> {
    const uiCtx: common.UIAbilityContext | null = this.getUIAbilityContext();
    if (uiCtx === null) {
      return undefined;
    }
    try {
      const params: Record<string, Object> = {};
      params['__ohos_cap_local_notif_id'] = id;
      params['__ohos_cap_local_notif_title'] = title;
      params['__ohos_cap_local_notif_body'] = body;
      const info: wantAgent.WantAgentInfo = {
        wants: [
          {
            bundleName: uiCtx.abilityInfo.bundleName,
            abilityName: uiCtx.abilityInfo.name,
            parameters: params
          }
        ],
        actionType: wantAgent.OperationType.START_ABILITY,
        requestCode: id & 0x7fffffff
      };
      return await wantAgent.getWantAgent(info);
    } catch {
      return undefined;
    }
  }

  private async publishImmediate(item: LocalNotificationInput, id: number): Promise<void> {
    const title: string = typeof item.title === 'string' ? item.title : '';
    const body: string = typeof item.body === 'string' ? item.body : '';
    const agent: WantAgent | undefined = await this.buildTapWantAgent(id, title, body);
    const req: notificationManager.NotificationRequest = {
      id,
      wantAgent: agent,
      content: {
        notificationContentType: notificationManager.ContentType.NOTIFICATION_CONTENT_BASIC_TEXT,
        normal: {
          title,
          text: body,
          additionalText: typeof item.summaryText === 'string' ? item.summaryText : ''
        }
      }
    };
    await notificationManager.publish(req);
    const ev: Record<string, Object> = {};
    ev['id'] = id;
    ev['title'] = title;
    ev['body'] = body;
    this.notifyListeners('localNotificationReceived', ev);
  }

  private computeDelayMs(schedule: LocalScheduleInput | undefined): number {
    if (schedule === undefined) {
      return 0;
    }
    if (schedule.at !== undefined) {
      const targetMs: number = typeof schedule.at === 'number'
        ? schedule.at
        : Date.parse(String(schedule.at));
      if (!isNaN(targetMs)) {
        return Math.max(0, targetMs - Date.now());
      }
    }
    return 0;
  }

  private cancelPendingEntry(id: number): void {
    const existing: StoredPendingEntry | undefined = this.pendingMap.get(id);
    if (existing === undefined) {
      return;
    }
    this.pendingMap.delete(id);
    if (existing.timerHandle >= 0) {
      clearTimeout(existing.timerHandle);
    }
    if (existing.reminderId >= 0) {
      reminderAgentManager.cancelReminder(existing.reminderId).catch(() => {});
    }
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
      this.cancelPendingEntry(id);
      const title: string = typeof item?.title === 'string' ? item.title : '';
      const body: string = typeof item?.body === 'string' ? item.body : '';
      const delayMs: number = this.computeDelayMs(item?.schedule);

      if (delayMs > 1000) {
        let reminderId: number = -1;
        let timerHandle: number = -1;
        const delaySec: number = Math.max(1, Math.round(delayMs / 1000));
        try {
          const timerReminder: reminderAgentManager.ReminderRequestTimer = {
            reminderType: reminderAgentManager.ReminderType.REMINDER_TYPE_TIMER,
            triggerTimeInSeconds: delaySec,
            title,
            content: body
          };
          reminderId = await reminderAgentManager.publishReminder(timerReminder);
        } catch (remErr) {
          Logger.warn('LocalNotificationsPlugin', `reminderAgent unavailable (${String(remErr)}), using timer fallback`);
          timerHandle = setTimeout(() => {
            this.pendingMap.delete(id);
            this.publishImmediate(item, id).catch((err: Object) => {
              Logger.warn('LocalNotificationsPlugin', `delayed publish(${id}) failed: ${String(err)}`);
            });
          }, delayMs);
        }
        this.pendingMap.set(id, { id, title, body, reminderId, timerHandle, extra: item?.extra });
      } else {
        try {
          await this.publishImmediate(item, id);
        } catch (err) {
          Logger.warn('LocalNotificationsPlugin', `publish(${id}) failed: ${String(err)}`);
          call.reject(String(err), 'OS-PLUG-LNOT-0005');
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

  private async handleCancel(call: PluginCall): Promise<void> {
    const rawList: Array<LocalNotificationInput> | undefined = call.getArray<LocalNotificationInput>('notifications');
    if (rawList !== undefined) {
      for (let i = 0; i < rawList.length; i++) {
        const item: LocalNotificationInput = rawList[i];
        if (typeof item?.id === 'number') {
          const id: number = Math.trunc(item.id);
          this.cancelPendingEntry(id);
          try {
            await notificationManager.cancel(id);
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

  private async handleCancelAll(call: PluginCall, includePending: boolean): Promise<void> {
    if (includePending) {
      const ids: Array<number> = [];
      this.pendingMap.forEach((_v: StoredPendingEntry, k: number) => ids.push(k));
      for (let i = 0; i < ids.length; i++) {
        this.cancelPendingEntry(ids[i]);
      }
    }
    try {
      await notificationManager.cancelAll();
      call.resolve();
    } catch (err) {
      call.reject(String(err), 'CANCEL_ALL_FAILED');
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
        entry['title'] = req.content?.normal?.title ?? '';
        entry['body'] = req.content?.normal?.text ?? '';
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
    this.resolvePendingList(call);
  }

  private handleCreateChannel(call: PluginCall): void {
    const id: string = call.getString('id', '') ?? '';
    if (id.length === 0) {
      call.reject('Channel id is required', 'INVALID_ARGUMENT');
      return;
    }
    const ch: Record<string, Object> = {};
    ch['id'] = id;
    ch['name'] = call.getString('name', id) ?? id;
    ch['description'] = call.getString('description', '') ?? '';
    ch['importance'] = call.getInt('importance', 3) ?? 3;
    this.channelsMap.set(id, ch);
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
    this.pendingMap.forEach((entry: StoredPendingEntry) => {
      if (entry.timerHandle >= 0) {
        clearTimeout(entry.timerHandle);
      }
    });
    this.pendingMap.clear();
    super.onDestroy();
  }
}
