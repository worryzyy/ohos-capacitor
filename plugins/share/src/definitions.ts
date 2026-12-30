export interface ShareOptions { title?: string; text?: string; url?: string; dialogTitle?: string; }
export interface ShareResult { activityType?: string; }
export interface CanShareResult { value: boolean; }
export interface SharePlugin {
  canShare(): Promise<CanShareResult>;
  share(options: ShareOptions): Promise<ShareResult>;
}
