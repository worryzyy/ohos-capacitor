import { util } from '@kit.ArkTS';
import { webview } from '@kit.ArkWeb';
import { deviceInfo } from '@kit.BasicServicesKit';
import { http } from '@kit.NetworkKit';
import { rcp } from '@kit.RemoteCommunicationKit';
import { PluginHeader } from '../bridge/BridgeProtocol';
import { PluginCall } from '../bridge/PluginCall';
import { ErrorUtils } from '../core/ErrorUtils';
import { Logger } from '../core/Logger';
import { ParsedUrl, SecurityPolicy } from '../core/SecurityPolicy';
import { CapacitorPlugin } from '../plugin/CapacitorPlugin';

const DEFAULT_TIMEOUT_MS: number = 60000;
const DEFAULT_MAX_LIMIT_BYTES: number = 100 * 1024 * 1024; // 100 MB (overrides HarmonyOS 5 MB default)

/**
 * Built-in Capacitor 8 `CapacitorHttp` plugin backed by `@kit.NetworkKit` (`http`).
 * - Pure ArkTS, zero C++/OpenSSL wrapper
 * - Restricts target URLs strictly to `http://` and `https://`
 * - Enforces `config.cleartext` for `http://` (exempts authorized `server.url` dev origin)
 * - Blocks SSRF to cloud metadata / link-local / unspecified addresses
 * - Redacts query parameters from HiLog error logs
 * - Always calls `client.destroy()` in `finally`
 */
export class CapacitorHttpPlugin extends CapacitorPlugin {
  getPluginHeader(): PluginHeader {
    return {
      name: 'CapacitorHttp',
      methods: [
        { name: 'request', rtype: 'promise' },
        { name: 'get', rtype: 'promise' },
        { name: 'post', rtype: 'promise' },
        { name: 'put', rtype: 'promise' },
        { name: 'patch', rtype: 'promise' },
        { name: 'delete', rtype: 'promise' },
        { name: 'head', rtype: 'promise' }
      ]
    };
  }

  protected invokePluginMethod(methodName: string, call: PluginCall): Promise<void> {
    if (methodName === 'request') {
      const m: string = (call.getString('method', 'GET') ?? 'GET').toUpperCase();
      return this.executeRequest(call, m);
    }
    return this.executeRequest(call, methodName.toUpperCase());
  }

  private isUrlPermitted(parsed: ParsedUrl): string | null {
    if (parsed.scheme !== 'http' && parsed.scheme !== 'https') {
      return 'Unsupported URL scheme for CapacitorHttp';
    }
    if (CapacitorHttpPlugin.isBlockedMetadataOrUnspecifiedHost(parsed.host)) {
      return 'Target host is blocked by SSRF policy';
    }
    if (parsed.scheme === 'http') {
      const cleartextAllowed: boolean = this.bridge === null
        ? true
        : (this.bridge.config.cleartext || this.bridge.policy.isAuthorizedBridgeOrigin(parsed.origin));
      if (!cleartextAllowed) {
        return 'Cleartext HTTP traffic is disabled (enable server.cleartext or use HTTPS)';
      }
    }
    return null;
  }

