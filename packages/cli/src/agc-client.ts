import crypto from "node:crypto";
import fs from "node:fs";

export const DEFAULT_AGC_BASE_URL = "https://connect-api.cloud.huawei.com";
export const DEFAULT_AGC_OAUTH_TOKEN_URL = "https://oauth-login.cloud.huawei.com/oauth2/v3/token";

export interface AgcServiceAccountCredentials {
  key_id: string;
  sub_account: string;
  private_key: string;
  token_uri?: string;
}

export interface AgcClientAuthOptions {
  /** Path to Huawei AGC Service Account private.json file */
  credentialsPath?: string;
  /** Pre-loaded Service Account JSON object */
  serviceAccount?: AgcServiceAccountCredentials;
  /** AGC API Client ID (OAuth2 client_credentials mode) */
  clientId?: string;
  /** AGC API Client Secret (OAuth2 client_credentials mode) */
  clientSecret?: string;
  /** Base URL override (default: https://connect-api.cloud.huawei.com) */
  baseUrl?: string;
  /** JWT signing algorithm for Service Account mode (default: PS256) */
  jwtAlg?: "PS256" | "RS256";
  /** Custom fetch implementation (primarily for deterministic testing) */
  fetchFn?: typeof fetch;
}

export interface AgcDeviceRecord {
  deviceId: string;
  deviceName?: string;
  udid: string;
  deviceType?: number;
}

export interface AgcCertResult {
  certId: string;
  certName: string;
  certType: number;
  downloadUrl?: string;
  certContent?: string;
}

export interface AgcProfileResult {
  provisionId: string;
  provisionName: string;
  provisionType: number;
  downloadUrl?: string;
  profileContent?: string;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/**
 * Signs a Huawei AppGallery Connect Service Account JWT using Node.js native `node:crypto`
 * (zero external JWT dependencies; supports official PS256 and RS256).
 */
export function createAgcServiceAccountJwt(
  creds: AgcServiceAccountCredentials,
  options: { alg?: "PS256" | "RS256"; audience?: string; ttlSeconds?: number; nowSec?: number } = {},
): string {
  if (!creds.key_id?.trim() || !creds.sub_account?.trim() || !creds.private_key?.trim()) {
    throw new Error(
      "Invalid AGC Service Account credentials: expected key_id, sub_account, and private_key.",
    );
  }
  const alg = options.alg ?? "PS256";
  const aud = options.audience ?? creds.token_uri ?? DEFAULT_AGC_OAUTH_TOKEN_URL;
  const now = options.nowSec ?? Math.floor(Date.now() / 1000);
  const ttl = options.ttlSeconds ?? 3600;

  const header = { kid: creds.key_id.trim(), typ: "JWT", alg };
  const payload = {
    aud,
    iss: creds.sub_account.trim(),
    iat: now,
    exp: now + ttl,
  };
  const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;

  const signature =
    alg === "PS256"
      ? crypto.sign("sha256", Buffer.from(signingInput, "utf8"), {
          key: creds.private_key,
          padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
          saltLength: 32,
        })
      : crypto.sign("sha256", Buffer.from(signingInput, "utf8"), creds.private_key);

  return `${signingInput}.${base64UrlEncode(signature)}`;
}

export function loadAgcServiceAccountFile(filePath: string): AgcServiceAccountCredentials {
  if (!fs.existsSync(filePath)) {
    throw new Error(`AGC Service Account credentials file not found: ${filePath}`);
  }
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as Record<string, unknown>;
  const key_id = String(parsed["key_id"] ?? "").trim();
  const sub_account = String(parsed["sub_account"] ?? "").trim();
  const private_key = String(parsed["private_key"] ?? "").trim();
  const token_uri = typeof parsed["token_uri"] === "string" ? parsed["token_uri"].trim() : undefined;
  if (!key_id || !sub_account || !private_key) {
    throw new Error(
      `Malformed AGC Service Account JSON (${filePath}): missing key_id, sub_account, or private_key.`,
    );
  }
  return { key_id, sub_account, private_key, token_uri };
}

function assertAgcRetOk(body: Record<string, unknown>, context: string): void {
  const ret = body["ret"] as Record<string, unknown> | undefined;
  if (ret && typeof ret["code"] === "number" && ret["code"] !== 0) {
    const msg = typeof ret["msg"] === "string" ? ret["msg"] : JSON.stringify(ret);
    throw new Error(`AGC API ${context} failed (code=${ret["code"]}): ${msg}`);
  }
}

/**
 * Official Huawei AppGallery Connect Connect/Provisioning REST API client.
 *
 * Implements the documented server-to-server signing lifecycle:
 * 1. Auth: OAuth2 `client_credentials` (`/api/oauth2/v1/token`) or Service Account JWT (`PS256`/`RS256`)
 * 2. App ID resolution: `GET /api/publish/v2/appid-list`
 * 3. Debug device management: `GET/POST /api/publish/v2/device`
 * 4. Certificate request: `POST /api/publish/v3/cert`
 * 5. Provisioning profile (`.p7b`) request & update: `POST/PUT /api/publish/v3/provision`
 */
export class AgcProvisioningClient {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;
  private readonly opts: AgcClientAuthOptions;
  private accessToken?: string;
  private activeClientId?: string;

