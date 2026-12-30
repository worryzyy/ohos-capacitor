import { BrowserWeb } from "./web.js";
import type { BrowserPlugin } from "./definitions.js";

export * from "./definitions.js";

function createProxy(): BrowserPlugin {
  const webFallback = new BrowserWeb();
  return new Proxy(webFallback, {
    get(target, prop, receiver) {
      if (typeof prop === "string") {
        const cap = (globalThis as Record<string, unknown>)["Capacitor"] as
          | { Plugins?: Record<string, Record<string, unknown>> }
          | undefined;
        const nativePlugin = cap?.Plugins?.["Browser"];
        if (
          nativePlugin &&
          typeof nativePlugin === "object" &&
          Object.prototype.hasOwnProperty.call(nativePlugin, prop) &&
          typeof nativePlugin[prop] === "function"
        ) {
          const fn = nativePlugin[prop] as (...args: unknown[]) => unknown;
          return (...args: unknown[]) => Reflect.apply(fn, nativePlugin, args);
        }
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === "function" ? val.bind(target) : val;
    },
  });
}

export const Browser: BrowserPlugin = createProxy();
