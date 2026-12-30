export enum ImpactStyle { Heavy = "HEAVY", Medium = "MEDIUM", Light = "LIGHT" }
export enum NotificationType { Success = "SUCCESS", Warning = "WARNING", Error = "ERROR" }
export interface ImpactOptions { style: ImpactStyle | string; }
export interface NotificationOptions { type: NotificationType | string; }
export interface VibrateOptions { duration?: number; }
export interface HapticsPlugin {
  impact(options?: ImpactOptions): Promise<void>;
  notification(options?: NotificationOptions): Promise<void>;
  vibrate(options?: VibrateOptions): Promise<void>;
  selectionStart(): Promise<void>;
  selectionChanged(): Promise<void>;
  selectionEnd(): Promise<void>;
}
