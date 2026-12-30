import { BridgeErrorPayload, BridgeReplyEnvelope } from './BridgeProtocol';

export type ReplySink = (reply: BridgeReplyEnvelope) => void;

/**
 * Represents a single JS -> Native plugin method invocation.
 * - Own-property safe option storage (immune to `toString`, `constructor`, `__proto__` lookups)
 * - Double-settlement guard unless `setKeepAlive(true)` is enabled
 */
export class PluginCall {
  readonly callbackId: string;
  readonly pluginId: string;
  readonly methodName: string;
  private readonly options: Map<string, Object> = new Map<string, Object>();
  private readonly replySink: ReplySink;
  private keepAlive: boolean = false;
  private settled: boolean = false;

  constructor(
    callbackId: string,
    pluginId: string,
    methodName: string,
    options: Record<string, Object>,
    replySink: ReplySink
  ) {
    this.callbackId = callbackId;
    this.pluginId = pluginId;
    this.methodName = methodName;
    this.replySink = replySink;

    if (typeof options === 'object' && options !== null && !Array.isArray(options)) {
      const keys: Array<string> = Object.keys(options);
      for (let i = 0; i < keys.length; i++) {
        const k: string = keys[i];
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
          continue;
        }
        const v: Object | undefined = options[k];
        if (v !== undefined) {
          this.options.set(k, v);
        }
      }
    }
  }

  setKeepAlive(keepAlive: boolean): void {
    this.keepAlive = keepAlive;
  }

  isKeptAlive(): boolean {
    return this.keepAlive;
  }

  isSettled(): boolean {
    return this.settled;
  }

  getData(): Record<string, Object> {
    const copy: Record<string, Object> = {};
    this.options.forEach((value: Object, key: string) => {
      copy[key] = value;
    });
    return copy;
  }

  hasOption(key: string): boolean {
    if (!this.options.has(key)) {
      return false;
    }
    const val: Object | undefined = this.options.get(key);
    return val !== undefined && val !== null;
  }

  getString(key: string, defaultValue?: string): string | undefined {
    const val: Object | undefined = this.options.get(key);
    if (typeof val === 'string') {
      return val;
    }
    return defaultValue;
  }

  getInt(key: string, defaultValue?: number): number | undefined {
    const val: Object | undefined = this.options.get(key);
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Math.trunc(val);
    }
    return defaultValue;
  }

  getDouble(key: string, defaultValue?: number): number | undefined {
    const val: Object | undefined = this.options.get(key);
    if (typeof val === 'number' && Number.isFinite(val)) {
      return val;
    }
    return defaultValue;
  }

  getNumber(key: string, defaultValue?: number): number | undefined {
    return this.getDouble(key, defaultValue);
  }

  getBoolean(key: string, defaultValue?: boolean): boolean | undefined {
    const val: Object | undefined = this.options.get(key);
    if (typeof val === 'boolean') {
      return val;
    }
    return defaultValue;
  }

  getObject(key: string): Record<string, Object> | undefined {
    const val: Object | undefined = this.options.get(key);
    if (typeof val === 'object' && val !== null && !Array.isArray(val)) {
      return val as Record<string, Object>;
    }
    return undefined;
  }

  getArray<T>(key: string): Array<T> | undefined {
    const val: Object | undefined = this.options.get(key);
    if (Array.isArray(val)) {
      return val as Array<T>;
    }
    return undefined;
  }

  resolve(data?: Record<string, Object | null>): void {
    if (this.settled && !this.keepAlive) {
      return;
    }
    if (!this.keepAlive) {
      this.settled = true;
    }
    this.replySink({
      type: 'reply',
      callbackId: this.callbackId,
      pluginId: this.pluginId,
      methodName: this.methodName,
      success: true,
      save: this.keepAlive,
      data: data ?? {}
    });
  }

  reject(message: string, code?: string, data?: Record<string, Object>): void {
    if (this.settled && !this.keepAlive) {
      return;
    }
    if (!this.keepAlive) {
      this.settled = true;
    }
    const errPayload: BridgeErrorPayload = { message };
    if (code !== undefined) {
      errPayload.code = code;
    }
    if (data !== undefined) {
      errPayload.data = data;
    }
    this.replySink({
      type: 'reply',
      callbackId: this.callbackId,
      pluginId: this.pluginId,
      methodName: this.methodName,
      success: false,
      save: this.keepAlive,
      error: errPayload
    });
  }

  unavailable(message: string = 'Not available on this device'): void {
    this.reject(message, 'UNAVAILABLE');
  }

  unimplemented(message: string = 'Not implemented on OpenHarmony'): void {
    this.reject(message, 'UNIMPLEMENTED');
  }
}
