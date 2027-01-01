/**
 * Strict Capacitor 8 security policy utilities:
 * - Main-frame authorized origin checks (never grants bridge access to arbitrary http allowNavigation)
 * - Canonical URL origin parsing (normalizes default :80/:443 ports, rejects userinfo)
 * - Scheme-restricted allowNavigation (http/https only)
 * - Path normalization & directory traversal guards for rawfile and `/_capacitor_file_/`
 */

export interface ParsedUrl {
  scheme: string;
  host: string;
  port: string;
  origin: string;
  pathname: string;
  search: string;
}

export class SecurityPolicy {
  private readonly authorizedOrigins: Set<string> = new Set<string>();
  private readonly allowNavigationPatterns: Array<string> = [];
  private readonly localOrigin: string;
  private readonly localScheme: string;

  constructor(localScheme: string, localHost: string, serverUrl: string = '', allowNavigation: Array<string> = []) {
    this.localScheme = localScheme.toLowerCase();
    const normHost: string = localHost.toLowerCase();
    this.localOrigin = `${this.localScheme}://${normHost}`;
    this.authorizedOrigins.add(this.localOrigin);

    if (serverUrl.length > 0) {
      const parsed: ParsedUrl | null = SecurityPolicy.parseUrl(serverUrl);
      if (parsed !== null) {
        this.authorizedOrigins.add(parsed.origin);
      }
    }

    for (let i = 0; i < allowNavigation.length; i++) {
      const pattern: string = allowNavigation[i].trim().toLowerCase();
      if (pattern.length > 0) {
        this.allowNavigationPatterns.push(pattern);
      }
    }
  }

  getAuthorizedOrigins(): Array<string> {
    const out: Array<string> = [];
    this.authorizedOrigins.forEach((o: string) => {
      out.push(o);
    });
    return out;
  }

  getLocalScheme(): string {
    return this.localScheme;
  }

  getLocalOrigin(): string {
    return this.localOrigin;
  }

  /**
   * Capacitor 8 strict rule:
   * Only the local app origin (e.g. `capacitor://localhost`) and an explicitly configured `server.url`
   * origin may access the native bridge. `allowNavigation` hosts do NOT implicitly receive bridge access.
   */
  isAuthorizedBridgeOrigin(urlStr: string): boolean {
    const parsed: ParsedUrl | null = SecurityPolicy.parseUrl(urlStr);
    if (parsed === null) {
      return false;
    }
    return this.authorizedOrigins.has(parsed.origin);
  }

  /**
   * Returns the canonical origin string if the URL is authorized for bridge port binding, else null.
   */
  getAuthorizedOrigin(urlStr: string): string | null {
    const parsed: ParsedUrl | null = SecurityPolicy.parseUrl(urlStr);
    if (parsed === null) {
      return null;
    }
    return this.authorizedOrigins.has(parsed.origin) ? parsed.origin : null;
  }

  /**
   * Checks whether a navigation target is allowed to stay inside the WebView.
   * `allowNavigation` host patterns ONLY apply to `http` and `https` schemes.
   */
  isNavigationAllowed(urlStr: string): boolean {
    const parsed: ParsedUrl | null = SecurityPolicy.parseUrl(urlStr);
    if (parsed === null) {
      return false;
    }
    if (this.authorizedOrigins.has(parsed.origin)) {
      return true;
    }
    if (parsed.scheme !== 'http' && parsed.scheme !== 'https') {
      return false;
    }
    for (let i = 0; i < this.allowNavigationPatterns.length; i++) {
      if (SecurityPolicy.matchesHostPattern(parsed.host, this.allowNavigationPatterns[i])) {
        return true;
      }
    }
    return false;
  }

  /**
   * Strict canonical origin match for local asset requests (rejects non-default ports like `:1234`).
   */
  isLocalAssetRequest(urlStr: string): boolean {
    const parsed: ParsedUrl | null = SecurityPolicy.parseUrl(urlStr);
    if (parsed === null) {
      return false;
    }
    return parsed.origin === this.localOrigin;
  }

