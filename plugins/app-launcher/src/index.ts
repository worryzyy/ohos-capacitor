export interface CanOpenURLOptions {
  url: string;
}
export interface CanOpenURLResult {
  value: boolean;
}
export interface OpenURLOptions {
  url: string;
}
export interface OpenURLResult {
  completed: boolean;
}

export interface AppLauncherPlugin {
  canOpenUrl(options: CanOpenURLOptions): Promise<CanOpenURLResult>;
  openUrl(options: OpenURLOptions): Promise<OpenURLResult>;
}

class AppLauncherWeb implements AppLauncherPlugin {
  async canOpenUrl(options: CanOpenURLOptions): Promise<CanOpenURLResult> {
    return { value: /^https?:\/\//i.test(options.url) };
  }
  async openUrl(options: OpenURLOptions): Promise<OpenURLResult> {
    if (typeof window !== "undefined") window.open(options.url, "_blank", "noopener,noreferrer");
    return { completed: true };
  }
}

function createProxy(): AppLauncherPlugin {
  const web = new AppLauncherWeb();
  return new Proxy(web, {
    get(target, prop, receiver) {
      if (typeof prop === "string") {
        const cap = (globalThis as Record<string, unknown>)["Capacitor"] as { Plugins?: Record<string, Record<string, unknown>> } | undefined;
        const native = cap?.Plugins?.["AppLauncher"];
        if (native && typeof native === "object" && Object.prototype.hasOwnProperty.call(native, prop) && typeof native[prop] === "function") {
          return (...args: unknown[]) => Reflect.apply(native[prop] as (...a: unknown[]) => unknown, native, args);
        }
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === "function" ? val.bind(target) : val;
    },
  });
}

export const AppLauncher: AppLauncherPlugin = createProxy();
