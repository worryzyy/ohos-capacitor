export interface IsEnabledResult {
  value: boolean;
}

export interface PrivacyScreenPlugin {
  enable(): Promise<void>;
  disable(): Promise<void>;
  isEnabled(): Promise<IsEnabledResult>;
}

class PrivacyScreenWeb implements PrivacyScreenPlugin {
  private enabled = false;
  async enable(): Promise<void> { this.enabled = true; }
  async disable(): Promise<void> { this.enabled = false; }
  async isEnabled(): Promise<IsEnabledResult> { return { value: this.enabled }; }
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