  constructor(options: AgcClientAuthOptions) {
    this.opts = options;
    this.baseUrl = (options.baseUrl ?? DEFAULT_AGC_BASE_URL).replace(/\/+$/g, "");
    this.fetchFn = options.fetchFn ?? globalThis.fetch;
    if (typeof this.fetchFn !== "function") {
      throw new Error("Global fetch API is unavailable; Node.js >= 22 is required.");
    }
  }

  async authenticate(): Promise<string> {
    if (this.accessToken) {
      return this.accessToken;
    }

    const sa =
      this.opts.serviceAccount ??
      (this.opts.credentialsPath ? loadAgcServiceAccountFile(this.opts.credentialsPath) : undefined);

    if (sa) {
      const tokenUrl = sa.token_uri || DEFAULT_AGC_OAUTH_TOKEN_URL;
      const jwt = createAgcServiceAccountJwt(sa, {
        alg: this.opts.jwtAlg ?? "PS256",
        audience: tokenUrl,
      });
      const form = new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: jwt,
      });
      const resp = await this.fetchFn(tokenUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => "");
        throw new Error(`AGC Service Account token request failed (HTTP ${resp.status}): ${errText}`);
      }
      const data = (await resp.json()) as Record<string, unknown>;
      const tok = typeof data["access_token"] === "string" ? data["access_token"] : "";
      if (!tok) {
        throw new Error(`AGC Service Account token response missing access_token: ${JSON.stringify(data)}`);
      }
      this.accessToken = tok;
      this.activeClientId = sa.sub_account;
      return tok;
    }

    const clientId = this.opts.clientId?.trim();
    const clientSecret = this.opts.clientSecret?.trim();
    if (!clientId || !clientSecret) {
      throw new Error(
        "Missing Huawei AGC API credentials. Provide --agc-credentials <private.json> (or OHOS_AGC_CREDENTIALS) " +
          "OR --agc-client-id + --agc-client-secret (or OHOS_AGC_CLIENT_ID + OHOS_AGC_CLIENT_SECRET).",
      );
    }

    const resp = await this.fetchFn(`${this.baseUrl}/api/oauth2/v1/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "client_credentials",
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      throw new Error(`AGC OAuth2 token request failed (HTTP ${resp.status}): ${errText}`);
    }
    const data = (await resp.json()) as Record<string, unknown>;
    const tok = typeof data["access_token"] === "string" ? data["access_token"] : "";
    if (!tok) {
      throw new Error(`AGC OAuth2 token response missing access_token: ${JSON.stringify(data)}`);
    }
    this.accessToken = tok;
    this.activeClientId = clientId;
    return tok;
  }

  private async requestJson(
    method: "GET" | "POST" | "PUT",
    apiPath: string,
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const token = await this.authenticate();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
    if (this.activeClientId) {
      headers["client_id"] = this.activeClientId;
    }
    const resp = await this.fetchFn(`${this.baseUrl}${apiPath}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      throw new Error(`AGC ${method} ${apiPath} failed (HTTP ${resp.status}): ${errText}`);
    }
    const json = (await resp.json()) as Record<string, unknown>;
    assertAgcRetOk(json, `${method} ${apiPath}`);
    return json;
  }

  async lookupAppId(bundleName: string): Promise<string> {
    const q = encodeURIComponent(bundleName);
    const data = await this.requestJson("GET", `/api/publish/v2/appid-list?packageName=${q}`);
    const list = Array.isArray(data["appids"]) ? (data["appids"] as Array<Record<string, unknown>>) : [];
    const match = list.find((a) => a["key"] === bundleName || a["packageName"] === bundleName) ?? list[0];
    const appId = typeof match?.["value"] === "string"
      ? match["value"]
      : typeof match?.["appId"] === "string"
        ? match["appId"]
        : "";
    if (!appId) {
      throw new Error(
        `No AGC App ID found for package "${bundleName}". Create the HarmonyOS app in AppGallery Connect Console first or pass --app-id <id>.`,
      );
    }
    return appId;
  }

  async listDevices(): Promise<AgcDeviceRecord[]> {
    const data = await this.requestJson("GET", "/api/publish/v2/device");
    const rawList = Array.isArray(data["deviceList"])
      ? (data["deviceList"] as Array<Record<string, unknown>>)
      : Array.isArray(data["devices"])
        ? (data["devices"] as Array<Record<string, unknown>>)
        : [];
    return rawList
      .map((d): AgcDeviceRecord => ({
        deviceId: String(d["deviceId"] ?? d["id"] ?? d["uuid"] ?? ""),
        deviceName: typeof d["deviceName"] === "string" ? d["deviceName"] : undefined,
        udid: String(d["udid"] ?? "").toUpperCase(),
        deviceType: typeof d["deviceType"] === "number" ? d["deviceType"] : undefined,
      }))
      .filter((d) => d.udid.length > 0);
  }

  async ensureDeviceRegistered(
    udid: string,
    deviceName: string,
    deviceType: number = 4,
  ): Promise<AgcDeviceRecord> {
    const normUdid = udid.trim().toUpperCase();
    const existing = (await this.listDevices()).find((d) => d.udid === normUdid);
    if (existing && existing.deviceId) {
      return existing;
    }

    const added = await this.requestJson("POST", "/api/publish/v2/device", {
      deviceList: [{ deviceName: deviceName.slice(0, 100), udid: normUdid, deviceType }],
    });
    const returnedList = Array.isArray(added["deviceList"])
      ? (added["deviceList"] as Array<Record<string, unknown>>)
      : Array.isArray(added["successList"])
        ? (added["successList"] as Array<Record<string, unknown>>)
        : [];
    const created = returnedList.find((d) => String(d["udid"] ?? "").toUpperCase() === normUdid) ?? returnedList[0];
    if (created) {
      const id = String(created["deviceId"] ?? created["id"] ?? created["uuid"] ?? "");
      if (id) {
        return { deviceId: id, deviceName, udid: normUdid, deviceType };
      }
    }
    const refreshed = (await this.listDevices()).find((d) => d.udid === normUdid);
    if (refreshed && refreshed.deviceId) {
      return refreshed;
    }
    throw new Error(`Registered device UDID ${normUdid} in AGC, but could not resolve its deviceId.`);
  }

  async requestCertificate(
    csrPem: string,
    certName: string,
    certType: 1 | 2 = 1,
  ): Promise<AgcCertResult> {
    const data = await this.requestJson("POST", "/api/publish/v3/cert", {
      csr: csrPem,
      certName,
      certType,
    });
    const info = (data["certInfo"] ?? data) as Record<string, unknown>;
    const certId = String(info["id"] ?? info["certId"] ?? "");
    if (!certId) {
      throw new Error(`AGC POST /api/publish/v3/cert response missing cert id: ${JSON.stringify(data)}`);
    }
    return {
      certId,
      certName: typeof info["certName"] === "string" ? info["certName"] : certName,
      certType: typeof info["certType"] === "number" ? info["certType"] : certType,
      downloadUrl:
        typeof info["certDownloadUrl"] === "string"
          ? info["certDownloadUrl"]
          : typeof info["certObjectUrl"] === "string"
            ? info["certObjectUrl"]
            : undefined,
      certContent: typeof info["certContent"] === "string" ? info["certContent"] : undefined,
    };
  }

  async requestProfile(params: {
    appId: string;
    certId: string;
    provisionName: string;
    provisionType: 1 | 2;
    deviceIdList?: string[];
  }): Promise<AgcProfileResult> {
    const payload: Record<string, unknown> = {
      appId: params.appId,
      certId: params.certId,
      provisionName: params.provisionName,
      provisionType: params.provisionType,
    };
    if (params.deviceIdList && params.deviceIdList.length > 0) {
      payload["deviceIdList"] = params.deviceIdList;
    }
    const data = await this.requestJson("POST", "/api/publish/v3/provision", payload);
    const info = (data["provisionInfo"] ?? data["profileInfo"] ?? data) as Record<string, unknown>;
    const provisionId = String(info["id"] ?? info["provisionId"] ?? info["profileId"] ?? "");
    if (!provisionId) {
      throw new Error(`AGC POST /api/publish/v3/provision response missing provisionId: ${JSON.stringify(data)}`);
    }
    return {
      provisionId,
      provisionName: typeof info["provisionName"] === "string" ? info["provisionName"] : params.provisionName,
      provisionType: typeof info["provisionType"] === "number" ? info["provisionType"] : params.provisionType,
      downloadUrl:
        typeof info["provisionDownloadUrl"] === "string"
          ? info["provisionDownloadUrl"]
          : typeof info["profileDownloadUrl"] === "string"
            ? info["profileDownloadUrl"]
            : typeof info["url"] === "string"
              ? info["url"]
              : undefined,
      profileContent:
        typeof info["profileContent"] === "string"
          ? info["profileContent"]
          : typeof info["provisionContent"] === "string"
            ? info["provisionContent"]
            : undefined,
    };
  }

  async downloadFile(url: string): Promise<Buffer> {
    const token = await this.authenticate();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };
    if (this.activeClientId) {
      headers["client_id"] = this.activeClientId;
    }
    const resp = await this.fetchFn(url, { method: "GET", headers });
    if (!resp.ok) {
      throw new Error(`AGC asset download failed (HTTP ${resp.status}) for ${url}`);
    }
    return Buffer.from(await resp.arrayBuffer());
  }
}
