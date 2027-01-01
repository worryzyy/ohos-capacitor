import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..", "..");
const ETS_ROOT = path.resolve(import.meta.dirname, "..", "src", "main", "ets");
const RUNTIME_INDEX = path.resolve(import.meta.dirname, "..", "Index.ets");

function transpileAndRun(fullPath, mocks) {
  const src = fs.readFileSync(fullPath, "utf8");
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const localRequire = (spec) => {
    if (spec in mocks) return mocks[spec];
    if (spec.startsWith(".")) {
      const target = path.resolve(path.dirname(fullPath), spec) + ".ets";
      return transpileAndRun(target, mocks);
    }
    throw new Error(`Unexpected import in audit test: ${spec} (from ${fullPath})`);
  };
  new Function("exports", "require", "module", transpiled)(mod.exports, localRequire, mod);
  return mod.exports;
}

function makeBaseMocks(overrides = {}) {
  let sdkApiVersion = 23;
  let lastHttpOpts = null;
  const mocks = {
    "@kit.PerformanceAnalysisKit": { hilog: { debug() {}, info() {}, warn() {}, error() {} } },
    "@kit.CryptoArchitectureKit": {
      cryptoFramework: {
        createRandom: () => ({ generateRandomSync: (n) => ({ data: new Uint8Array(crypto.randomBytes(n)) }) }),
        createMd: () => {
          const hash = crypto.createHash("sha256");
          return {
            update: async ({ data }) => { hash.update(Buffer.from(data)); },
            digest: async () => ({ data: new Uint8Array(hash.digest()) }),
          };
        },
      },
    },
    "@kit.AbilityKit": {
      bundleManager: {
        BundleFlag: { GET_BUNDLE_INFO_DEFAULT: 0, GET_BUNDLE_INFO_WITH_APPLICATION: 1 },
        getBundleInfoForSelfSync: () => ({
          versionName: "1.0.0",
          versionCode: 100,
          appInfo: { accessTokenId: 12345 },
        }),
      },
      abilityAccessCtrl: {
        GrantStatus: { PERMISSION_DENIED: -1, PERMISSION_GRANTED: 0 },
        createAtManager: () => ({
          checkAccessTokenSync: () => 0,
          requestPermissionsFromUser: async (_ctx, perms) => ({ permissions: perms, authResults: perms.map(() => 0) }),
        }),
      },
      wantAgent: {
        OperationType: { START_ABILITY: 2 },
        getWantAgent: async () => ({ mockAgent: true }),
      },
    },
    "@kit.ArkTS": {
      util: {
        Base64Helper: class {
          encodeToStringSync(u8) { return Buffer.from(u8).toString("base64"); }
          decodeSync(str) { return new Uint8Array(Buffer.from(str, "base64")); }
        },
        TextDecoder: { create: () => ({ decodeToString: (b) => Buffer.from(b).toString("utf8") }) },
      },
    },
    "@kit.ArkWeb": {
      WebNetErrorList: { ERR_FAILED: -2 },
      webview: {
        WebSchemeHandler: class { onRequestStart() {} onRequestStop() {} },
        WebSchemeHandlerResponse: class {},
        WebviewController: { customizeSchemes() {}, setWebDebuggingAccess() {} },
        WebCookieManager: {
          fetchCookieSync: () => "",
          configCookieSync() {},
          clearAllCookiesSync() {},
          saveCookieAsync: async () => {},
        },
      },
    },
    "@kit.BasicServicesKit": {
      deviceInfo: {
        get sdkApiVersion() { return sdkApiVersion; },
        deviceType: "phone",
      },
      zlib: { decompressFile: async () => {} },
    },
    "@kit.NetworkKit": {
      http: {
        RequestMethod: {
          GET: "GET", POST: "POST", PUT: "PUT", DELETE: "DELETE",
          HEAD: "HEAD", OPTIONS: "OPTIONS", TRACE: "TRACE", CONNECT: "CONNECT",
        },
        HttpDataType: { STRING: 0, OBJECT: 1, ARRAY_BUFFER: 2 },
        createHttp: () => ({
          request: async (_url, opts) => {
            lastHttpOpts = opts;
            return { responseCode: 200, header: {}, result: '{"ok":true}' };
          },
          destroy() {},
        }),
      },
    },
    "@kit.ArkUI": {
      window: {
        Orientation: { UNSPECIFIED: 0, PORTRAIT: 1, LANDSCAPE: 2, AUTO_ROTATION: 4 },
      },
    },
    "@kit.CoreFileKit": {
      fileIo: {
        OpenMode: { READ_ONLY: 0, WRITE_ONLY: 1, CREATE: 2, TRUNC: 4 },
        lstatSync() { throw new Error("not mocked"); },
        accessSync: () => false,
        openSync() { throw new Error("not mocked"); },
        readSync: () => 0,
        writeSync: () => 0,
        closeSync() {},
      },
    },
    "@kit.ArkData": {
      preferences: {
        getPreferencesSync: () => ({
          _m: new Map(),
          getSync(k, def) { return this._m.has(k) ? this._m.get(k) : def; },
          putSync(k, v) { this._m.set(k, v); },
          flushSync() {},
          async flush() {},
        }),
      },
    },
    ...overrides,
  };

  return {
    mocks,
    setSdkApiVersion(v) { sdkApiVersion = v; },
    getLastHttpOpts: () => lastHttpOpts,
  };
}

