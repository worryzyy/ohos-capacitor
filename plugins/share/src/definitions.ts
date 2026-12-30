export interface ShareOptions {
  /** Title for the shared content */
  title?: string;
  /** Text message to share */
  text?: string;
  /** URL (http/https or local file URI) to share */
  url?: string;
  /** Array of local file paths or file:// URIs to share via HarmonyOS Share Kit */
  files?: string[];
  /** Title for the share dialog */
  dialogTitle?: string;
}

export interface ShareResult {
  activityType?: string;
}

export interface CanShareResult {
  value: boolean;
}

export interface SharePlugin {
  /** Check if native sharing is supported on this device. */
  canShare(): Promise<CanShareResult>;
  /** Show the native HarmonyOS Share Kit sheet to share text, URLs, or multiple local files. */
  share(options: ShareOptions): Promise<ShareResult>;
}
