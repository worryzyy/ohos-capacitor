import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  AgcProvisioningClient,
  cmdAdd,
  cmdSign,
  createAgcServiceAccountJwt,
  readJson5File,
} from "../dist/index.js";

function makeTempProject() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ohos-cap-agc-sign-"));
  fs.writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({ name: "agc-sign-demo", version: "1.0.0" }, null, 2),
    "utf8",
  );
  fs.writeFileSync(
    path.join(root, "capacitor.config.json"),
    JSON.stringify({ appId: "com.demo.agcsign", appName: "AgcSignDemo", webDir: "dist" }),
    "utf8",
  );
  return root;
}

function readReqBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}

test("createAgcServiceAccountJwt generates cryptographically valid PS256 JWT", () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  const jwt = createAgcServiceAccountJwt({
    key_id: "kid_test_123",
    sub_account: "sub_999888",
    private_key: privateKey,
  });
  const parts = jwt.split(".");
  assert.equal(parts.length, 3);
  const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  assert.equal(header.alg, "PS256");
  assert.equal(header.kid, "kid_test_123");
  assert.equal(payload.iss, "sub_999888");
  assert.equal(payload.aud, "https://oauth-login.cloud.huawei.com/oauth2/v3/token");
  assert.equal(payload.exp - payload.iat, 3600);

  const verified = crypto.verify(
    "sha256",
    Buffer.from(`${parts[0]}.${parts[1]}`, "utf8"),
    {
      key: publicKey,
      padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
      saltLength: 32,
    },
    Buffer.from(parts[2], "base64url"),
  );
  assert.equal(verified, true);
});