function loadRuntimeExports(mocks) {
  const SecurityPolicyMod = transpileAndRun(path.join(ETS_ROOT, "core/SecurityPolicy.ets"), mocks);
  const LoggerMod = transpileAndRun(path.join(ETS_ROOT, "core/Logger.ets"), mocks);
  const ConfigMod = transpileAndRun(path.join(ETS_ROOT, "core/CapacitorConfig.ets"), mocks);
  const CallMod = transpileAndRun(path.join(ETS_ROOT, "bridge/PluginCall.ets"), mocks);
  const BridgeMod = transpileAndRun(path.join(ETS_ROOT, "bridge/CapacitorBridge.ets"), mocks);
  const PluginMod = transpileAndRun(path.join(ETS_ROOT, "plugin/CapacitorPlugin.ets"), mocks);
  const ScriptMod = transpileAndRun(path.join(ETS_ROOT, "bridge/NativeBridgeScript.ets"), mocks);
  const HttpMod = transpileAndRun(path.join(ETS_ROOT, "plugins/CapacitorHttpPlugin.ets"), mocks);
  const WebViewMod = transpileAndRun(path.join(ETS_ROOT, "plugins/WebViewPlugin.ets"), mocks);
  const OrientationMod = transpileAndRun(path.join(ETS_ROOT, "onemulti/OrientationManager.ets"), mocks);

  return {
    ...SecurityPolicyMod,
    ...LoggerMod,
    ...ConfigMod,
    ...CallMod,
    ...BridgeMod,
    ...PluginMod,
    ...ScriptMod,
    ...HttpMod,
    ...WebViewMod,
    ...OrientationMod,
    _runtimeIndexExists: fs.existsSync(RUNTIME_INDEX),
  };
}

