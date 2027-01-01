import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const ETS_ROOT = path.resolve(import.meta.dirname, "..", "src", "main", "ets");

function loadEts(relPath, mocks) {
  const fullPath = path.join(ETS_ROOT, relPath);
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
      return loadEts(path.relative(ETS_ROOT, target), mocks);
    }
    throw new Error(`Unexpected import in stage2 test: ${spec}`);
  };
  new Function("exports", "require", "module", transpiled)(mod.exports, localRequire, mod);
  return mod.exports;
}

function makeEnvMocks() {
  const cookieStore = new Map();
  let httpDestroyed = 0;
  let httpShouldThrow = false;
  let nextHttpResponse = { responseCode: 200, header: { "content-type": "application/json", "set-cookie": "sid=abc; Path=/" }, result: '{"ok":true}' };
  const prefStore = new Map();
  const grantedPerms = new Set(["ohos.permission.CAMERA"]);

  const mocks = {
    "@kit.PerformanceAnalysisKit": { hilog: { debug() {}, info() {}, warn() {}, error() {} } },
    "@kit.CryptoArchitectureKit": {
      cryptoFramework: {
        createRandom: () => ({ generateRandomSync: (n) => ({ data: new Uint8Array(crypto.randomBytes(n)) }) }),
      },
    },
    "@kit.AbilityKit": {
      abilityAccessCtrl: {
        GrantStatus: { PERMISSION_DENIED: -1, PERMISSION_GRANTED: 0 },
        createAtManager: () => ({
          checkAccessTokenSync: (_tid, perm) => (grantedPerms.has(perm) ? 0 : -1),
          requestPermissionsFromUser: async (_ctx, list) => ({
            permissions: list,
            authResults: list.map((p) => (p === "ohos.permission.MICROPHONE" ? 0 : -1)),
          }),
        }),
      },
      bundleManager: {
        BundleFlag: { GET_BUNDLE_INFO_WITH_APPLICATION: 1 },
        getBundleInfoForSelfSync: () => ({ appInfo: { accessTokenId: 12345 } }),
      },
    },
    "@kit.RemoteCommunicationKit": {
      rcp: {
        Request: class {},
        MultipartForm: class {},
        UploadFromFile: class {},
        createSession: () => ({ fetch: async () => ({ statusCode: 200, headers: {}, toString: () => "{}" }), close() {} }),
      },
    },
    "@kit.ArkTS": {
      util: {
        Base64Helper: class {
          encodeToStringSync(u8) { return Buffer.from(u8).toString("base64"); }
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
          fetchCookieSync: (url) => cookieStore.get(url) || "",
          configCookieSync: (url, val) => {
            const pair = val.split(";")[0];
            const [k, v] = pair.split("=");
            if (val.includes("Max-Age=0")) {
              const cur = (cookieStore.get(url) || "").split(";").map((s) => s.trim()).filter((s) => s && !s.startsWith(`${k}=`));
              cookieStore.set(url, cur.join("; "));
            } else {
              const cur = (cookieStore.get(url) || "").split(";").map((s) => s.trim()).filter((s) => s && !s.startsWith(`${k}=`));
              cur.push(`${k}=${v}`);
              cookieStore.set(url, cur.join("; "));
            }
          },
          clearAllCookiesSync: () => cookieStore.clear(),
          saveCookieAsync: async () => {},
        },
      },
    },
    "@kit.NetworkKit": {
      http: {
        RequestMethod: { GET: "GET", POST: "POST", PUT: "PUT", DELETE: "DELETE", HEAD: "HEAD", OPTIONS: "OPTIONS", TRACE: "TRACE", CONNECT: "CONNECT" },
        HttpDataType: { STRING: 0, OBJECT: 1, ARRAY_BUFFER: 2 },
        createHttp: () => ({
          request: async () => {
            if (httpShouldThrow) throw new Error("network down");
            return nextHttpResponse;
          },
          destroy: () => { httpDestroyed += 1; },
        }),
      },
    },
    "@kit.ArkData": {
      preferences: {
        getPreferencesSync: () => ({
          getSync: (k, def) => (prefStore.has(k) ? prefStore.get(k) : def),
          putSync: (k, v) => prefStore.set(k, v),
          flush: async () => {},
        }),
      },
    },
    "@kit.CoreFileKit": {
      fileIo: { OpenMode: { READ_ONLY: 0 }, lstatSync() { throw new Error("none"); }, openSync() {}, readSync() { return 0; }, closeSync() {} },
    },
    "@kit.BasicServicesKit": {
      deviceInfo: { deviceType: "2in1" },
    },
    "@kit.ArkUI": {
      KeyboardAvoidMode: { OFFSET: 0, RESIZE: 1 },
      window: {
        AvoidAreaType: { TYPE_SYSTEM: 0, TYPE_CUTOUT: 1, TYPE_NAVIGATION_INDICATOR: 5 },
        Orientation: { UNSPECIFIED: 0, PORTRAIT: 1, LANDSCAPE: 2, AUTO_ROTATION: 4, AUTO_ROTATION_LANDSCAPE: 6, AUTO_ROTATION_RESTRICTED: 8 },
      },
      display: {
        isFoldable: () => true,
        getFoldStatus: () => 1,
        getDefaultDisplaySync: () => ({ densityPixels: 2 }),
        _foldCbs: new Set(),
        on(ev, cb) { if (ev === "foldStatusChange") this._foldCbs.add(cb); },
        off(ev, cb) { if (ev === "foldStatusChange") this._foldCbs.delete(cb); },
      },
    },
  };

  return {
    mocks,
    cookieStore,
    prefStore,
    getHttpDestroyed: () => httpDestroyed,
    setHttpShouldThrow: (v) => { httpShouldThrow = v; },
    setNextHttpResponse: (r) => { nextHttpResponse = r; },
  };
}