test("cmdSign --agc completes full Service Account JWT + Provisioning API flow against local mock AGC server", async () => {
  const root = makeTempProject();
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const sampleUdid = "20AEC0CE954D8A74A9E7FFEFFE6B8B6E7888D4215D6D5860A2AE936406BB23F8";
  const calls = [];
  const registeredDevices = [];

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const body = await readReqBody(req);
    calls.push(`${req.method} ${url.pathname}`);

    if (req.method === "POST" && url.pathname === "/oauth2/v3/token") {
      const form = new URLSearchParams(body);
      const assertion = form.get("assertion") ?? "";
      const [h, p, s] = assertion.split(".");
      const ok = crypto.verify(
        "sha256",
        Buffer.from(`${h}.${p}`, "utf8"),
        { key: publicKey, padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 },
        Buffer.from(s, "base64url"),
      );
      if (!ok) {
        res.writeHead(401).end("invalid jwt");
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ access_token: "agc_jwt_access_tok_1" }));
      return;
    }

    if (req.headers["authorization"] !== "Bearer agc_jwt_access_tok_1") {
      res.writeHead(401).end("unauthorized");
      return;
    }

    const base = `http://127.0.0.1:${server.address().port}`;
    if (req.method === "GET" && url.pathname === "/api/publish/v2/appid-list") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ret: { code: 0, msg: "success" }, appids: [{ key: "com.demo.agcsign", value: "109876543" }] }));
      return;
    }
    if (req.method === "GET" && url.pathname === "/api/publish/v2/device") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ret: { code: 0, msg: "success" }, deviceList: registeredDevices }));
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/publish/v2/device") {
      const parsed = JSON.parse(body);
      for (const d of parsed.deviceList) {
        registeredDevices.push({ deviceId: "dev_uuid_001", ...d });
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ret: { code: 0, msg: "success" }, deviceList: registeredDevices }));
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/publish/v3/cert") {
      const parsed = JSON.parse(body);
      assert.ok(parsed.csr.includes("BEGIN CERTIFICATE REQUEST"));
      assert.equal(parsed.certType, 1);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          ret: { code: 0, msg: "success" },
          certInfo: {
            id: "cert_id_777",
            certName: parsed.certName,
            certType: 1,
            certDownloadUrl: `${base}/download/debug.cer`,
          },
        }),
      );
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/publish/v3/provision") {
      const parsed = JSON.parse(body);
      assert.equal(parsed.appId, "109876543");
      assert.equal(parsed.certId, "cert_id_777");
      assert.deepEqual(parsed.deviceIdList, ["dev_uuid_001"]);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          ret: { code: 0, msg: "success" },
          provisionInfo: {
            id: "prof_id_888",
            provisionName: parsed.provisionName,
            provisionType: 1,
            provisionDownloadUrl: `${base}/download/debug.p7b`,
          },
        }),
      );
      return;
    }
    if (req.method === "GET" && url.pathname === "/download/debug.cer") {
      res.writeHead(200).end("-----BEGIN CERTIFICATE-----\nMOCK\n-----END CERTIFICATE-----\n");
      return;
    }
    if (req.method === "GET" && url.pathname === "/download/debug.p7b") {
      res.writeHead(200).end(Buffer.from('{"version-name":"2.0.0","type":"debug"}', "utf8"));
      return;
    }
    res.writeHead(404).end("not found");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    await cmdAdd(root, { skipOhpm: true });
    // Pre-seed .p12 and .csr so this test runs cleanly on headless Linux CI without DevEco Studio
    const signDir = path.join(root, "ohos", ".signing");
    fs.mkdirSync(signDir, { recursive: true });
    const p12Path = path.join(signDir, "agc_debug.p12");
    const csrPath = path.join(signDir, "agc_debug.csr");
    fs.writeFileSync(p12Path, "MOCK_P12");
    fs.writeFileSync(csrPath, "-----BEGIN CERTIFICATE REQUEST-----\nMOCK_CSR\n-----END CERTIFICATE REQUEST-----\n");

    const saPath = path.join(root, "agc-private.json");
    fs.writeFileSync(
      saPath,
      JSON.stringify({
        key_id: "kid_001",
        sub_account: "sub_001",
        private_key: privateKey,
        token_uri: `${baseUrl}/oauth2/v3/token`,
      }),
      "utf8",
    );

    const res = await cmdSign(root, {
      agc: true,
      agcCredentials: saPath,
      agcBaseUrl: baseUrl,
      udid: sampleUdid,
      storeFile: p12Path,
      csrPath,
      keyPassword: "test_pwd",
      storePassword: "test_pwd",
    });

    assert.equal(res.mode, "agc");
    assert.equal(res.valid, true);
    assert.equal(res.signingConfigCount, 1);
    assert.ok(calls.includes("POST /oauth2/v3/token"));
    assert.ok(calls.includes("GET /api/publish/v2/appid-list"));
    assert.ok(calls.includes("POST /api/publish/v2/device"));
    assert.ok(calls.includes("POST /api/publish/v3/cert"));
    assert.ok(calls.includes("POST /api/publish/v3/provision"));

    // Verify downloaded .cer, .p7b, gitignore, credentials file, and NO plaintext password in build-profile.json5
    const checkRes = await cmdSign(root, { check: true });
    assert.equal(checkRes.valid, true);
    const bpRaw = fs.readFileSync(path.join(root, "ohos", "build-profile.json5"), "utf8");
    assert.ok(!bpRaw.includes("test_pwd"), "build-profile.json5 must not store plaintext signing password");
    const bp = readJson5File(path.join(root, "ohos", "build-profile.json5"));
    assert.equal(bp.app.signingConfigs[0].type, "HarmonyOS");
    assert.equal(bp.app.signingConfigs[0].material.keyPassword, "${OHOS_SIGN_KEY_PASSWORD}");
    assert.equal(bp.app.signingConfigs[0].material.storePassword, "${OHOS_SIGN_STORE_PASSWORD}");
    assert.ok(fs.readFileSync(path.join(root, "ohos", ".gitignore"), "utf8").includes(".signing/"));
    const credFile = path.join(signDir, "agc_debug.credentials.json");
    assert.ok(fs.existsSync(credFile));
    assert.equal(JSON.parse(fs.readFileSync(credFile, "utf8")).storePassword, "test_pwd");

    // Re-running --agc without passing --store-password must reuse saved password cleanly
    const rerunRes = await cmdSign(root, {
      agc: true,
      agcCredentials: saPath,
      agcBaseUrl: baseUrl,
      udid: sampleUdid,
      storeFile: p12Path,
      csrPath,
    });
    assert.equal(rerunRes.valid, true);
    assert.equal(JSON.parse(fs.readFileSync(credFile, "utf8")).storePassword, "test_pwd");

    // If credentials file is deleted and no password is supplied, re-running --agc on existing .p12 must fail explicitly
    fs.rmSync(credFile, { force: true });
    await assert.rejects(
      () =>
        cmdSign(root, {
          agc: true,
          agcCredentials: saPath,
          agcBaseUrl: baseUrl,
          udid: sampleUdid,
          storeFile: p12Path,
          csrPath,
        }),
      /password could not be resolved/,
    );
  } finally {
    server.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("AgcProvisioningClient supports OAuth2 client_credentials authentication", async () => {
  const client = new AgcProvisioningClient({
    clientId: "cid_123",
    clientSecret: "csec_456",
    baseUrl: "https://mock.agc.local",
    fetchFn: async (input, init) => {
      const url = String(input);
      if (url === "https://mock.agc.local/api/oauth2/v1/token") {
        const body = JSON.parse(String(init?.body ?? "{}"));
        assert.equal(body.grant_type, "client_credentials");
        assert.equal(body.client_id, "cid_123");
        return new Response(JSON.stringify({ access_token: "oauth_tok_xyz" }), { status: 200 });
      }
      if (url.includes("/api/publish/v2/appid-list")) {
        assert.equal(init?.headers?.["client_id"], "cid_123");
        assert.equal(init?.headers?.["Authorization"], "Bearer oauth_tok_xyz");
        return new Response(JSON.stringify({ ret: { code: 0 }, appids: [{ key: "com.x.app", value: "555" }] }), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    },
  });

  const appId = await client.lookupAppId("com.x.app");
  assert.equal(appId, "555");
});