test("#1 & #7: NativeBridgeScript injects CapacitorCustomPlatform, event methods, aliases, and strips file://<bundle>", () => {
  const env = makeBaseMocks();
  const rt = loadRuntimeExports(env.mocks);

  const fakeCtx = { filesDir: "/data/storage/el2/base/haps/entry/files", cacheDir: "/data/cache", tempDir: "/data/temp" };
  const bridge = new rt.CapacitorBridge(fakeCtx, new rt.CapacitorConfig());
  const dummyPlugin = {
    getPluginHeader: () => ({ name: "BarcodeScanner", methods: [{ name: "scanBarcode", rtype: "promise" }] }),
    invoke() {},
  };
  bridge.registerPlugin(dummyPlugin);
  bridge.registerPluginAlias("CapacitorBarcodeScanner", dummyPlugin);

  const headers = bridge.getPluginHeaders();
  const aliasHeader = headers.find((h) => h.name === "CapacitorBarcodeScanner");
  assert.ok(aliasHeader, "Alias plugin header must be exposed to JS");
  const byName = new Map(aliasHeader.methods.map((m) => [m.name, m.rtype]));
  assert.equal(byName.get("addListener"), "callback");
  assert.equal(byName.get("removeListener"), "promise");
  assert.equal(byName.get("removeAllListeners"), "promise");

  const script = bridge.getDocumentStartScript();
  const win = {
    location: { origin: "capacitor://localhost" },
    addEventListener() {},
    document: { dispatchEvent() {} },
    console,
  };
  const ctx = vm.createContext(win);
  vm.runInContext("window = this; top = this;", ctx);
  vm.runInContext(script, ctx);
  const vmWin = vm.runInContext("window", ctx);

  assert.equal(vmWin.CapacitorCustomPlatform.name, "ohos");
  assert.ok(vmWin.CapacitorCustomPlatform.plugins.CapacitorBarcodeScanner);
  assert.equal(typeof vmWin.Capacitor.Plugins.CapacitorBarcodeScanner.removeListener, "function");

  // #7: file://<bundleName>/data/... strips bundle authority & decodes Chinese, spaces, and % filenames
  const ohosFileUri = "file://com.example.demo/data/storage/el2/base/haps/entry/files/photo.jpg";
  assert.equal(
    rt.SecurityPolicy.fileUriToPath(ohosFileUri),
    "/data/storage/el2/base/haps/entry/files/photo.jpg",
  );
  assert.equal(
    rt.SecurityPolicy.fileUriToPath("file:///data/storage/el2/base/files/a.txt"),
    "/data/storage/el2/base/files/a.txt",
  );
  const encodedSpecialUri =
    "file://com.example.demo/data/storage/el2/base/haps/entry/files/%E6%B5%8B%E8%AF%95%20100%25%20%E6%96%87%E4%BB%B6.txt";
  const expectedPlainSpecial = "/data/storage/el2/base/haps/entry/files/测试 100% 文件.txt";
  assert.equal(rt.SecurityPolicy.fileUriToPath(encodedSpecialUri), expectedPlainSpecial);
  assert.equal(
    rt.SecurityPolicy.resolveAllowedSandboxPath(expectedPlainSpecial, ["/data/storage/el2/base/haps/entry/files"], false),
    expectedPlainSpecial,
  );
  const expectedConvertedSpecial =
    "capacitor://localhost/_capacitor_file_/data/storage/el2/base/haps/entry/files/%E6%B5%8B%E8%AF%95%20100%25%20%E6%96%87%E4%BB%B6.txt";
  assert.equal(vmWin.Capacitor.convertFileSrc(encodedSpecialUri), expectedConvertedSpecial);
  assert.equal(vmWin.Capacitor.convertFileSrc(expectedPlainSpecial), expectedConvertedSpecial);
  assert.equal(bridge.convertFileSrc(encodedSpecialUri), expectedConvertedSpecial);
  assert.equal(bridge.convertFileSrc(expectedPlainSpecial), expectedConvertedSpecial);
  assert.equal(
    rt.SecurityPolicy.resolveAllowedSandboxPath(
      "/data/storage/el2/base/haps/entry/files/%E6%B5%8B%E8%AF%95%20100%25%20%E6%96%87%E4%BB%B6.txt",
      ["/data/storage/el2/base/haps/entry/files"],
      true,
    ),
    expectedPlainSpecial,
  );
  assert.equal(
    vmWin.Capacitor.convertFileSrc(ohosFileUri),
    "capacitor://localhost/_capacitor_file_/data/storage/el2/base/haps/entry/files/photo.jpg",
  );
  assert.equal(
    bridge.convertFileSrc(ohosFileUri),
    "capacitor://localhost/_capacitor_file_/data/storage/el2/base/haps/entry/files/photo.jpg",
  );

  bridge.destroy();
});