  /**
   * Checks whether a request uses the bound local custom scheme (even if host/port is unauthorized).
   */
  usesLocalScheme(urlStr: string): boolean {
    const parsed: ParsedUrl | null = SecurityPolicy.parseUrl(urlStr);
    if (parsed === null) {
      return false;
    }
    return parsed.scheme === this.localScheme;
  }

  static matchesHostPattern(host: string, pattern: string): boolean {
    const normHost: string = host.toLowerCase();
    const normPat: string = pattern.toLowerCase();
    if (normPat === '*') {
      return true;
    }
    if (normPat.startsWith('*.')) {
      const suffix: string = normPat.substring(1); // ".example.com"
      return normHost.endsWith(suffix) && normHost.length > suffix.length;
    }
    return normHost === normPat;
  }

  /**
   * Deterministic RFC-3986 subset parser normalizing default `:80` (http) and `:443` (https) ports.
   */
  static parseUrl(raw: string): ParsedUrl | null {
    if (!raw || raw.length === 0) {
      return null;
    }
    const schemeSep: number = raw.indexOf('://');
    if (schemeSep <= 0) {
      return null;
    }
    const scheme: string = raw.substring(0, schemeSep).toLowerCase();
    if (!/^[a-z][a-z0-9+.-]*$/.test(scheme)) {
      return null;
    }
    const afterScheme: string = raw.substring(schemeSep + 3);
    let authorityEnd: number = afterScheme.length;
    const slashIdx: number = afterScheme.indexOf('/');
    const queryIdx: number = afterScheme.indexOf('?');
    const hashIdx: number = afterScheme.indexOf('#');
    if (slashIdx >= 0 && slashIdx < authorityEnd) {
      authorityEnd = slashIdx;
    }
    if (queryIdx >= 0 && queryIdx < authorityEnd) {
      authorityEnd = queryIdx;
    }
    if (hashIdx >= 0 && hashIdx < authorityEnd) {
      authorityEnd = hashIdx;
    }

    const authority: string = afterScheme.substring(0, authorityEnd);
    if (authority.length === 0 || authority.includes('@')) {
      return null;
    }

    let host: string = authority;
    let port: string = '';
    const colonIdx: number = authority.lastIndexOf(':');
    if (colonIdx > 0 && !authority.endsWith(']')) {
      const maybePort: string = authority.substring(colonIdx + 1);
      if (/^\d+$/.test(maybePort)) {
        host = authority.substring(0, colonIdx);
        port = maybePort;
      }
    }
    host = host.toLowerCase();
    if (host.length === 0) {
      return null;
    }

    // Normalize default ports for http/https so implicit and explicit origins match identically
    if ((scheme === 'http' && port === '80') || (scheme === 'https' && port === '443')) {
      port = '';
    }

    const restNoHash: string = hashIdx >= 0
      ? afterScheme.substring(authorityEnd, hashIdx)
      : afterScheme.substring(authorityEnd);
    const qPos: number = restNoHash.indexOf('?');
    const pathname: string = qPos >= 0 ? (restNoHash.substring(0, qPos) || '/') : (restNoHash || '/');
    const search: string = qPos >= 0 ? restNoHash.substring(qPos) : '';
    const origin: string = port.length > 0 ? `${scheme}://${host}:${port}` : `${scheme}://${host}`;

    return {
      scheme,
      host,
      port,
      origin,
      pathname,
      search
    };
  }

  /**
   * Normalizes a relative asset path under `public/` and blocks null bytes, backslashes, and `..` escapes.
   */
  static sanitizeRelativePath(rawPathname: string): string | null {
    if (rawPathname.includes('\0')) {
      return null;
    }
    let decoded: string = rawPathname;
    try {
      decoded = decodeURIComponent(rawPathname);
    } catch {
      return null;
    }
    if (decoded.includes('\0') || decoded.includes('\\')) {
      return null;
    }

    const rawSegments: Array<string> = decoded.split('/');
    const stack: Array<string> = [];
    for (let i = 0; i < rawSegments.length; i++) {
      const seg: string = rawSegments[i];
      if (seg.length === 0 || seg === '.') {
        continue;
      }
      if (seg === '..') {
        return null;
      }
      stack.push(seg);
    }
    return stack.join('/');
  }