test("CapacitorPlugin handles retained events, keepAlive listeners, and permissions", async () => {
  const { mocks } = makeEnvMocks();
  const { CapacitorBridge } = loadEts("bridge/CapacitorBridge.ets", mocks);
  const { CapacitorConfig } = loadEts("core/CapacitorConfig.ets", mocks);
  const { PluginCall } = loadEts("bridge/PluginCall.ets", mocks);
  const { CapacitorPlugin } = loadEts("plugin/CapacitorPlugin.ets", mocks);

  class DemoPlugin extends CapacitorPlugin {
    getPluginHeader() {
      return { name: "Demo", methods: [{ name: "ping", rtype: "promise" }] };
    }
    getPermissionAliases() {
      return new Map([
        ["camera", ["ohos.permission.CAMERA"]],
        ["mic", ["ohos.permission.MICROPHONE"]],
      ]);
    }
    invokePluginMethod(m, call) {
      if (m === "ping") call.resolve({ pong: true });
    }
    emitRetained(val) {
      this.notifyListeners("ready", { val }, true);
    }
  }

  const fakeCtx = { filesDir: "/data/files", cacheDir: "/data/cache", tempDir: "/data/temp" };
  const bridge = new CapacitorBridge(fakeCtx, new CapacitorConfig());
  const plugin = new DemoPlugin();
  bridge.registerPlugin(plugin);

  // Emit before listener attaches -> should be retained
  plugin.emitRetained(99);

  const events = [];
  const addCall = new PluginCall("c1", "Demo", "addListener", { eventName: "ready" }, (r) => events.push(r));
  plugin.invoke("addListener", addCall);
  assert.equal(addCall.isKeptAlive(), true);
  assert.equal(events.length, 1);
  assert.equal(events[0].data.val, 99);
  assert.equal(bridge.getSavedCall("c1"), addCall);

  // Remove listener releases saved call
  const remReplies = [];
  const remCall = new PluginCall("c2", "Demo", "removeListener", { eventName: "ready", callbackId: "c1" }, (r) => remReplies.push(r));
  plugin.invoke("removeListener", remCall);
  assert.equal(bridge.getSavedCall("c1"), undefined);
  assert.equal(remReplies[0].success, true);

  // Permissions check & request (verifies denied state is remembered vs prompt)
  const permReplies = [];
  plugin.invoke("checkPermissions", new PluginCall("c3", "Demo", "checkPermissions", {}, (r) => permReplies.push(r)));
  assert.deepEqual(permReplies[0].data, { camera: "granted", mic: "prompt" });

  const reqReplies = [];
  await plugin.invoke("requestPermissions", new PluginCall("c4", "Demo", "requestPermissions", { permissions: ["mic"] }, (r) => reqReplies.push(r)));
  assert.deepEqual(reqReplies[0].data, { mic: "granted" });

  // Page navigation resets plugin listeners and retained events cleanly (no memory leak)
  plugin.emitRetained(123);
  plugin.invoke("addListener", new PluginCall("c5", "Demo", "addListener", { eventName: "live" }, () => {}));
  bridge.onPageBegin("capacitor://localhost/next");
  assert.equal(bridge.getSavedCall("c5"), undefined);

  bridge.destroy();
});