test("Cold-start empty getFrameUrl() allows same-origin main.js while still blocking cross-origin Frame/Origin/Referer", () => {
  let attachedHandler = null;
  const env = makeBaseMocks({
    "@kit.ArkWeb": {
      WebNetErrorList: { ERR_FAILED: -2 },
      webview: {
        WebSchemeHandler: class {
          onRequestStart(cb) { this._onStart = cb; }
          onRequestStop(cb) { this._onStop = cb; }
        },
        WebSchemeHandlerResponse: class {
          setStatus(c) { this.status = c; }
          setStatusText(t) { this.statusText = t; }
          setMimeType(m) { this.mimeType = m; }
          setEncoding(e) { this.encoding = e; }
          setHeaderByName() {}
        },
        WebviewController: { customizeSchemes() {}, setWebDebuggingAccess() {} },
      },
    },
  });
  const rt = loadRuntimeExports(env.mocks);
  const { LocalSchemeHandler } = transpileAndRun(path.join(ETS_ROOT, "server/LocalSchemeHandler.ets"), env.mocks);

  const fakeCtx = {
    filesDir: "/data/files",
    cacheDir: "/data/cache",
    tempDir: "/data/temp",
    resourceManager: {
      getRawFileContentSync(p) {
        if (p === "public/assets/main.js") return new Uint8Array(Buffer.from("console.log('boot');"));
        throw new Error("ENOENT");
      },
    },
  };
  const cfg = new rt.CapacitorConfig();
  const policy = new rt.SecurityPolicy(cfg.scheme, cfg.hostname);
  const server = new LocalSchemeHandler(fakeCtx, cfg, policy);
  server.attachToController({ setWebSchemeHandler(_s, h) { attachedHandler = h; } });

  function reqSubresource(frameUrl, headers = []) {
    let status = 0;
    const req = {
      getRequestUrl: () => "capacitor://localhost/assets/main.js",
      getRequestMethod: () => "GET",
      isMainFrame: () => false,
      getFrameUrl: () => frameUrl,
      getHeader: () => headers,
    };
    attachedHandler._onStart(req, {
      didReceiveResponse: (r) => { status = r.status; },
      didReceiveResponseBody() {},
      didFinish() {},
    });
    attachedHandler._onStop(req);
    return status;
  }

  // ArkWeb cold-start quirk: empty getFrameUrl() on subresource main.js -> MUST return 200
  assert.equal(reqSubresource(""), 200);
  // Cross-origin frameUrl, Origin header, or Referer header -> MUST still return 403
  assert.equal(reqSubresource("https://evil.example/page"), 403);
  assert.equal(reqSubresource("", [{ headerKey: "Origin", headerValue: "https://evil.example" }]), 403);
  assert.equal(reqSubresource("", [{ headerKey: "Referer", headerValue: "https://evil.example/index.html" }]), 403);
  // Authorized Origin/Referer with empty frameUrl -> 200
  assert.equal(reqSubresource("", [{ headerKey: "Referer", headerValue: "capacitor://localhost/" }]), 200);
});

test("#6 & #25: CapacitorHttp uses customMethod for PATCH on API 23+, errors on API < 23, and sets maxLimit > 5MB", async () => {
  const env = makeBaseMocks();
  const rt = loadRuntimeExports(env.mocks);
  const bridge = new rt.CapacitorBridge({ filesDir: "/tmp", cacheDir: "/tmp", tempDir: "/tmp" }, new rt.CapacitorConfig());
  const httpPlugin = new rt.CapacitorHttpPlugin();
  bridge.registerPlugin(httpPlugin);

  // API 23+ -> customMethod = 'PATCH' and maxLimit = 100 MB
  env.setSdkApiVersion(23);
  const ok23 = [];
  await httpPlugin.invoke("patch", new rt.PluginCall("1", "CapacitorHttp", "patch", {
    url: "https://api.example.com/item/1",
    data: { a: 1 },
  }, (r) => ok23.push(r)));
  assert.equal(ok23[0].success, true);
  assert.equal(env.getLastHttpOpts().customMethod, "PATCH");
  assert.ok(env.getLastHttpOpts().maxLimit >= 50 * 1024 * 1024);

  // API 18 (< 23) -> explicit error instead of silently sending GET
  env.setSdkApiVersion(18);
  const err18 = [];
  await httpPlugin.invoke("patch", new rt.PluginCall("2", "CapacitorHttp", "patch", {
    url: "https://api.example.com/item/1",
  }, (r) => err18.push(r)));
  assert.equal(err18[0].success, false);
  assert.equal(err18[0].error.code, "UNSUPPORTED_METHOD");
  bridge.destroy();
});