  private async executeRequest(call: PluginCall, methodStr: string): Promise<void> {
    const rawUrl: string | undefined = call.getString('url');
    if (rawUrl === undefined || rawUrl.length === 0) {
      call.reject('Missing required "url" parameter', 'INVALID_ARGUMENT');
      return;
    }

    const parsed: ParsedUrl | null = SecurityPolicy.parseUrl(rawUrl);
    if (parsed === null) {
      call.reject('Malformed URL for CapacitorHttp', 'INVALID_URL');
      return;
    }
    const blockReason: string | null = this.isUrlPermitted(parsed);
    if (blockReason !== null) {
      call.reject(blockReason, 'INVALID_URL');
      return;
    }

    const shouldEncode: boolean = call.getBoolean('shouldEncodeUrlParams', true) !== false;
    const paramsObj: Record<string, Object> | undefined = call.getObject('params');
    const finalUrl: string = CapacitorHttpPlugin.appendQueryParams(rawUrl, paramsObj, shouldEncode);
    const safeLogTarget: string = `${parsed.origin}${parsed.pathname}`;

    const headers: Record<string, string> = {};
    const rawHeaders: Record<string, Object> | undefined = call.getObject('headers');
    let hasCookieHeader: boolean = false;
    if (rawHeaders !== undefined) {
      const hKeys: Array<string> = Object.keys(rawHeaders);
      for (let i = 0; i < hKeys.length; i++) {
        const k: string = hKeys[i];
        const v: Object | undefined = rawHeaders[k];
        if (v !== undefined && v !== null) {
          const sv: string = String(v);
          if (k.includes('\r') || k.includes('\n') || sv.includes('\r') || sv.includes('\n')) {
            continue;
          }
          headers[k] = sv;
          if (k.toLowerCase() === 'cookie') {
            hasCookieHeader = true;
          }
        }
      }
    }

    if (!hasCookieHeader) {
      try {
        const webCookies: string = webview.WebCookieManager.fetchCookieSync(finalUrl);
        if (webCookies && webCookies.length > 0) {
          headers['Cookie'] = webCookies;
        }
      } catch {
        // ignore if WebCookieManager is unavailable
      }
    }

    const responseType: string = (call.getString('responseType', 'json') ?? 'json').toLowerCase();
    const expectBinary: boolean = responseType === 'arraybuffer' || responseType === 'blob';
    const connectTimeout: number = call.getInt('connectTimeout', DEFAULT_TIMEOUT_MS) ?? DEFAULT_TIMEOUT_MS;
    const readTimeout: number = call.getInt('readTimeout', DEFAULT_TIMEOUT_MS) ?? DEFAULT_TIMEOUT_MS;
    const maxLimit: number = call.getInt('maxLimit', DEFAULT_MAX_LIMIT_BYTES) ?? DEFAULT_MAX_LIMIT_BYTES;
    const disableRedirects: boolean = call.getBoolean('disableRedirects', false) === true;

    // `@kit.NetworkKit` http.maxRedirects=0 throws BusinessError 2300047 on 3xx instead of returning
    // statusCode + Location headers, and customMethod requires API 23+. Use HarmonyOS official
    // `@kit.RemoteCommunicationKit` (`rcp`) with `TransferConfiguration.autoRedirect: false` when needed.
    const mappedMethod: http.RequestMethod | null = CapacitorHttpPlugin.mapMethodOrNull(methodStr);
    if (disableRedirects || (mappedMethod === null && deviceInfo.sdkApiVersion < 23)) {
      return this.executeWithRcp(
        call,
        finalUrl,
        safeLogTarget,
        methodStr,
        headers,
        responseType,
        expectBinary,
        connectTimeout,
        readTimeout,
        disableRedirects
      );
    }

    const requestOptions: http.HttpRequestOptions = {
      method: mappedMethod ?? http.RequestMethod.POST,
      header: headers,
      connectTimeout,
      readTimeout,
      maxLimit,
      expectDataType: expectBinary ? http.HttpDataType.ARRAY_BUFFER : http.HttpDataType.STRING
    };
    if (mappedMethod === null) {
      requestOptions.customMethod = methodStr;
    }

    const callData: Record<string, Object> = call.getData();
    const dataType: string = (call.getString('dataType', '') ?? '').toLowerCase();
    if (Object.keys(callData).includes('data') && methodStr !== 'GET' && methodStr !== 'HEAD') {
      const bodyVal: Object = callData['data'];
      const ctVal: string = CapacitorHttpPlugin.getHeaderIgnoreCase(headers, 'content-type').toLowerCase();
      if (dataType === 'formdata' && Array.isArray(bodyVal)) {
        const formList: Array<http.MultiFormData> = [];
        const entries: Array<Record<string, Object>> = bodyVal as Array<Record<string, Object>>;
        for (let i = 0; i < entries.length; i++) {
          const item: Record<string, Object> = entries[i];
          const key: string = typeof item['key'] === 'string' ? item['key'] as string : '';
          if (key.length === 0) {
            continue;
          }
          const value: string = item['value'] !== undefined ? String(item['value']) : '';
          const type: string = typeof item['type'] === 'string' ? item['type'] as string : 'string';
          const contentType: string = typeof item['contentType'] === 'string'
            ? item['contentType'] as string
            : (type === 'base64File' ? 'application/octet-stream' : 'text/plain');
          const fileName: string | undefined = typeof item['fileName'] === 'string'
            ? item['fileName'] as string
            : undefined;
          if (type === 'base64File') {
            const helper: util.Base64Helper = new util.Base64Helper();
            const cleaned: string = value.includes(',') ? value.slice(value.indexOf(',') + 1) : value;
            const bytes: Uint8Array = helper.decodeSync(cleaned);
            formList.push({
              name: key,
              contentType,
              remoteFileName: fileName ?? 'upload.bin',
              data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
            });
          } else {
            formList.push({
              name: key,
              contentType,
              data: value
            });
          }
        }
        headers['Content-Type'] = 'multipart/form-data';
        requestOptions.multiFormDataList = formList;
      } else if (
        ctVal.includes('application/x-www-form-urlencoded') &&
        typeof bodyVal === 'object' &&
        bodyVal !== null &&
        !Array.isArray(bodyVal)
      ) {
        const rec: Record<string, Object> = bodyVal as Record<string, Object>;
        const pairs: Array<string> = [];
        const keys: Array<string> = Object.keys(rec);
        for (let i = 0; i < keys.length; i++) {
          const k: string = keys[i];
          const v: Object | undefined = rec[k];
          if (v !== undefined && v !== null) {
            pairs.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
          }
        }
        requestOptions.extraData = pairs.join('&');
      } else if (typeof bodyVal === 'string') {
        requestOptions.extraData = bodyVal;
      } else {
        requestOptions.extraData = JSON.stringify(bodyVal);
        if (!CapacitorHttpPlugin.hasHeaderIgnoreCase(headers, 'content-type')) {
          headers['Content-Type'] = 'application/json';
        }
      }
    }

    const client: http.HttpRequest = http.createHttp();
    try {
      const response: http.HttpResponse = await client.request(finalUrl, requestOptions);
      const respHeaders: Record<string, Object> = CapacitorHttpPlugin.normalizeResponseHeaders(response.header);

      CapacitorHttpPlugin.syncResponseCookies(finalUrl, response.header);

      let responseData: Object = '';
      if (expectBinary && response.result instanceof ArrayBuffer) {
        const helper: util.Base64Helper = new util.Base64Helper();
        responseData = helper.encodeToStringSync(new Uint8Array(response.result));
      } else if (typeof response.result === 'string') {
        responseData = CapacitorHttpPlugin.parseBody(response.result, responseType, respHeaders);
      } else if (response.result !== undefined && response.result !== null) {
        responseData = response.result as Object;
      }

      const payload: Record<string, Object> = {};
      payload['data'] = responseData;
      payload['status'] = response.responseCode;
      payload['headers'] = respHeaders;
      payload['url'] = finalUrl;
      call.resolve(payload);
    } catch (err) {
      // Never log raw query string (may contain tokens/API keys) to public HiLog
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.error('CapacitorHttp', `Request failed (${methodStr} ${safeLogTarget}): ${msg}`);
      call.reject(msg, 'HTTP_ERROR');
    } finally {
      try {
        client.destroy();
      } catch {
        // ignore destroy error
      }
    }
  }