test("CapacitorHttpPlugin enforces cleartext/SSRF policy, handles #fragment params, and destroys client", async () => {
  const env = makeEnvMocks();
  const { CapacitorBridge } = loadEts("bridge/CapacitorBridge.ets", env.mocks);
  const { CapacitorConfig } = loadEts("core/CapacitorConfig.ets", env.mocks);
  const { PluginCall } = loadEts("bridge/PluginCall.ets", env.mocks);
  const { CapacitorHttpPlugin } = loadEts("plugins/CapacitorHttpPlugin.ets", env.mocks);

  const fakeCtx = { filesDir: "/data/files", cacheDir: "/data/cache", tempDir: "/data/temp" };
  const bridge = new CapacitorBridge(fakeCtx, new CapacitorConfig({ server: { cleartext: false } }));
  const httpPlugin = new CapacitorHttpPlugin();
  bridge.registerPlugin(httpPlugin);

  // Block file://, cloud metadata SSRF, and cleartext http:// when cleartext=false
  const bad1 = [];
  await httpPlugin.invoke("get", new PluginCall("1", "CapacitorHttp", "get", { url: "file:///etc/passwd" }, (r) => bad1.push(r)));
  assert.equal(bad1[0].success, false);
  const bad2 = [];
  await httpPlugin.invoke("get", new PluginCall("1b", "CapacitorHttp", "get", { url: "https://169.254.169.254/latest/meta-data" }, (r) => bad2.push(r)));
  assert.equal(bad2[0].success, false);
  const bad3 = [];
  await httpPlugin.invoke("get", new PluginCall("1c", "CapacitorHttp", "get", { url: "http://insecure.example.com/api" }, (r) => bad3.push(r)));
  assert.equal(bad3[0].success, false);

  // Query params placed BEFORE #fragment and no duplicate ?/&
  assert.equal(
    CapacitorHttpPlugin.appendQueryParams("https://api.example.com/items?a=1#sec", { b: "2" }, true),
    "https://api.example.com/items?a=1&b=2#sec",
  );
  assert.equal(
    CapacitorHttpPlugin.appendQueryParams("https://api.example.com/items?", { a: "1" }, true),
    "https://api.example.com/items?a=1",
  );

  // Query params + JSON parse + Set-Cookie sync
  const okReplies = [];
  await httpPlugin.invoke("get", new PluginCall("2", "CapacitorHttp", "get", {
    url: "https://api.example.com/items",
    params: { q: "a b", tag: ["x", "y"] },
  }, (r) => okReplies.push(r)));
  assert.equal(okReplies[0].success, true);
  assert.deepEqual(okReplies[0].data.data, { ok: true });
  assert.equal(okReplies[0].data.url, "https://api.example.com/items?q=a%20b&tag=x&tag=y");
  assert.equal(env.getHttpDestroyed(), 1);
  assert.match(env.cookieStore.get(okReplies[0].data.url) || "", /sid=abc/);

  // Failure path still destroys http client
  env.setHttpShouldThrow(true);
  const errReplies = [];
  await httpPlugin.invoke("get", new PluginCall("3", "CapacitorHttp", "get", { url: "https://api.example.com/fail?token=secret" }, (r) => errReplies.push(r)));
  assert.equal(errReplies[0].success, false);
  assert.equal(env.getHttpDestroyed(), 2);
  bridge.destroy();
});

