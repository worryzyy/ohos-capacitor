export interface ShowOptions {
  text: string;
  duration?: "short" | "long";
  position?: "top" | "center" | "bottom";
}

export interface ToastPlugin {
  show(options: ShowOptions): Promise<void>;
}

class ToastWeb implements ToastPlugin {
  async show(options: ShowOptions): Promise<void> {
    if (typeof console !== "undefined") console.info(`[Toast] ${options.text}`);
  }
}

function createProxy(): ToastPlugin {
  const web = new ToastWeb();
  return new Proxy(web, {
    get(target, prop, receiver) {
      if (typeof prop === "string") {
        const cap = (globalThis as Record<string, unknown>)["Capacitor"] as { Plugins?: Record<string, Record<string, unknown>> } | undefined;
        const native = cap?.Plugins?.["Toast"];
        if (native && typeof native === "object" && Object.prototype.hasOwnProperty.call(native, prop) && typeof native[prop] === "function") {
          return (...args: unknown[]) => Reflect.apply(native[prop] as (...a: unknown[]) => unknown, native, args);
        }
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === "function" ? val.bind(target) : val;
    },
  });
}

export const Toast: ToastPlugin = createProxy();
