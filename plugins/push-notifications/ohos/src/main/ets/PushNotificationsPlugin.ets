import { common } from '@kit.AbilityKit';
import { notificationManager } from '@kit.NotificationKit';
import { pushService } from '@kit.PushKit';
import { CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

/**
 * Pure ArkTS `@ohos-capacitor/push-notifications` plugin (Huawei Push Kit).
 * Emits standard Capacitor `registration` and `registrationError` events.
 */
export class PushNotificationsPlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'PushNotifications',
      methods: [
        { name: 'register', rtype: 'promise' },
        { name: 'unregister', rtype: 'promise' },
        { name: 'getDeliveredNotifications', rtype: 'promise' },
        { name: 'removeAllDeliveredNotifications', rtype: 'promise' },
        { name: 'checkPermissions', rtype: 'promise' },
        { name: 'requestPermissions', rtype: 'promise' }
      ]
    };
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
    if (methodName === 'removeAllDeliveredNotifications') {
      return this.handleRemoveAll(call);
    }
    if (methodName === 'checkPermissions') {
      return this.handleCheckPermissions(call);
    }
    if (methodName === 'requestPermissions') {
      return this.handleRequestPermissions(call);
    }
    call.unimplemented(`PushNotifications.${methodName} is not implemented on OpenHarmony`);
  }

  private async handleRegister(call: PluginCall): Promise<void> {
    try {
      const token: string = await pushService.getToken();
      const ev: Record<string, Object> = {};
      ev['value'] = token;
      this.notifyListeners('registration', ev, true);
      call.resolve(ev);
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

  private async handleRemoveAll(call: PluginCall): Promise<void> {
    try {
      await notificationManager.cancelAll();
      call.resolve();
    } catch (err) {
      call.reject(String(err), 'REMOVE_ALL_FAILED');
    }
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