test("CapacitorCookiesPlugin prevents key/value/path injection across setCookie and deleteCookie", async () => {
  const env = makeEnvMocks();
  const { PluginCall } = loadEts("bridge/PluginCall.ets", env.mocks);
  const { CapacitorCookiesPlugin } = loadEts("plugins/CapacitorCookiesPlugin.ets", env.mocks);

  const cookies = new CapacitorCookiesPlugin();

  // Reject CRLF/semicolon injection in setCookie value & invalid RFC key
  const bad = [];
  await cookies.invoke("setCookie", new PluginCall("1", "CapacitorCookies", "setCookie", {
    url: "https://app.example.com", key: "a", value: "1; HttpOnly\r\nX-Injected: 1",
  }, (r) => bad.push(r)));
  assert.equal(bad[0].success, false);

  const badKey = [];
  await cookies.invoke("setCookie", new PluginCall("1b", "CapacitorCookies", "setCookie", {
    url: "https://app.example.com", key: "bad=key", value: "1",
  }, (r) => badKey.push(r)));
  assert.equal(badKey[0].success, false);

  // Reject path attribute/CRLF injection in deleteCookie (P0 fix!)
  const badDelPath = [];
  await cookies.invoke("deleteCookie", new PluginCall("1c", "CapacitorCookies", "deleteCookie", {
    url: "https://app.example.com", key: "token", path: "/; Domain=evil.com",
  }, (r) => badDelPath.push(r)));
  assert.equal(badDelPath[0].success, false);

  // Set, get, delete
  const setR = [];
  await cookies.invoke("setCookie", new PluginCall("2", "CapacitorCookies", "setCookie", {
    url: "https://app.example.com", key: "token", value: "xyz",
  }, (r) => setR.push(r)));
  assert.equal(setR[0].success, true);

  const getR = [];
  cookies.invoke("getCookies", new PluginCall("3", "CapacitorCookies", "getCookies", { url: "https://app.example.com" }, (r) => getR.push(r)));
  assert.deepEqual(getR[0].data, { token: "xyz" });

  // Prototype keys ignored
  const parsed = CapacitorCookiesPlugin.parseCookieHeader("__proto__=bad; constructor=bad; safe=ok");
  assert.deepEqual(parsed, { safe: "ok" });
});

test("SystemBarsPlugin returns vp insets merging TYPE_CUTOUT and WebViewPlugin enforces sandbox boundaries", async () => {
  const env = makeEnvMocks();
  const { CapacitorBridge } = loadEts("bridge/CapacitorBridge.ets", env.mocks);
  const { CapacitorConfig } = loadEts("core/CapacitorConfig.ets", env.mocks);
  const { PluginCall } = loadEts("bridge/PluginCall.ets", env.mocks);
  const { SystemBarsPlugin } = loadEts("plugins/SystemBarsPlugin.ets", env.mocks);
  const { WebViewPlugin } = loadEts("plugins/WebViewPlugin.ets", env.mocks);

  let lastProps = null;
  let lastBars = null;
  const fakeWin = {
    getUIContext: () => ({ px2vp: (px) => px / 2 }),
    setWindowSystemBarProperties: async (p) => { lastProps = p; },
    setWindowSystemBarEnable: async (b) => { lastBars = b; },
    getWindowAvoidArea: (t) => {
      if (t === 0) return { topRect: { height: 72 }, bottomRect: { height: 0 }, leftRect: { width: 0 }, rightRect: { width: 0 } };
      if (t === 1) return { topRect: { height: 100 }, bottomRect: { height: 0 }, leftRect: { width: 16 }, rightRect: { width: 0 } };
      return { topRect: { height: 0 }, bottomRect: { height: 48 }, leftRect: { width: 0 }, rightRect: { width: 0 } };
    },
  };

  const sysBars = new SystemBarsPlugin(() => fakeWin);
  const r1 = [];
  await sysBars.invoke("setStyle", new PluginCall("1", "SystemBars", "setStyle", { style: "DARK" }, (r) => r1.push(r)));
  assert.equal(lastProps.statusBarContentColor, "#FFFFFF");

  const r2 = [];
  await sysBars.invoke("hide", new PluginCall("2", "SystemBars", "hide", { bar: "StatusBar" }, (r) => r2.push(r)));
  assert.deepEqual(lastBars, ["navigation"]);

  // Insets converted to vp (density 2) AND merged with TYPE_CUTOUT (100px -> 50vp top, 16px -> 8vp left)
  const r3 = [];
  sysBars.invoke("getInsets", new PluginCall("3", "SystemBars", "getInsets", {}, (r) => r3.push(r)));
  assert.deepEqual(r3[0].data, { top: 50, right: 0, bottom: 24, left: 8 });

  const fakeCtx = { filesDir: "/data/files", cacheDir: "/data/cache", tempDir: "/data/temp" };
  const bridge = new CapacitorBridge(fakeCtx, new CapacitorConfig());
  const wv = new WebViewPlugin();
  bridge.registerPlugin(wv);

  const badPath = [];
  wv.invoke("setServerBasePath", new PluginCall("4", "WebView", "setServerBasePath", { path: "/etc/shadow" }, (r) => badPath.push(r)));
  assert.equal(badPath[0].success, false);

  const goodPath = [];
  wv.invoke("setServerBasePath", new PluginCall("5", "WebView", "setServerBasePath", { path: "/data/files/ota-v2" }, (r) => goodPath.push(r)));
  assert.equal(goodPath[0].success, true);

  const persistR = [];
  await wv.invoke("persistServerBasePath", new PluginCall("6", "WebView", "persistServerBasePath", {}, (r) => persistR.push(r)));
  assert.equal(env.prefStore.get("serverBasePath"), "/data/files/ota-v2");
  bridge.destroy();
});

