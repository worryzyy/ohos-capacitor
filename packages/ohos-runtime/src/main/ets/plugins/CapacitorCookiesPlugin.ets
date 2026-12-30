import { webview } from '@kit.ArkWeb';
import { PluginHeader } from '../bridge/BridgeProtocol';
import { PluginCall } from '../bridge/PluginCall';
import { Logger } from '../core/Logger';
import { CapacitorPlugin } from '../plugin/CapacitorPlugin';

// RFC 6265 cookie-name token (forbids whitespace, control chars, separators including `=`, `;`, `,`)
const COOKIE_NAME_TOKEN_RE: RegExp = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

/**
 * Built-in Capacitor 8 `CapacitorCookies` plugin backed by ArkWeb `WebCookieManager`.
 * Enforces strict RFC 6265 cookie-name validation and control-character/semicolon rejection across
 * `setCookie`, `deleteCookie`, and `clearCookies`.
 */
export class CapacitorCookiesPlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'CapacitorCookies',
      methods: [
        { name: 'getCookies', rtype: 'promise' },
        { name: 'setCookie', rtype: 'promise' },
        { name: 'deleteCookie', rtype: 'promise' },
        { name: 'clearCookies', rtype: 'promise' },
        { name: 'clearAllCookies', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): void | Promise<void> {
    if (methodName === 'getCookies') {
      this.getCookies(call);
    } else if (methodName === 'setCookie') {
      return this.setCookie(call);
    } else if (methodName === 'deleteCookie') {
      return this.deleteCookie(call);
    } else if (methodName === 'clearCookies') {
      return this.clearCookies(call);
    } else if (methodName === 'clearAllCookies') {
      return this.clearAllCookies(call);
    } else {
      call.unimplemented();
    }
  }

  private resolveTargetUrl(call: PluginCall): string {
    const url: string | undefined = call.getString('url');
    if (url !== undefined && url.length > 0) {
      return url;
    }
    return this.bridge !== null ? this.bridge.config.getStartUrl() : 'capacitor://localhost';
  }

  private getCookies(call: PluginCall): void {
    const url: string = this.resolveTargetUrl(call);
    try {
      const raw: string = webview.WebCookieManager.fetchCookieSync(url);
      const parsed: Record<string, Object> = CapacitorCookiesPlugin.parseCookieHeader(raw);
      call.resolve(parsed);
    } catch (err) {
      Logger.error('CapacitorCookies', `getCookies failed: ${String(err)}`);
      call.reject(String(err), 'COOKIE_ERROR');
    }
  }

  private async setCookie(call: PluginCall): Promise<void> {
    const key: string | undefined = call.getString('key');
    const value: string | undefined = call.getString('value');
    if (key === undefined || !CapacitorCookiesPlugin.isValidCookieName(key) || value === undefined) {
      call.reject('Must provide a valid RFC 6265 "key" and "value" to setCookie', 'INVALID_ARGUMENT');
      return;
    }
    if (CapacitorCookiesPlugin.hasForbiddenAttrChars(value)) {
      call.reject('Invalid control characters or semicolon in cookie value', 'INVALID_ARGUMENT');
      return;
    }
    const url: string = this.resolveTargetUrl(call);
    const path: string = call.getString('path', '/') ?? '/';
    const expires: string = call.getString('expires', '') ?? '';
    if (CapacitorCookiesPlugin.hasForbiddenAttrChars(path) || CapacitorCookiesPlugin.hasForbiddenAttrChars(expires)) {
      call.reject('Invalid control characters or semicolon in cookie attributes', 'INVALID_ARGUMENT');
      return;
    }

    let cookieStr: string = `${key}=${value}; Path=${path}`;
    if (expires.length > 0) {
      cookieStr += `; Expires=${expires}`;
    }
    try {
      webview.WebCookieManager.configCookieSync(url, cookieStr);
      await webview.WebCookieManager.saveCookieAsync();
      call.resolve();
    } catch (err) {
      Logger.error('CapacitorCookies', `setCookie(${key}) failed: ${String(err)}`);
      call.reject(String(err), 'COOKIE_ERROR');
    }
  }

  private async deleteCookie(call: PluginCall): Promise<void> {
    const key: string | undefined = call.getString('key');
    if (key === undefined || !CapacitorCookiesPlugin.isValidCookieName(key)) {
      call.reject('Must provide a valid RFC 6265 "key" to deleteCookie', 'INVALID_ARGUMENT');
      return;
    }
    const path: string = call.getString('path', '/') ?? '/';
    if (CapacitorCookiesPlugin.hasForbiddenAttrChars(path)) {
      call.reject('Invalid control characters or semicolon in cookie path', 'INVALID_ARGUMENT');
      return;
    }
    const url: string = this.resolveTargetUrl(call);
    try {
      webview.WebCookieManager.configCookieSync(
        url,
        `${key}=; Path=${path}; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0`
      );
      await webview.WebCookieManager.saveCookieAsync();
      call.resolve();
    } catch (err) {
      call.reject(String(err), 'COOKIE_ERROR');
    }
  }

  private async clearCookies(call: PluginCall): Promise<void> {
    const url: string = this.resolveTargetUrl(call);
    try {
      const raw: string = webview.WebCookieManager.fetchCookieSync(url);
      const parsed: Record<string, Object> = CapacitorCookiesPlugin.parseCookieHeader(raw);
      const keys: Array<string> = Object.keys(parsed);
      for (let i = 0; i < keys.length; i++) {
        const k: string = keys[i];
        if (!CapacitorCookiesPlugin.isValidCookieName(k)) {
          continue;
        }
        webview.WebCookieManager.configCookieSync(
          url,
          `${k}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0`
        );
      }
      await webview.WebCookieManager.saveCookieAsync();
      call.resolve();
    } catch (err) {
      call.reject(String(err), 'COOKIE_ERROR');
    }
  }

  private async clearAllCookies(call: PluginCall): Promise<void> {
    try {
      webview.WebCookieManager.clearAllCookiesSync();
      await webview.WebCookieManager.saveCookieAsync();
      call.resolve();
    } catch (err) {
      call.reject(String(err), 'COOKIE_ERROR');
    }
  }

  static isValidCookieName(name: string): boolean {
    if (!name || name.length === 0) {
      return false;
    }
    if (name === '__proto__' || name === 'constructor' || name === 'prototype') {
      return false;
    }
    return COOKIE_NAME_TOKEN_RE.test(name);
  }

  static hasForbiddenAttrChars(str: string): boolean {
    return /[\x00-\x1f\x7f;]/.test(str);
  }

  static parseCookieHeader(raw: string): Record<string, Object> {
    const out: Record<string, Object> = {};
    if (!raw || raw.trim().length === 0) {
      return out;
    }
    const pairs: Array<string> = raw.split(';');
    for (let i = 0; i < pairs.length; i++) {
      const pair: string = pairs[i].trim();
      if (pair.length === 0) {
        continue;
      }
      const eqIdx: number = pair.indexOf('=');
      if (eqIdx <= 0) {
        continue;
      }
      const k: string = pair.substring(0, eqIdx).trim();
      const v: string = pair.substring(eqIdx + 1).trim();
      if (!CapacitorCookiesPlugin.isValidCookieName(k)) {
        continue;
      }
      out[k] = v;
    }
    return out;
  }
}