  private async executeWithRcp(
    call: PluginCall,
    finalUrl: string,
    safeLogTarget: string,
    methodStr: string,
    headers: Record<string, string>,
    responseType: string,
    expectBinary: boolean,
    connectTimeout: number,
    readTimeout: number,
    disableRedirects: boolean
  ): Promise<void> {
    if (!canIUse('SystemCapability.Collaboration.RemoteCommunication')) {
      call.reject(
        disableRedirects
          ? 'disableRedirects requires SystemCapability.Collaboration.RemoteCommunication (@kit.RemoteCommunicationKit)'
          : `HTTP method "${methodStr}" requires HarmonyOS API 23+ or @kit.RemoteCommunicationKit`,
        disableRedirects ? 'UNSUPPORTED_OPTION' : 'UNSUPPORTED_METHOD'
      );
      return;
    }

    const rcpHeaders: rcp.RequestHeaders = {};
    const hKeys: Array<string> = Object.keys(headers);
    for (let i = 0; i < hKeys.length; i++) {
      rcpHeaders[hKeys[i].toLowerCase()] = headers[hKeys[i]];
    }

    let rcpContent: rcp.RequestContent | undefined = undefined;
    const callData: Record<string, Object> = call.getData();
    const dataType: string = (call.getString('dataType', '') ?? '').toLowerCase();
    if (Object.keys(callData).includes('data') && methodStr !== 'GET' && methodStr !== 'HEAD') {
      const bodyVal: Object = callData['data'];
      const ctVal: string = CapacitorHttpPlugin.getHeaderIgnoreCase(headers, 'content-type').toLowerCase();
      if (dataType === 'formdata' && Array.isArray(bodyVal)) {
        const fields: rcp.MultipartFormFields = {};
        const entries: Array<Record<string, Object>> = bodyVal as Array<Record<string, Object>>;
        for (let i = 0; i < entries.length; i++) {
          const item: Record<string, Object> = entries[i];
          const key: string = typeof item['key'] === 'string' ? item['key'] as string : '';
          if (key.length === 0) {
            continue;
          }
          const value: string = item['value'] !== undefined ? String(item['value']) : '';
          const type: string = typeof item['type'] === 'string' ? item['type'] as string : 'string';
          let fieldVal: rcp.MultipartFormFieldValue;
          if (type === 'base64File') {
            const helper: util.Base64Helper = new util.Base64Helper();
            const cleaned: string = value.includes(',') ? value.slice(value.indexOf(',') + 1) : value;
            const bytes: Uint8Array = helper.decodeSync(cleaned);
            const copyBuf: ArrayBuffer = new ArrayBuffer(bytes.byteLength);
            new Uint8Array(copyBuf).set(bytes);
            const fileVal: rcp.FormFieldFileValue = {
              contentType: typeof item['contentType'] === 'string'
                ? item['contentType'] as string
                : 'application/octet-stream',
              remoteFileName: typeof item['fileName'] === 'string' ? item['fileName'] as string : 'upload.bin',
              contentOrPath: { content: copyBuf }
            };
            fieldVal = fileVal;
          } else {
            fieldVal = value;
          }
          const existingField: rcp.MultipartFormFieldValue | Array<rcp.MultipartFormFieldValue> | undefined = fields[key];
          if (existingField === undefined) {
            fields[key] = fieldVal;
          } else if (Array.isArray(existingField)) {
            existingField.push(fieldVal);
          } else {
            fields[key] = [existingField, fieldVal];
          }
        }
        rcpContent = new rcp.MultipartForm(fields);
      } else if (
        ctVal.includes('application/x-www-form-urlencoded') &&
        typeof bodyVal === 'object' &&
        bodyVal !== null &&
        !Array.isArray(bodyVal)
      ) {
        const rec: Record<string, Object> = bodyVal as Record<string, Object>;
        const pairs: Array<string> = [];
        const keys: Array<string> = Object.keys(rec);
        for (let i = 0; i < keys.length; i++) {
          const k: string = keys[i];
          const v: Object | undefined = rec[k];
          if (v !== undefined && v !== null) {
            pairs.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
          }
        }
        rcpContent = pairs.join('&');
      } else if (typeof bodyVal === 'string') {
        rcpContent = bodyVal;
      } else {
        rcpContent = JSON.stringify(bodyVal);
        if (!CapacitorHttpPlugin.hasHeaderIgnoreCase(headers, 'content-type')) {
          rcpHeaders['content-type'] = 'application/json';
        }
      }
    }

    const sessionCfg: rcp.SessionConfiguration = {
      requestConfiguration: {
        transfer: {
          autoRedirect: !disableRedirects,
          timeout: {
            connectMs: connectTimeout,
            transferMs: readTimeout
          }
        }
      }
    };
    const session: rcp.Session = rcp.createSession(sessionCfg);
    try {
      const rcpReq: rcp.Request = new rcp.Request(finalUrl, methodStr, rcpHeaders, rcpContent);
      const response: rcp.Response = await session.fetch(rcpReq);
      const respHeaders: Record<string, Object> = CapacitorHttpPlugin.normalizeResponseHeaders(response.headers as Object);
      CapacitorHttpPlugin.syncResponseCookies(finalUrl, response.headers as Object);

      let responseData: Object = '';
      if (expectBinary) {
        if (response.body !== undefined && response.body.byteLength > 0) {
          const helper: util.Base64Helper = new util.Base64Helper();
          responseData = helper.encodeToStringSync(new Uint8Array(response.body));
        } else {
          responseData = '';
        }
      } else {
        const textBody: string = response.toString() ?? '';
        responseData = CapacitorHttpPlugin.parseBody(textBody, responseType, respHeaders);
      }

      const payload: Record<string, Object> = {};
      payload['data'] = responseData;
      payload['status'] = response.statusCode;
      payload['headers'] = respHeaders;
      payload['url'] = response.effectiveUrl !== undefined ? String(response.effectiveUrl) : finalUrl;
      call.resolve(payload);
    } catch (err) {
      const msg: string = ErrorUtils.formatError(err as Object);
      Logger.error('CapacitorHttp', `RCP request failed (${methodStr} ${safeLogTarget}): ${msg}`);
      call.reject(msg, 'HTTP_ERROR');
    } finally {
      try {
        session.close();
      } catch {
        // ignore close error
      }
    }
  }