test("OrientationManager restores original orientation on release and async detachWindow", async () => {
  const env = makeEnvMocks();
  const { OrientationManager } = loadEts("onemulti/OrientationManager.ets", env.mocks);
  const O = env.mocks["@kit.ArkUI"].window.Orientation;

  let currentOri = O.AUTO_ROTATION;
  const calls = [];
  const fakeWin = {
    getPreferredOrientation: () => currentOri,
    setPreferredOrientation: async (o) => { currentOri = o; calls.push(["ori", o]); },
    enableLandscapeMultiWindow: async () => { calls.push(["lmw", true]); },
    disableLandscapeMultiWindow: async () => { calls.push(["lmw", false]); },
  };

  const mgr = new OrientationManager();
  mgr.attachWindow(fakeWin);

  await mgr.request("pageA", O.PORTRAIT, false);
  assert.equal(currentOri, O.PORTRAIT);
  await mgr.request("fullscreen", O.AUTO_ROTATION_LANDSCAPE, true);
  assert.equal(currentOri, O.AUTO_ROTATION_LANDSCAPE);

  await mgr.release("fullscreen");
  assert.equal(currentOri, O.PORTRAIT);
  assert.deepEqual(calls[calls.length - 1], ["lmw", false]);

  await mgr.release("pageA");
  assert.equal(currentOri, O.AUTO_ROTATION);
  assert.equal(mgr.getActiveStackSize(), 0);

  // Verify detachWindow while locked still restores original orientation and disables LMW
  await mgr.request("fs2", O.AUTO_ROTATION_LANDSCAPE, true);
  assert.equal(currentOri, O.AUTO_ROTATION_LANDSCAPE);
  await mgr.detachWindow();
  assert.equal(currentOri, O.AUTO_ROTATION);
  assert.equal(mgr.getActiveStackSize(), 0);
});