test("#10 & #28: onPageReset preserves retainedEvents for cold-start taps; WebView path switch reloads", () => {
  const env = makeBaseMocks();
  const rt = loadRuntimeExports(env.mocks);
  const bridge = new rt.CapacitorBridge({ filesDir: "/data/files", cacheDir: "/data/cache", tempDir: "/data/temp" }, new rt.CapacitorConfig());

  class ColdStartPlugin extends rt.CapacitorPlugin {
    getPluginHeader() { return { name: "ColdStart", methods: [] }; }
    invokePluginMethod() {}
    fireColdStartTap() { this.notifyListeners("tap", { id: 77 }, true); }
  }
  const plugin = new ColdStartPlugin();
  bridge.registerPlugin(plugin);

  // Cold-start event fires before page load -> page begins loading -> JS attaches listener
  plugin.fireColdStartTap();
  bridge.onPageBegin("capacitor://localhost/index.html");

  const delivered = [];
  plugin.invoke("addListener", new rt.PluginCall("l1", "ColdStart", "addListener", { eventName: "tap" }, (r) => delivered.push(r)));
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].data.id, 77);

  // #28: WebViewPlugin triggers loadUrl after switching base/asset path
  let loadedUrl = "";
  bridge.attachController({
    setWebSchemeHandler() {},
    clearWebSchemeHandler() {},
    loadUrl(u) { loadedUrl = u; },
    createWebMessagePorts: () => [{ onMessageEvent() {}, postMessageEvent() {}, close() {} }, { close() {} }],
    postMessage() {},
  });
  const wv = new rt.WebViewPlugin();
  bridge.registerPlugin(wv);
  const r = [];
  wv.invoke("setServerBasePath", new rt.PluginCall("w1", "WebView", "setServerBasePath", { path: "/data/files/v2" }, (x) => r.push(x)));
  assert.equal(r[0].success, true);
  assert.equal(loadedUrl, "capacitor://localhost");
  bridge.destroy();
});

