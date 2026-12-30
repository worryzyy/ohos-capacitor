import { hilog } from '@kit.PerformanceAnalysisKit';

const LOG_DOMAIN: number = 0xCA90;
const LOG_TAG: string = 'OhosCapacitor';

export class Logger {
  private static debugEnabled: boolean = true;

  static setDebugEnabled(enabled: boolean): void {
    Logger.debugEnabled = enabled;
  }

  static debug(scope: string, message: string): void {
    if (!Logger.debugEnabled) {
      return;
    }
    hilog.debug(LOG_DOMAIN, LOG_TAG, '[%{public}s] %{public}s', scope, message);
  }

  static info(scope: string, message: string): void {
    hilog.info(LOG_DOMAIN, LOG_TAG, '[%{public}s] %{public}s', scope, message);
  }

  static warn(scope: string, message: string): void {
    hilog.warn(LOG_DOMAIN, LOG_TAG, '[%{public}s] %{public}s', scope, message);
  }

  static error(scope: string, message: string): void {
    hilog.error(LOG_DOMAIN, LOG_TAG, '[%{public}s] %{public}s', scope, message);
  }
}