  /**
   * Checks whether an already-normalized absolute path resides strictly inside one of `allowedRoots`.
   */
  static isWithinAllowedRoots(normalizedAbsPath: string, allowedRoots: Array<string>): boolean {
    for (let i = 0; i < allowedRoots.length; i++) {
      const root: string = allowedRoots[i].replace(/\/+$/, '');
      if (root.length === 0) {
        continue;
      }
      if (normalizedAbsPath === root || normalizedAbsPath.startsWith(`${root}/`)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Normalizes a HarmonyOS/standard `file://` URI (including percent-encoded
   * `file://<bundleName>/data/storage/...` returned by `@kit.CoreFileKit` `fileUri.getUriFromPath()`)
   * to a decoded plain filesystem path `/data/storage/...`.
   */
  static fileUriToPath(rawUriOrPath: string): string {
    if (!rawUriOrPath || !rawUriOrPath.startsWith('file://')) {
      return rawUriOrPath;
    }
    const afterScheme: string = rawUriOrPath.substring('file://'.length);
    let extracted: string = afterScheme;
    if (afterScheme.startsWith('/')) {
      // Standard file:///path -> /path (collapse leading extra slashes to single /)
      let idx: number = 0;
      while (idx < afterScheme.length && afterScheme.charAt(idx) === '/') {
        idx += 1;
      }
      extracted = '/' + afterScheme.substring(idx);
    } else {
      // HarmonyOS bundle-scoped URI: file://<bundleName>/data/storage/... -> /data/storage/...
      const firstSlash: number = afterScheme.indexOf('/');
      if (firstSlash >= 0) {
        extracted = afterScheme.substring(firstSlash);
      }
    }
    try {
      return decodeURIComponent(extracted);
    } catch {
      return extracted;
    }
  }

  /**
   * Percent-encodes each path segment of a plain filesystem path for safe embedding in a URL pathname
   * (handles Chinese characters, spaces, `%`, `#`, `?` without double-encoding slashes).
   */
  static encodePathForUrl(plainPath: string): string {
    const normalized: string = plainPath.startsWith('/') ? plainPath : `/${plainPath}`;
    const parts: Array<string> = normalized.split('/');
    const encoded: Array<string> = [];
    for (let i = 0; i < parts.length; i++) {
      encoded.push(encodeURIComponent(parts[i]));
    }
    return encoded.join('/');
  }

  /**
   * Validates that an absolute sandbox file path resides inside one of the allowed root directories.
   * Set `decodeUri = false` when passing an already-decoded filesystem path (prevents double-decoding
   * literal `%` characters in filenames such as `100% 测试.txt`).
   */
  static resolveAllowedSandboxPath(
    rawPath: string,
    allowedRoots: Array<string>,
    decodeUri: boolean = true
  ): string | null {
    if (!rawPath || rawPath.includes('\0') || rawPath.includes('\\')) {
      return null;
    }
    let decoded: string = rawPath;
    if (decodeUri) {
      try {
        decoded = decodeURIComponent(rawPath);
      } catch {
        return null;
      }
    }
    if (decoded.includes('\0') || decoded.includes('\\')) {
      return null;
    }

    const parts: Array<string> = decoded.split('/');
    const normalized: Array<string> = [];
    for (let i = 0; i < parts.length; i++) {
      const seg: string = parts[i];
      if (seg.length === 0 || seg === '.') {
        continue;
      }
      if (seg === '..') {
        return null;
      }
      normalized.push(seg);
    }
    const candidate: string = '/' + normalized.join('/');
    return SecurityPolicy.isWithinAllowedRoots(candidate, allowedRoots) ? candidate : null;
  }
}