test("#2, #3, #4, #5, #23, #24: LiveUpdate hardens path traversal, mandatory sha256, deferred set, store upgrade & alias", async () => {
  const prefMap = new Map();
  const existingFiles = new Set(["/data/files/ota_bundles/2.0.0/index.html"]);
  let bundleVerCode = 100;
  let reloadCount = 0;

  const env = makeBaseMocks({
    "@kit.ArkData": {
      preferences: {
        getPreferencesSync: () => ({
          getSync: (k, def) => (prefMap.has(k) ? prefMap.get(k) : def),
          putSync: (k, v) => prefMap.set(k, v),
          flushSync() {},
          async flush() {},
        }),
      },
    },
    "@kit.CoreFileKit": {
      fileIo: {
        OpenMode: { READ_ONLY: 0, WRITE_ONLY: 1, CREATE: 2, TRUNC: 4 },
        accessSync: (p) => existingFiles.has(p),
        rmdirSync() { throw new Error("SHOULD_NOT_RMDIR_OUTSIDE"); },
        lstatSync() { throw new Error("none"); },
      },
    },
    "@kit.AbilityKit": {
      bundleManager: {
        BundleFlag: { GET_BUNDLE_INFO_DEFAULT: 0, GET_BUNDLE_INFO_WITH_APPLICATION: 1 },
        getBundleInfoForSelfSync: () => ({
          versionName: "1.0.0",
          versionCode: bundleVerCode,
          appInfo: { accessTokenId: 12345 },
        }),
      },
    },
  });

  const rt = loadRuntimeExports(env.mocks);
  const liveMod = transpileAndRun(
    path.join(REPO_ROOT, "plugins/live-update/ohos/src/main/ets/LiveUpdatePlugin.ets"),
    { ...env.mocks, "@ohos-capacitor/runtime": rt },
  );

  const ctx = { filesDir: "/data/files", cacheDir: "/data/cache", tempDir: "/data/temp" };
  const makeBridge = () => {
    const b = new rt.CapacitorBridge(ctx, new rt.CapacitorConfig());
    b.attachController({
      setWebSchemeHandler() {},
      clearWebSchemeHandler() {},
      refresh() { reloadCount += 1; },
      createWebMessagePorts: () => [{ onMessageEvent() {}, postMessageEvent() {}, close() {} }, { close() {} }],
      postMessage() {},
    });
    return b;
  };

  // Boot 1: register LiveUpdate -> CapacitorUpdater alias present
  const b1 = makeBridge();
  const lu1 = new liveMod.LiveUpdatePlugin();
  b1.registerPlugin(lu1);
  assert.ok(b1.getPluginHeaders().some((h) => h.name === "CapacitorUpdater"));

  // #3: reject '..' in delete & download
  const delDotDot = [];
  lu1.invoke("delete", new rt.PluginCall("d1", "LiveUpdate", "delete", { version: ".." }, (r) => delDotDot.push(r)));
  assert.equal(delDotDot[0].success, false);
  assert.equal(delDotDot[0].error.code, "INVALID_VERSION");

  // #4: missing sha256/checksum is rejected; invalid sha256 is rejected
  const noHash = [];
  await lu1.invoke("download", new rt.PluginCall("d2", "LiveUpdate", "download", {
    url: "https://cdn.example.com/v2.zip",
    version: "2.0.0",
  }, (r) => noHash.push(r)));
  assert.equal(noHash[0].success, false);
  assert.equal(noHash[0].error.code, "MISSING_CHECKSUM");

  // #5 & #24: set({ version: '2.0.0', reload: false }) does NOT switch active basePath mid-session
  const setDeferred = [];
  await lu1.invoke("set", new rt.PluginCall("s1", "LiveUpdate", "set", { version: "2.0.0", reload: false }, (r) => setDeferred.push(r)));
  assert.equal(setDeferred[0].success, true);
  assert.equal(b1.localServer.getServerBasePath(), "");
  assert.equal(reloadCount, 0);
  b1.destroy();

  // #5: Cold Boot 2 promotes queued '2.0.0' instead of rolling it back!
  const b2 = makeBridge();
  const lu2 = new liveMod.LiveUpdatePlugin();
  b2.registerPlugin(lu2);
  assert.equal(b2.localServer.getServerBasePath(), "/data/files/ota_bundles/2.0.0");

  // #24: Re-downloading currently active version '2.0.0' is rejected
  const redl = [];
  await lu2.invoke("download", new rt.PluginCall("d3", "LiveUpdate", "download", {
    url: "https://cdn.example.com/v2.zip",
    version: "2.0.0",
    sha256: "a".repeat(64),
  }, (r) => redl.push(r)));
  assert.equal(redl[0].success, false);
  assert.equal(redl[0].error.code, "VERSION_IN_USE");

  // Simulate crash BEFORE notifyAppReady() -> Cold Boot 3 MUST roll back to builtin!
  b2.destroy();
  const b3 = makeBridge();
  const lu3 = new liveMod.LiveUpdatePlugin();
  b3.registerPlugin(lu3);
  assert.equal(b3.localServer.getServerBasePath(), "");

  // Now set + reload + notifyAppReady, then simulate store upgrade (#23)
  await lu3.invoke("set", new rt.PluginCall("s2", "LiveUpdate", "set", { version: "2.0.0", reload: true }, () => {}));
  await lu3.invoke("notifyAppReady", new rt.PluginCall("n1", "LiveUpdate", "notifyAppReady", {}, () => {}));
  assert.equal(b3.localServer.getServerBasePath(), "/data/files/ota_bundles/2.0.0");
  b3.destroy();

  // #23: Native store upgrade bumps versionCode 100 -> 200 -> old OTA bundle MUST be invalidated!
  bundleVerCode = 200;
  const b4 = makeBridge();
  const lu4 = new liveMod.LiveUpdatePlugin();
  b4.registerPlugin(lu4);
  assert.equal(b4.localServer.getServerBasePath(), "");
  b4.destroy();
});