  static isBlockedMetadataOrUnspecifiedHost(host: string): boolean {
    const h: string = host.toLowerCase().replace(/^\[|\]$/g, '');
    if (h === '0.0.0.0' || h === '::' || h === 'metadata.google.internal') {
      return true;
    }
    // Block IPv4 link-local / cloud metadata range 169.254.0.0/16 and IPv6 link-local fe80::/10
    if (h.startsWith('169.254.') || h.startsWith('fe80:')) {
      return true;
    }
    return false;
  }

  static mapMethodOrNull(method: string): http.RequestMethod | null {
    switch (method.toUpperCase()) {
      case 'GET': return http.RequestMethod.GET;
      case 'POST': return http.RequestMethod.POST;
      case 'PUT': return http.RequestMethod.PUT;
      case 'DELETE': return http.RequestMethod.DELETE;
      case 'HEAD': return http.RequestMethod.HEAD;
      case 'OPTIONS': return http.RequestMethod.OPTIONS;
      case 'TRACE': return http.RequestMethod.TRACE;
      case 'CONNECT': return http.RequestMethod.CONNECT;
      default: return null;
    }
  }

  static mapMethod(method: string): http.RequestMethod {
    return CapacitorHttpPlugin.mapMethodOrNull(method) ?? http.RequestMethod.GET;
  }

