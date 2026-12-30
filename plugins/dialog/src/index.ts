export interface AlertOptions {
  title?: string;
  message: string;
  buttonTitle?: string;
}

export interface ConfirmOptions {
  title?: string;
  message: string;
  okButtonTitle?: string;
  cancelButtonTitle?: string;
}

export interface ConfirmResult {
  value: boolean;
}

export interface PromptOptions {
  title?: string;
  message: string;
  okButtonTitle?: string;
  cancelButtonTitle?: string;
  inputPlaceholder?: string;
  inputText?: string;
}

export interface PromptResult {
  value: string;
  cancelled: boolean;
}

export interface DialogPlugin {
  alert(options: AlertOptions): Promise<void>;
  confirm(options: ConfirmOptions): Promise<ConfirmResult>;
  prompt(options: PromptOptions): Promise<PromptResult>;
}

class DialogWeb implements DialogPlugin {
  async alert(options: AlertOptions): Promise<void> {
    if (typeof window !== "undefined") window.alert(options.message);
  }
  async confirm(options: ConfirmOptions): Promise<ConfirmResult> {
    return { value: typeof window !== "undefined" ? window.confirm(options.message) : false };
  }
  async prompt(options: PromptOptions): Promise<PromptResult> {
    if (typeof window === "undefined") return { value: "", cancelled: true };
    const val = window.prompt(options.message, options.inputText ?? "");
    return { value: val ?? "", cancelled: val === null };
  }
}

function createProxy(): DialogPlugin {
  const web = new DialogWeb();
  return new Proxy(web, {
    get(target, prop, receiver) {
      if (typeof prop === "string") {
        const cap = (globalThis as Record<string, unknown>)["Capacitor"] as { Plugins?: Record<string, Record<string, unknown>> } | undefined;
        const native = cap?.Plugins?.["Dialog"];
        if (native && typeof native === "object" && Object.prototype.hasOwnProperty.call(native, prop) && typeof native[prop] === "function") {
          return (...args: unknown[]) => Reflect.apply(native[prop] as (...a: unknown[]) => unknown, native, args);
        }
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === "function" ? val.bind(target) : val;
    },
  });
}

export const Dialog: DialogPlugin = createProxy();
