export type OrientationLockType =
  | "any"
  | "natural"
  | "landscape"
  | "portrait"
  | "portrait-primary"
  | "portrait-secondary"
  | "landscape-primary"
  | "landscape-secondary";

export interface ScreenOrientationResult {
  type: OrientationLockType;
}

export interface OrientationLockOptions {
  orientation: OrientationLockType;
}

export interface PluginListenerHandle {
  remove(): Promise<void>;
}

export interface ScreenOrientationPlugin {
  orientation(): Promise<ScreenOrientationResult>;
  lock(options: OrientationLockOptions): Promise<void>;
  unlock(): Promise<void>;
  addListener(
    eventName: "screenOrientationChange",
    listenerFunc: (orientation: ScreenOrientationResult) => void,
  ): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}

class ScreenOrientationWeb implements ScreenOrientationPlugin {
  async orientation(): Promise<ScreenOrientationResult> {
    const t = typeof screen !== "undefined" ? (screen.orientation?.type as OrientationLockType | undefined) : undefined;
    return { type: t ?? "portrait-primary" };
  }
  async lock(_options: OrientationLockOptions): Promise<void> {}
  async unlock(): Promise<void> {}
  async addListener(_eventName: "screenOrientationChange", _listenerFunc: (o: ScreenOrientationResult) => void): Promise<PluginListenerHandle> {
    return { remove: async () => {} };
  }
  async removeAllListeners(): Promise<void> {}
}

function createProxy(): ScreenOrientationPlugin {
  const web = new ScreenOrientationWeb();
  return new Proxy(web, {
    get(target, prop, receiver) {
      if (typeof prop === "string") {
        const cap = (globalThis as Record<string, unknown>)["Capacitor"] as { Plugins?: Record<string, Record<string, unknown>> } | undefined;
        const native = cap?.Plugins?.["ScreenOrientation"];
        if (native && typeof native === "object" && Object.prototype.hasOwnProperty.call(native, prop) && typeof native[prop] === "function") {
          return (...args: unknown[]) => Reflect.apply(native[prop] as (...a: unknown[]) => unknown, native, args);
        }
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === "function" ? val.bind(target) : val;
    },
  });
}

export const ScreenOrientation: ScreenOrientationPlugin = createProxy();
