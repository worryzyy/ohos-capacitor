import { common, Want } from '@kit.AbilityKit';
import { notificationManager } from '@kit.NotificationKit';
import { pushService } from '@kit.PushKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

interface DeliveredPushInput {
  id?: string;
}

/**
 * 1:1 Pure ArkTS `@ohos-capacitor/push-notifications` plugin (official `@capacitor/push-notifications` v8 parity).
 * - Full official method set (`register`, `unregister`, `getDeliveredNotifications`, `removeDeliveredNotifications`,
 *   `removeAllDeliveredNotifications`, `createChannel`, `deleteChannel`, `listChannels`, `checkPermissions`, `requestPermissions`)
 * - All 4 official events: `registration`, `registrationError`, `pushNotificationReceived`, `pushNotificationActionPerformed`
 * - Listens for launch/new-want push click payloads (`handleOnNewWant`)
 */
export class PushNotificationsPlugin extends CapacitorPlugin {
  private readonly channelsMap: Map<string, Record<string, Object>> = new Map<string, Record<string, Object>>();

  getPluginHeader(): PluginHeader {
    return {
      name: 'PushNotifications',
      methods: [
        { name: 'register', rtype: 'promise' },
        { name: 'unregister', rtype: 'promise' },
        { name: 'getDeliveredNotifications', rtype: 'promise' },
        { name: 'removeDeliveredNotifications', rtype: 'promise' },
        { name: 'removeAllDeliveredNotifications', rtype: 'promise' },
        { name: 'createChannel', rtype: 'promise' },
        { name: 'deleteChannel', rtype: 'promise' },
        { name: 'listChannels', rtype: 'promise' },
        { name: 'checkPermissions', rtype: 'promise' },
        { name: 'requestPermissions', rtype: 'promise' }
      ]
    };
  }

  protected load(): void {
    const launchWant: Want | null = this.bridge !== null ? this.bridge.getLaunchWant() : null;
    if (launchWant !== null) {
      this.inspectPushWant(launchWant);
    }
  }

  handleOnNewWant(want: Want): void {
    this.inspectPushWant(want);
  }

  private inspectPushWant(want: Want): void {
    const params: Record<string, Object> | undefined = want.parameters as Record<string, Object> | undefined;
    if (params === undefined) {
      return;
    }
    const pushData: Object | undefined = params['pushData'] ?? params['ohos.extra.param.key.pushMessage'] ?? params['data'];
    if (pushData === undefined || params['__ohos_cap_local_notif_id'] !== undefined) {
      return;
    }
    const notif: Record<string, Object> = {};
    notif['id'] = typeof params['msgId'] === 'string' ? params['msgId'] as string : String(Date.now());
    notif['title'] = typeof params['title'] === 'string' ? params['title'] as string : '';
    notif['body'] = typeof params['body'] === 'string' ? params['body'] as string : '';
    notif['data'] = pushData;
    const ev: Record<string, Object> = {};
    ev['actionId'] = 'tap';
    ev['notification'] = notif;
    this.notifyListeners('pushNotificationActionPerformed', ev, true);
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'register') {
      return this.handleRegister(call);
    }
    if (methodName === 'unregister') {
      return this.handleUnregister(call);
    }
    if (methodName === 'getDeliveredNotifications') {
      return this.handleGetDelivered(call);
    }
    if (methodName === 'removeDeliveredNotifications') {
      return this.handleRemoveDelivered(call);
    }
    if (methodName === 'removeAllDeliveredNotifications') {
      return this.handleRemoveAll(call);
    }
    if (methodName === 'createChannel') {
      return this.handleCreateChannel(call);
    }
    if (methodName === 'deleteChannel') {
      return this.handleDeleteChannel(call);
    }
    if (methodName === 'listChannels') {
      const list: Array<Record<string, Object>> = [];
      this.channelsMap.forEach((ch: Record<string, Object>) => list.push(ch));
      const res: Record<string, Object> = {};
      res['channels'] = list;
      call.resolve(res);
      return;
    }
    call.unimplemented(`PushNotifications.${methodName} is not implemented on OpenHarmony`);
  }

  private async handleRegister(call: PluginCall): Promise<void> {
    try {
      const token: string = await pushService.getToken();
      const ev: Record<string, Object> = {};
      ev['value'] = token;
      this.notifyListeners('registration', ev, true);
      call.resolve();
    } catch (err) {
      const msg: string = String(err);
      Logger.warn('PushNotificationsPlugin', `pushService.getToken() failed: ${msg}`);
      const errEv: Record<string, Object> = {};
      errEv['error'] = msg;
      this.notifyListeners('registrationError', errEv, true);
      call.reject(msg, 'PUSH_REGISTER_FAILED');
    }
  }

  private async handleUnregister(call: PluginCall): Promise<void> {
    try {
      await pushService.deleteToken();
      call.resolve();
    } catch (err) {
      Logger.warn('PushNotificationsPlugin', `pushService.deleteToken() warning: ${String(err)}`);
      call.reject(String(err), 'PUSH_UNREGISTER_FAILED');
    }
  }

  private async handleGetDelivered(call: PluginCall): Promise<void> {
    try {
      const active: Array<notificationManager.NotificationRequest> = await notificationManager.getActiveNotifications();
      const list: Array<Record<string, Object>> = [];
      for (let i = 0; i < active.length; i++) {
        const req: notificationManager.NotificationRequest = active[i];
        const item: Record<string, Object> = {};
        item['id'] = String(req.id ?? 0);
        item['title'] = req.content?.normal?.title ?? '';
        item['body'] = req.content?.normal?.text ?? '';
        const emptyData: Record<string, Object> = {};
        item['data'] = emptyData;
        list.push(item);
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

  private async handleRemoveDelivered(call: PluginCall): Promise<void> {
    const rawList: Array<DeliveredPushInput> | undefined = call.getArray<DeliveredPushInput>('notifications');
    if (rawList !== undefined) {
      for (let i = 0; i < rawList.length; i++) {
        const numId: number = Number(rawList[i]?.id);
        if (!isNaN(numId)) {
          try {
            await notificationManager.cancel(Math.trunc(numId));
          } catch {
            // Ignore
          }
        }
      }
    }
    call.resolve();
  }

  private async handleRemoveAll(call: PluginCall): Promise<void> {
    try {
      await notificationManager.cancelAll();
      call.resolve();
    } catch (err) {
      call.reject(String(err), 'REMOVE_ALL_FAILED');
    }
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
      Logger.warn('PushNotificationsPlugin', `addSlot warning: ${String(err)}`);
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
      res['receive'] = enabled ? 'granted' : 'prompt';
      call.resolve(res);
    } catch {
      const res: Record<string, Object> = {};
      res['receive'] = 'prompt';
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
      res['receive'] = enabled ? 'granted' : 'denied';
      call.resolve(res);
    } catch {
      const res: Record<string, Object> = {};
      res['receive'] = 'denied';
      call.resolve(res);
    }
  }
}
