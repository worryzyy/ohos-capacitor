import type { CanShareResult, ShareOptions, SharePlugin, ShareResult } from "./definitions.js";

export class ShareWeb implements SharePlugin {
  async canShare(): Promise<CanShareResult> {
    return { value: typeof navigator !== "undefined" && typeof navigator.share === "function" };
  }
  async share(options: ShareOptions): Promise<ShareResult> {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share({ title: options.title, text: options.text, url: options.url });
      return { activityType: "web.share" };
    }
    return { activityType: "web.fallback" };
  }
}
