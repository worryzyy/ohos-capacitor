import { preferences } from '@kit.ArkData';
import { ErrorUtils, CapacitorPlugin, Logger, PluginCall, PluginHeader } from '@ohos-capacitor/runtime';

const DEFAULT_PREF_GROUP: string = 'CapacitorStorage';

/**
 * Pure ArkTS `@ohos-capacitor/preferences` plugin (drop-in replacement for `@capacitor/preferences`).
 */
export class PreferencesPlugin extends CapacitorPlugin {
  private groupName: string = DEFAULT_PREF_GROUP;

  getPluginHeader(): PluginHeader {
    return {
      name: 'Preferences',
      methods: [
        { name: 'configure', rtype: 'promise' },
        { name: 'get', rtype: 'promise' },
        { name: 'set', rtype: 'promise' },
        { name: 'remove', rtype: 'promise' },
        { name: 'clear', rtype: 'promise' },
        { name: 'keys', rtype: 'promise' },
        { name: 'migrate', rtype: 'promise' },
        { name: 'removeOld', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'configure') {
      const group: string | undefined = call.getString('group');
      if (group !== undefined) {
        const trimmed: string = group.trim();
        if (!/^[a-zA-Z0-9._-]{1,64}$/.test(trimmed) || trimmed === '.' || trimmed === '..' || trimmed.includes('..')) {
          call.reject('Invalid preferences group name; expected [a-zA-Z0-9._-]{1,64}', 'INVALID_ARGUMENT');
          return;
        }
        this.groupName = trimmed;
      }
      call.resolve();
      return;
    }
    if (methodName === 'get') {
      this.handleGet(call);
      return;
    }
    if (methodName === 'set') {
      return this.handleSet(call);
    }
    if (methodName === 'remove') {
      return this.handleRemove(call);
    }
    if (methodName === 'clear') {
      return this.handleClear(call);
    }
    if (methodName === 'keys') {
      this.handleKeys(call);
      return;
    }
    if (methodName === 'migrate') {
      const res: Record<string, Object> = {};
      res['migrated'] = [];
      res['existing'] = [];
      call.resolve(res);
      return;
    }
    if (methodName === 'removeOld') {
      call.resolve();
      return;
    }
    call.unimplemented(`Preferences.${methodName} is not implemented on OpenHarmony`);
  }

  private getStore(): preferences.Preferences {
    const ctx = this.getContext();
    if (ctx === null) {
      throw new Error('Context unavailable');
    }
    return preferences.getPreferencesSync(ctx, { name: this.groupName });
  }

  private handleGet(call: PluginCall): void {
    const key: string | undefined = call.getString('key');
    if (key === undefined || key.length === 0) {
      call.reject('Must provide key', 'INVALID_ARGUMENT');
      return;
    }
    try {
      const store: preferences.Preferences = this.getStore();
      if (!store.hasSync(key)) {
        const emptyRes: Record<string, Object | null> = {};
        emptyRes['value'] = null;
        call.resolve(emptyRes);
        return;
      }
      const val: preferences.ValueType = store.getSync(key, '');
      const res: Record<string, Object> = {};
      res['value'] = String(val);
      call.resolve(res);
    } catch (err) {
      Logger.error('PreferencesPlugin', `get("${key}") failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'PREFERENCES_ERROR');
    }
  }

  private async handleSet(call: PluginCall): Promise<void> {
    const key: string | undefined = call.getString('key');
    const value: string | undefined = call.getString('value');
    if (key === undefined || key.length === 0 || value === undefined) {
      call.reject('Must provide key and value', 'INVALID_ARGUMENT');
      return;
    }
    try {
      const store: preferences.Preferences = this.getStore();
      store.putSync(key, value);
      await store.flush();
      call.resolve();
    } catch (err) {
      Logger.error('PreferencesPlugin', `set("${key}") failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'PREFERENCES_ERROR');
    }
  }

  private async handleRemove(call: PluginCall): Promise<void> {
    const key: string | undefined = call.getString('key');
    if (key === undefined || key.length === 0) {
      call.reject('Must provide key', 'INVALID_ARGUMENT');
      return;
    }
    try {
      const store: preferences.Preferences = this.getStore();
      store.deleteSync(key);
      await store.flush();
      call.resolve();
    } catch (err) {
      Logger.error('PreferencesPlugin', `remove("${key}") failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'PREFERENCES_ERROR');
    }
  }

  private async handleClear(call: PluginCall): Promise<void> {
    try {
      const store: preferences.Preferences = this.getStore();
      store.clearSync();
      await store.flush();
      call.resolve();
    } catch (err) {
      Logger.error('PreferencesPlugin', `clear failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'PREFERENCES_ERROR');
    }
  }

  private handleKeys(call: PluginCall): void {
    try {
      const store: preferences.Preferences = this.getStore();
      const allObj: Object = store.getAllSync();
      const keys: Array<string> = Object.keys(allObj);
      const res: Record<string, Object> = {};
      res['keys'] = keys;
      call.resolve(res);
    } catch (err) {
      Logger.error('PreferencesPlugin', `keys failed: ${String(err)}`);
      call.reject(ErrorUtils.formatError(err as Object), 'PREFERENCES_ERROR');
    }
  }
}