test("#9, #12, #13, #15, #16, #19, #21, #22: Geolocation, LocalNotifications, BarcodeScanner, SplashScreen, PrivacyScreen", async () => {
  const prefMap = new Map();
  const publishedReminders = [];
  const cancelledReminders = [];
  const cancelledNotifications = [];
  let reminderShouldFail = false;
  let geoOffCount = 0;

  const env = makeBaseMocks({
    "@kit.ArkData": {
      preferences: {
        getPreferencesSync: () => ({
          getSync: (k, def) => (prefMap.has(k) ? prefMap.get(k) : def),
          putSync: (k, v) => prefMap.set(k, v),
          flushSync() {},
          async flush() {},
        }),
      },
    },
    "@kit.BackgroundTasksKit": {
      reminderAgentManager: {
        ReminderType: { REMINDER_TYPE_TIMER: 0, REMINDER_TYPE_CALENDAR: 1 },
        publishReminder: async (req) => {
          if (reminderShouldFail) throw new Error("201 permission denied");
          publishedReminders.push(req);
          return 100 + publishedReminders.length;
        },
        cancelReminder: async (id) => { cancelledReminders.push(id); },
        cancelAllReminders: async () => {},
        getValidReminders: async () => publishedReminders,
      },
    },
    "@kit.NotificationKit": {
      notificationManager: {
        ContentType: { NOTIFICATION_CONTENT_BASIC_TEXT: 0, NOTIFICATION_CONTENT_LONG_TEXT: 1 },
        publish: async () => {},
        cancel: async (id) => { cancelledNotifications.push(id); },
        cancelAll: async () => {},
        isNotificationEnabled: async () => true,
        getActiveNotifications: async () => [],
      },
    },
    "@kit.LocationKit": {
      geoLocationManager: {
        UserActivityScenario: { NAVIGATION: 1, DAILY_LIFE_SERVICE: 2 },
        on() {},
        off() { geoOffCount += 1; },
      },
    },
    "@kit.ScanKit": {
      scanCore: { ScanType: { ALL: 0, QR_CODE: 1 } },
      scanBarcode: { startScanForResult: async () => ({ originalValue: "123", scanType: 1 }) },
    },
  });

  const rt = loadRuntimeExports(env.mocks);
  const pluginDeps = { ...env.mocks, "@ohos-capacitor/runtime": rt };
  const geoMod = transpileAndRun(path.join(REPO_ROOT, "plugins/geolocation/ohos/src/main/ets/GeolocationPlugin.ets"), pluginDeps);
  const lnMod = transpileAndRun(path.join(REPO_ROOT, "plugins/local-notifications/ohos/src/main/ets/LocalNotificationsPlugin.ets"), pluginDeps);
  const privMod = transpileAndRun(path.join(REPO_ROOT, "plugins/privacy-screen/ohos/src/main/ets/PrivacyScreenPlugin.ets"), pluginDeps);
  const splashMod = transpileAndRun(path.join(REPO_ROOT, "plugins/splash-screen/ohos/src/main/ets/SplashScreenPlugin.ets"), pluginDeps);
  const scanMod = transpileAndRun(path.join(REPO_ROOT, "plugins/barcode-scanner/ohos/src/main/ets/BarcodeScannerPlugin.ets"), pluginDeps);

  // #9: Geolocation watchPosition uses call.callbackId so clearWatch stops geoLocationManager
  const ctx = {
    filesDir: "/data/files", cacheDir: "/data/cache", tempDir: "/data/temp",
    abilityInfo: { bundleName: "com.example.app", name: "EntryAbility" },
  };
  const bridge = new rt.CapacitorBridge(ctx, new rt.CapacitorConfig({
    plugins: { SplashScreen: { launchAutoHide: false, launchShowDuration: 1500 } },
  }));
  const geo = new geoMod.GeolocationPlugin();
  bridge.registerPlugin(geo);
  geo.invoke("watchPosition", new rt.PluginCall("cb_watch_42", "Geolocation", "watchPosition", {}, () => {}));
  geo.invoke("clearWatch", new rt.PluginCall("cb_clr", "Geolocation", "clearWatch", { id: "cb_watch_42" }, () => {}));
  assert.equal(geoOffCount, 1);

  // #21: SplashScreen applies launchAutoHide=false on load()
  const splash = new splashMod.SplashScreenPlugin();
  bridge.registerPlugin(splash);
  assert.equal(bridge.isSplashVisible(), true);
  splash.invoke("hide", new rt.PluginCall("sp1", "SplashScreen", "hide", {}, () => {}));
  assert.equal(bridge.isSplashVisible(), false);

  // #22: PrivacyScreen returns { success: true } and { enabled }
  bridge.setMainWindow({ setWindowPrivacyMode: async () => {} });
  const priv = new privMod.PrivacyScreenPlugin();
  bridge.registerPlugin(priv);
  const enR = [];
  await priv.invoke("enable", new rt.PluginCall("p1", "PrivacyScreen", "enable", {}, (r) => enR.push(r)));
  assert.equal(enR[0].data.success, true);
  const isR = [];
  priv.invoke("isEnabled", new rt.PluginCall("p2", "PrivacyScreen", "isEnabled", {}, (r) => isR.push(r)));
  assert.equal(isR[0].data.enabled, true);

  // #2 & #19: BarcodeScanner registers CapacitorBarcodeScanner alias and removed mlkit from replaces
  const scan = new scanMod.BarcodeScannerPlugin();
  bridge.registerPlugin(scan);
  assert.ok(bridge.getPluginHeaders().some((h) => h.name === "CapacitorBarcodeScanner"));
  const scanPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "plugins/barcode-scanner/package.json"), "utf8"));
  assert.deepEqual(scanPkg.capacitor.ohos.replaces, ["@capacitor/barcode-scanner"]);

  // #12, #13, #14, #15, #16, #8: LocalNotifications
  assert.equal(lnMod.LocalNotificationsPlugin.capacitorWeekdayToOhos(1), 7); // Sunday -> 7
  assert.equal(lnMod.LocalNotificationsPlugin.capacitorWeekdayToOhos(2), 1); // Monday -> 1
  assert.equal(lnMod.LocalNotificationsPlugin.capacitorWeekdayToOhos(7), 6); // Saturday -> 6

  const ln = new lnMod.LocalNotificationsPlugin();
  bridge.registerPlugin(ln);

  // every: 'day' uses repeating Calendar reminder with wantAgent
  const dayRes = [];
  await ln.invoke("schedule", new rt.PluginCall("ln1", "LocalNotifications", "schedule", {
    notifications: [{ id: 10, title: "Daily", body: "Check in", schedule: { every: "day" } }],
  }, (r) => dayRes.push(r)));
  assert.equal(dayRes[0].success, true);
  assert.deepEqual(publishedReminders[0].daysOfWeek, [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(publishedReminders[0].wantAgent.pkgName, "com.example.app");

  // every: 'second' and 'two-weeks' schedule reminders instead of immediate publish
  await ln.invoke("schedule", new rt.PluginCall("ln2", "LocalNotifications", "schedule", {
    notifications: [
      { id: 11, title: "Sec", body: "1s", schedule: { every: "second" } },
      { id: 12, title: "2W", body: "14d", schedule: { every: "two-weeks" } },
    ],
  }, () => {}));
  assert.equal(publishedReminders[1].triggerTimeInSeconds, 1);
  assert.equal(publishedReminders[2].triggerTimeInSeconds, 14 * 86400);

  // #15: removeDeliveredNotifications does NOT cancel pending reminder #10
  await ln.invoke("removeDeliveredNotifications", new rt.PluginCall("ln3", "LocalNotifications", "removeDeliveredNotifications", {
    notifications: [{ id: 10 }],
  }, () => {}));
  assert.deepEqual(cancelledNotifications, [10]);
  assert.deepEqual(cancelledReminders, []);

  // #16: pending notifications survive restart via preferences
  const bRestart = new rt.CapacitorBridge(ctx, new rt.CapacitorConfig());
  const lnRestart = new lnMod.LocalNotificationsPlugin();
  bRestart.registerPlugin(lnRestart);
  const pendR = [];
  lnRestart.invoke("getPending", new rt.PluginCall("ln4", "LocalNotifications", "getPending", {}, (r) => pendR.push(r)));
  assert.equal(pendR[0].data.notifications.length, 3);
  bRestart.destroy();

  // #8: reminderAgent failure rejects explicitly (no silent timer fallback)
  reminderShouldFail = true;
  const failR = [];
  await ln.invoke("schedule", new rt.PluginCall("ln5", "LocalNotifications", "schedule", {
    notifications: [{ id: 99, title: "Fail", body: "No perm", schedule: { at: Date.now() + 60000 } }],
  }, (r) => failR.push(r)));
  assert.equal(failR[0].success, false);
  assert.equal(failR[0].error.code, "OS-PLUG-LNOT-0006");

  bridge.destroy();
});