test("OneMultiController injects single-source safe-area CSS vars, semantic events, and cleans up all listeners", () => {
  const env = makeEnvMocks();
  const { CapacitorBridge } = loadEts("bridge/CapacitorBridge.ets", env.mocks);
  const { CapacitorConfig } = loadEts("core/CapacitorConfig.ets", env.mocks);
  const { OneMultiController } = loadEts("onemulti/OneMultiController.ets", env.mocks);

  const fakeCtx = { filesDir: "/data/files", cacheDir: "/data/cache", tempDir: "/data/temp" };
  const bridge = new CapacitorBridge(fakeCtx, new CapacitorConfig());
  const om = new OneMultiController(bridge);

  assert.equal(OneMultiController.computeBreakpoint(280), "xs");
  assert.equal(OneMultiController.computeBreakpoint(400), "sm");
  assert.equal(OneMultiController.computeBreakpoint(700), "md");
  assert.equal(OneMultiController.computeBreakpoint(1024), "lg");
  assert.equal(OneMultiController.computeBreakpoint(1600), "xl");

  let keyboardModeSet = null;
  const winListeners = new Map();
  const fakeWin = {
    getUIContext: () => ({
      setKeyboardAvoidMode: (m) => { keyboardModeSet = m; },
      px2vp: (px) => px / 2,
    }),
    getWindowProperties: () => ({ windowRect: { width: 2560, height: 1600 } }),
    getWindowAvoidArea: (t) => {
      if (t === 0) return { topRect: { height: 80 }, bottomRect: { height: 0 }, leftRect: { width: 0 }, rightRect: { width: 0 } };
      if (t === 1) return { topRect: { height: 96 }, bottomRect: { height: 0 }, leftRect: { width: 12 }, rightRect: { width: 0 } };
      return { topRect: { height: 0 }, bottomRect: { height: 40 }, leftRect: { width: 0 }, rightRect: { width: 0 } };
    },
    on: (ev, cb) => { winListeners.set(ev, cb); },
    off: (ev) => { winListeners.delete(ev); },
    getPreferredOrientation: () => 4,
    setPreferredOrientation: async () => {},
  };

  om.attachWindow(fakeWin);
  assert.equal(keyboardModeSet, 1); // KeyboardAvoidMode.RESIZE
  assert.deepEqual(om.getLastSafeArea(), { top: 48, right: 0, bottom: 20, left: 6 });
  assert.equal(om.getLastWindowState().breakpoint, "lg");
  assert.equal(om.getLastWindowState().is2in1, true);
  assert.equal(env.mocks["@kit.ArkUI"].display._foldCbs.size, 1);

  // Verify NativeBridgeScript automatically applies `--native-safe-*` on ohosSafeAreaChange
  const script = bridge.getDocumentStartScript();
  const cssVars = new Map();
  const winListenersMap = new Map();
  const mockWin = {
    location: { origin: "capacitor://localhost" },
    addEventListener: (t, fn) => {
      if (!winListenersMap.has(t)) winListenersMap.set(t, []);
      winListenersMap.get(t).push(fn);
    },
    dispatchEvent: (ev) => {
      for (const fn of (winListenersMap.get(ev.type) || [])) fn(ev);
    },
    document: {
      documentElement: { style: { setProperty: (k, v) => cssVars.set(k, v) } },
      dispatchEvent() {},
    },
    console,
  };
  const ctx = vm.createContext(mockWin);
  vm.runInContext("window = this; top = this;", ctx);
  vm.runInContext(script, ctx);
  const vmWin = vm.runInContext("window", ctx);
  vmWin.Capacitor.triggerEvent("ohosSafeAreaChange", "window", { top: 40, right: 0, bottom: 20, left: 0 });
  assert.equal(cssVars.get("--native-safe-top"), "40px");
  assert.equal(cssVars.get("--native-safe-bottom"), "20px");

  // Destroy symmetrically unregisters all window & fold listeners
  om.destroy();
  assert.equal(winListeners.size, 0);
  assert.equal(env.mocks["@kit.ArkUI"].display._foldCbs.size, 0);
  bridge.destroy();
});

test("NativeEmbedRegistry manages factory registration, lifecycle updates, and full teardown", () => {
  const env = makeEnvMocks();
  const { NativeEmbedRegistry } = loadEts("onemulti/NativeEmbedRegistry.ets", env.mocks);

  const reg = new NativeEmbedRegistry();
  const log = [];
  reg.registerFactory("native/map", (_ui, params) => ({
    embedId: params.embedId,
    controller: { mockController: true },
    onUpdate: (w, h) => log.push(["update", params.embedId, w, h]),
    onDestroy: () => log.push(["destroy", params.embedId]),
  }));

  const inst = reg.createInstance({}, {
    embedId: "e1", surfaceId: "s1", embedType: "native/map", width: 300, height: 200, params: new Map(),
  });
  assert.ok(inst);
  reg.updateInstance("e1", 600, 400);
  reg.destroyAll();
  assert.equal(reg.getActiveIds().length, 0);
  assert.deepEqual(log, [["update", "e1", 600, 400], ["destroy", "e1"]]);
});
