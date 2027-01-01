export interface IsEnabledResult {
  enabled: boolean;
  /** @deprecated Backwards-compatible alias for `enabled` */
  value?: boolean;
}

export interface PrivacyScreenActionResult {
  success: boolean;
}

export interface PrivacyScreenPlugin {
  enable(): Promise<PrivacyScreenActionResult>;
  disable(): Promise<PrivacyScreenActionResult>;
  isEnabled(): Promise<IsEnabledResult>;
}

class PrivacyScreenWeb implements PrivacyScreenPlugin {
  private enabled = false;
  async enable(): Promise<PrivacyScreenActionResult> {
    this.enabled = true;
    return { success: true };
  }
  async disable(): Promise<PrivacyScreenActionResult> {
    this.enabled = false;
    return { success: true };
  }
  async isEnabled(): Promise<IsEnabledResult> {
    return { enabled: this.enabled, value: this.enabled };
  }
}

function createProxy(): PrivacyScreenPlugin {
  const web = new PrivacyScreenWeb();
  return new Proxy(web, {
    get(target, prop, receiver) {
      if (typeof prop === "string") {
        const cap = (globalThis as Record<string, unknown>)["Capacitor"] as { Plugins?: Record<string, Record<string, unknown>> } | undefined;
        const native = cap?.Plugins?.["PrivacyScreen"];
        if (native && typeof native === "object" && Object.prototype.hasOwnProperty.call(native, prop) && typeof native[prop] === "function") {
          return (...args: unknown[]) => Reflect.apply(native[prop] as (...a: unknown[]) => unknown, native, args);
        }
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === "function" ? val.bind(target) : val;
    },
  });
}

export const PrivacyScreen: PrivacyScreenPlugin = createProxy();
