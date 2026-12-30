import { common } from '@kit.AbilityKit';
import { notificationManager } from '@kit.NotificationKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

interface LocalNotificationInput {
  id?: number;
  title?: string;
  body?: string;
  largeBody?: string;
  summaryText?: string;
}

/**
 * Pure ArkTS `@ohos-capacitor/local-notifications` plugin (drop-in replacement for `@capacitor/local-notifications`).
 */
export class LocalNotificationsPlugin extends CapacitorPlugin {
  private readonly scheduledIds: Set<number> = new Set<number>();

  getPluginHeader(): PluginHeader {
    return {
      name: 'LocalNotifications',
      methods: [
        { name: 'schedule', rtype: 'promise' },
        { name: 'getPending', rtype: 'promise' },
        { name: 'cancel', rtype: 'promise' },
        { name: 'getDeliveredNotifications', rtype: 'promise' },
        { name: 'removeDeliveredNotifications', rtype: 'promise' },
        { name: 'removeAllDeliveredNotifications', rtype: 'promise' },
        { name: 'checkPermissions', rtype: 'promise' },
        { name: 'requestPermissions', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'schedule') {
      return this.handleSchedule(call);
    }
    if (methodName === 'getPending') {
      const list: Array<Record<string, Object>> = [];
      this.scheduledIds.forEach((id: number) => {
        const item: Record<string, Object> = {};
        item['id'] = id;
        list.push(item);
      });
      const res: Record<string, Object> = {};
      res['notifications'] = list;
      call.resolve(res);
      return;
    }
    if (methodName === 'cancel') {
      return this.handleCancel(call);
    }
    if (methodName === 'getDeliveredNotifications') {
      return this.handleGetDelivered(call);
    }
    if (methodName === 'removeDeliveredNotifications') {
      return this.handleCancel(call);
    }
    if (methodName === 'removeAllDeliveredNotifications') {
      return this.handleCancelAll(call);
    }
    if (methodName === 'checkPermissions') {
      return this.handleCheckPermissions(call);
    }
    if (methodName === 'requestPermissions') {
      return this.handleRequestPermissions(call);
    }
    call.unimplemented(`LocalNotifications.${methodName} is not implemented on OpenHarmony`);
  }

  private async handleSchedule(call: PluginCall): Promise<void> {
    const rawList: Array<LocalNotificationInput> | undefined = call.getArray<LocalNotificationInput>('notifications');
    if (rawList === undefined || rawList.length === 0) {
      call.reject('Must provide notifications array', 'INVALID_ARGUMENT');
      return;
    }
    const published: Array<Record<string, Object>> = [];
    for (let i = 0; i < rawList.length; i++) {
      const item: LocalNotificationInput = rawList[i];
      const id: number = typeof item?.id === 'number' ? Math.trunc(item.id) : (Date.now() % 1000000) + i;
      const title: string = typeof item?.title === 'string' ? item.title : '';
      const body: string = typeof item?.body === 'string' ? item.body : '';
      const req: notificationManager.NotificationRequest = {
        id,
        content: {
          notificationContentType: notificationManager.ContentType.NOTIFICATION_CONTENT_BASIC_TEXT,
          normal: {
            title,
            text: body,
            additionalText: typeof item?.summaryText === 'string' ? item.summaryText : ''
          }
        }
      };
      try {
        await notificationManager.publish(req);
        this.scheduledIds.add(id);
        const entry: Record<string, Object> = {};
        entry['id'] = id;
        published.push(entry);
      } catch (err) {
        Logger.warn('LocalNotificationsPlugin', `publish(${id}) failed: ${String(err)}`);
        call.reject(String(err), 'PUBLISH_FAILED');
        return;
      }
    }
    const res: Record<string, Object> = {};
    res['notifications'] = published;
    call.resolve(res);
  }

  private async handleCancel(call: PluginCall): Promise<void> {
    const rawList: Array<LocalNotificationInput> | undefined = call.getArray<LocalNotificationInput>('notifications');
    if (rawList !== undefined) {
      for (let i = 0; i < rawList.length; i++) {
        const item: LocalNotificationInput = rawList[i];
        if (typeof item?.id === 'number') {
          const id: number = Math.trunc(item.id);
          try {
            await notificationManager.cancel(id);
          } catch (err) {
            Logger.warn('LocalNotificationsPlugin', `cancel(${id}) warning: ${String(err)}`);
          }
          this.scheduledIds.delete(id);
        }
      }
    }
    call.resolve();
  }

  private async handleCancelAll(call: PluginCall): Promise<void> {
    try {
      await notificationManager.cancelAll();
      this.scheduledIds.clear();
      call.resolve();
    } catch (err) {
      call.reject(String(err), 'CANCEL_ALL_FAILED');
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
    } catch (err) {
      Logger.warn('LocalNotificationsPlugin', `getActiveNotifications warning: ${String(err)}`);
      const res: Record<string, Object> = {};
      res['notifications'] = [];
      call.resolve(res);
    }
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
}
