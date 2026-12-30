export enum ActionSheetButtonStyle {
  Default = "DEFAULT",
  Destructive = "DESTRUCTIVE",
  Cancel = "CANCEL",
}

export interface ActionSheetButton {
  title: string;
  style?: ActionSheetButtonStyle;
  icon?: string;
}

export interface ShowActionsOptions {
  title: string;
  message?: string;
  options: ActionSheetButton[];
  /** If true, dismissing outside cancels and returns `{ index: -1, canceled: true }` (default: false). */
  cancelable?: boolean;
}

export interface ShowActionsResult {
  index: number;
  canceled: boolean;
}

export interface ActionSheetPlugin {
  showActions(options: ShowActionsOptions): Promise<ShowActionsResult>;
}

class ActionSheetWeb implements ActionSheetPlugin {
  async showActions(options: ShowActionsOptions): Promise<ShowActionsResult> {
    if (options.options.length === 0) throw new Error("No options provided");
    return { index: 0, canceled: false };
  }
}

function createProxy(): ActionSheetPlugin {
  const web = new ActionSheetWeb();
  return new Proxy(web, {
    get(target, prop, receiver) {
      if (typeof prop === "string") {
        const cap = (globalThis as Record<string, unknown>)["Capacitor"] as { Plugins?: Record<string, Record<string, unknown>> } | undefined;
        const native = cap?.Plugins?.["ActionSheet"];
        if (native && typeof native === "object" && Object.prototype.hasOwnProperty.call(native, prop) && typeof native[prop] === "function") {
          return (...args: unknown[]) => Reflect.apply(native[prop] as (...a: unknown[]) => unknown, native, args);
        }
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === "function" ? val.bind(target) : val;
    },
  });
}

export const ActionSheet: ActionSheetPlugin = createProxy();
