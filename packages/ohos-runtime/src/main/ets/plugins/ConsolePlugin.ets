import { PluginHeader } from '../bridge/BridgeProtocol';
import { PluginCall } from '../bridge/PluginCall';
import { Logger } from '../core/Logger';
import { CapacitorPlugin } from '../plugin/CapacitorPlugin';

/**
 * Built-in Capacitor `Console` plugin forwarding structured web console logs to OpenHarmony HiLog.
 */
export class ConsolePlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'Console',
      methods: [
        { name: 'log', rtype: 'none' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void {
    if (methodName !== 'log') {
      call.unimplemented();
      return;
    }
    const level: string = (call.getString('level', 'info') ?? 'info').toLowerCase();
    const message: string = call.getString('message', '') ?? '';
    if (level === 'error') {
      Logger.error('WebConsole', message);
    } else if (level === 'warn') {
      Logger.warn('WebConsole', message);
    } else if (level === 'debug') {
      Logger.debug('WebConsole', message);
    } else {
      Logger.info('WebConsole', message);
    }
  }
}
