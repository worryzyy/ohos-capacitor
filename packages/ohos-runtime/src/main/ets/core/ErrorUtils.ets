/**
 * Shared ArkTS error formatting utility.
 * Inspects HarmonyOS `BusinessError.code` BEFORE checking `err instanceof Error`,
 * because HarmonyOS `BusinessError` extends `Error` and checking `instanceof Error` first
 * would drop the numeric system error code.
 */
export class ErrorUtils {
  static formatError(err: Object): string {
    if (typeof err === 'object' && err !== null) {
      const rec: Record<string, Object> = err as Record<string, Object>;
      const code: Object | undefined = rec['code'];
      const msg: Object | undefined = rec['message'];
      if (code !== undefined && msg !== undefined) {
        return `code=${String(code)}: ${String(msg)}`;
      }
      if (code !== undefined) {
        return `code=${String(code)}`;
      }
      if (err instanceof Error) {
        return err.message;
      }
      if (msg !== undefined) {
        return String(msg);
      }
      try {
        return JSON.stringify(err);
      } catch {
        return String(err);
      }
    }
    return String(err);
  }

  static getErrorCode(err: Object): number | null {
    if (typeof err === 'object' && err !== null) {
      const rec: Record<string, Object> = err as Record<string, Object>;
      const code: Object | undefined = rec['code'];
      if (typeof code === 'number' && !isNaN(code)) {
        return code;
      }
      if (typeof code === 'string' && /^-?\d+$/.test(code.trim())) {
        return parseInt(code.trim(), 10);
      }
    }
    return null;
  }
}