  /**
   * Appends query parameters before any `#fragment` and avoids duplicate `?`/`&` separators.
   */
  static appendQueryParams(
    baseUrl: string,
    params: Record<string, Object> | undefined,
    encode: boolean
  ): string {
    if (params === undefined) {
      return baseUrl;
    }
    const keys: Array<string> = Object.keys(params);
    if (keys.length === 0) {
      return baseUrl;
    }
    const parts: Array<string> = [];
    for (let i = 0; i < keys.length; i++) {
      const k: string = keys[i];
      const val: Object | undefined = params[k];
      if (val === undefined || val === null) {
        continue;
      }
      if (Array.isArray(val)) {
        const arr: Array<Object> = val as Array<Object>;
        for (let j = 0; j < arr.length; j++) {
          const ek: string = encode ? encodeURIComponent(k) : k;
          const ev: string = encode ? encodeURIComponent(String(arr[j])) : String(arr[j]);
          parts.push(`${ek}=${ev}`);
        }
      } else {
        const ek: string = encode ? encodeURIComponent(k) : k;
        const ev: string = encode ? encodeURIComponent(String(val)) : String(val);
        parts.push(`${ek}=${ev}`);
      }
    }
    if (parts.length === 0) {
      return baseUrl;
    }

    const hashIdx: number = baseUrl.indexOf('#');
    const withoutHash: string = hashIdx >= 0 ? baseUrl.substring(0, hashIdx) : baseUrl;
    const fragment: string = hashIdx >= 0 ? baseUrl.substring(hashIdx) : '';

    let sep: string = '?';
    if (withoutHash.includes('?')) {
      sep = (withoutHash.endsWith('?') || withoutHash.endsWith('&')) ? '' : '&';
    }
    return `${withoutHash}${sep}${parts.join('&')}${fragment}`;
  }

  private static hasHeaderIgnoreCase(headers: Record<string, string>, nameLower: string): boolean {
    return CapacitorHttpPlugin.getHeaderIgnoreCase(headers, nameLower).length > 0;
  }

  private static getHeaderIgnoreCase(headers: Record<string, string>, nameLower: string): string {
    const keys: Array<string> = Object.keys(headers);
    for (let i = 0; i < keys.length; i++) {
      if (keys[i].toLowerCase() === nameLower) {
        return headers[keys[i]];
      }
    }
    return '';
  }

  private static normalizeResponseHeaders(rawHeader: Object): Record<string, Object> {
    const out: Record<string, Object> = {};
    if (typeof rawHeader !== 'object' || rawHeader === null) {
      return out;
    }
    const rec: Record<string, Object> = rawHeader as Record<string, Object>;
    const keys: Array<string> = Object.keys(rec);
    for (let i = 0; i < keys.length; i++) {
      const k: string = keys[i];
      const v: Object | undefined = rec[k];
      if (v !== undefined) {
        out[k] = Array.isArray(v) ? (v as Array<Object>).join(', ') : String(v);
      }
    }
    return out;
  }

  private static syncResponseCookies(url: string, rawHeader: Object): void {
    if (typeof rawHeader !== 'object' || rawHeader === null) {
      return;
    }
    const rec: Record<string, Object> = rawHeader as Record<string, Object>;
    const keys: Array<string> = Object.keys(rec);
    for (let i = 0; i < keys.length; i++) {
      if (keys[i].toLowerCase() === 'set-cookie') {
        const val: Object | undefined = rec[keys[i]];
        try {
          if (Array.isArray(val)) {
            const arr: Array<Object> = val as Array<Object>;
            for (let j = 0; j < arr.length; j++) {
              webview.WebCookieManager.configCookieSync(url, String(arr[j]));
            }
          } else if (typeof val === 'string') {
            webview.WebCookieManager.configCookieSync(url, val);
          }
        } catch {
          // ignore cookie sync failures
        }
      }
    }
  }

  private static parseBody(
    text: string,
    responseType: string,
    headers: Record<string, Object>
  ): Object {
    if (responseType === 'text' || responseType === 'document') {
      return text;
    }
    let isJsonContent: boolean = responseType === 'json';
    const keys: Array<string> = Object.keys(headers);
    for (let i = 0; i < keys.length; i++) {
      if (keys[i].toLowerCase() === 'content-type') {
        const ct: string = String(headers[keys[i]]).toLowerCase();
        if (ct.includes('application/json') || ct.includes('+json')) {
          isJsonContent = true;
        }
      }
    }
    if (isJsonContent && text.trim().length > 0) {
      try {
        return JSON.parse(text) as Object;
      } catch {
        return text;
      }
    }
    return text;
  }
}
