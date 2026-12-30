import crypto from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const ETS_ROOT = path.resolve(import.meta.dirname, "..", "src", "main", "ets");

function createArkWebMock() {
  const customizedSchemes = [];
  let webDebuggingEnabled = false;

  class WebSchemeHandlerResponse {
    constructor() {
      this.urlSetCalled = false;
      this.status = 0;
      this.statusText = "";
      this.mimeType = "";
      this.encoding = "";
      this.headers = new Map();
    }
    setUrl() { this.urlSetCalled = true; }
    setStatus(c) { this.status = c; }
    setStatusText(t) { this.statusText = t; }
    setMimeType(m) { this.mimeType = m; }
    setEncoding(e) { this.encoding = e; }
    setHeaderByName(k, v) { this.headers.set(k.toLowerCase(), v); }
  }

  class WebSchemeHandler {
    constructor() {
      this._onStart = null;
      this._onStop = null;
    }
    onRequestStart(cb) { this._onStart = cb; }
    onRequestStop(cb) { this._onStop = cb; }
  }

  class WebviewController {
    static customizeSchemes(list) { customizedSchemes.push(...list); }
    static setWebDebuggingAccess(v) { webDebuggingEnabled = v; }
  }

  return {
    webview: { WebSchemeHandlerResponse, WebSchemeHandler, WebviewController },
    customizedSchemes,
    getWebDebuggingEnabled: () => webDebuggingEnabled,
    resetDebugging: () => { webDebuggingEnabled = false; },
  };
}

function loadEtsModule(relPath, mocks = {}) {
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
      const rel = path.relative(ETS_ROOT, target);
      return loadEtsModule(rel, mocks);
    }
    throw new Error(`Unexpected import in test: ${spec}`);
  };
  const fn = new Function("exports", "require", "module", transpiled);
  fn(mod.exports, localRequire, mod);
  return mod.exports;
}

const arkWebMock = createArkWebMock();
const hilogMock = {
  hilog: { debug() {}, info() {}, warn() {}, error() {} },
};
const fileIoMock = {
  fileIo: {
    OpenMode: { READ_ONLY: 0 },
    lstatSync() { throw new Error("not mocked"); },
    openSync() { throw new Error("not mocked"); },
    readSync() { return 0; },
    closeSync() {},
  },
};
const baseMocks = {
  "@kit.ArkWeb": { webview: arkWebMock.webview, WebNetErrorList: { ERR_FAILED: -2 } },
  "@kit.PerformanceAnalysisKit": hilogMock,
  "@kit.CoreFileKit": fileIoMock,
  "@kit.AbilityKit": {},
  "@kit.ArkUI": {},
  "@kit.CryptoArchitectureKit": {
    cryptoFramework: {
      createRandom: () => ({ generateRandomSync: (n) => ({ data: new Uint8Array(crypto.randomBytes(n)) }) }),
    },
  },
  "@kit.ArkTS": {
    util: {
      TextDecoder: { create: () => ({ decodeToString: (b) => Buffer.from(b).toString("utf8") }) },
    },
  },
};

const { CapacitorConfig } = loadEtsModule("core/CapacitorConfig.ets", baseMocks);
const { SecurityPolicy } = loadEtsModule("core/SecurityPolicy.ets", baseMocks);
const { MimeTypes } = loadEtsModule("server/MimeTypes.ets", baseMocks);
const { RangeParser } = loadEtsModule("server/RangeParser.ets", baseMocks);
const { LocalSchemeHandler } = loadEtsModule("server/LocalSchemeHandler.ets", baseMocks);
const { NativeBridgeScript } = loadEtsModule("bridge/NativeBridgeScript.ets", baseMocks);
const { PluginCall } = loadEtsModule("bridge/PluginCall.ets", baseMocks);
const { CapacitorBridge } = loadEtsModule("bridge/CapacitorBridge.ets", baseMocks);

test("CapacitorConfig defaults webContentsDebuggingEnabled to false", () => {
  const cfg = new CapacitorConfig();
  assert.equal(cfg.webContentsDebuggingEnabled, false);
  const debugCfg = new CapacitorConfig({ ohos: { webContentsDebuggingEnabled: true } });
  assert.equal(debugCfg.webContentsDebuggingEnabled, true);
});

test("SecurityPolicy enforces Capacitor 8 origins, default port normalization, and http/https-only allowNavigation", () => {
  const policy = new SecurityPolicy(
    "capacitor",
    "localhost",
    "https://dev.example.com:443/app",
    ["*", "pay.example.com"],
  );

  // Canonical origin normalization (:443 -> implicit)
  assert.equal(policy.isAuthorizedBridgeOrigin("https://dev.example.com/page"), true);
  assert.equal(policy.isAuthorizedBridgeOrigin("https://dev.example.com:443/page"), true);
  assert.equal(policy.isAuthorizedBridgeOrigin("capacitor://localhost/index.html"), true);

  // Non-default port on local scheme rejected
  assert.equal(policy.isLocalAssetRequest("capacitor://localhost:1234/index.html"), false);
  assert.equal(policy.isLocalAssetRequest("capacitor://localhost/index.html"), true);

  // allowNavigation only applies to http/https, never ftp or unauthorized custom schemes
  assert.equal(policy.isNavigationAllowed("https://any.example.com/x"), true);
  assert.equal(policy.isAuthorizedBridgeOrigin("https://any.example.com/x"), false);
  assert.equal(policy.isNavigationAllowed("ftp://any.example.com/file"), false);
  assert.equal(policy.isNavigationAllowed("capacitor://otherhost/index.html"), false);

  // Userinfo confusion blocked
  assert.equal(policy.isAuthorizedBridgeOrigin("capacitor://localhost@evil.com/"), false);
});

test("SecurityPolicy blocks directory traversal and sandbox prefix spoofing", () => {
  assert.equal(SecurityPolicy.sanitizeRelativePath("/assets/app.js"), "assets/app.js");
  assert.equal(SecurityPolicy.sanitizeRelativePath("/../etc/passwd"), null);
  assert.equal(SecurityPolicy.sanitizeRelativePath("/%2e%2e/secret"), null);
  assert.equal(SecurityPolicy.sanitizeRelativePath("/foo\\bar"), null);
  assert.equal(SecurityPolicy.sanitizeRelativePath("/index.html\0.png"), null);

  const roots = ["/data/storage/el2/base/files", "/data/storage/el2/base/cache"];
  assert.equal(
    SecurityPolicy.resolveAllowedSandboxPath("/data/storage/el2/base/files/video.mp4", roots),
    "/data/storage/el2/base/files/video.mp4",
  );
  assert.equal(SecurityPolicy.resolveAllowedSandboxPath("/data/storage/el2/base/files2/secret.txt", roots), null);
  assert.equal(SecurityPolicy.resolveAllowedSandboxPath("/data/storage/el2/base/files/../prefs/token", roots), null);
});

test("MimeTypes is prototype-safe against constructor/toString/__proto__", () => {
  assert.deepEqual(MimeTypes.resolve("index.html"), { mimeType: "text/html", encoding: "utf-8" });
  assert.deepEqual(MimeTypes.resolve("foo.constructor"), { mimeType: "application/octet-stream", encoding: "" });
  assert.deepEqual(MimeTypes.resolve("foo.toString"), { mimeType: "application/octet-stream", encoding: "" });
  assert.deepEqual(MimeTypes.resolve("foo.__proto__"), { mimeType: "application/octet-stream", encoding: "" });
});

test("RangeParser returns ok, ignore (multi-range/non-bytes), and unsatisfiable accurately", () => {
  const r1 = RangeParser.parse("bytes=0-99", 1000);
  assert.equal(r1.status, "ok");
  assert.equal(r1.contentLength, 100);
  assert.equal(r1.contentRangeHeader, "bytes 0-99/1000");

  assert.equal(RangeParser.parse("bytes=0-10, 20-30", 1000).status, "ignore");
  assert.equal(RangeParser.parse("items=0-5", 1000).status, "ignore");
  assert.equal(RangeParser.parse("bytes=1000-1050", 1000).status, "unsatisfiable");
  assert.equal(RangeParser.parse("bytes=500-200", 1000).status, "unsatisfiable");
});

test("LocalSchemeHandler never calls setUrl(), enforces frame origin & HEAD/multi-range/host 403/boundaries", () => {
  const rawfiles = {
    "public/index.html": new Uint8Array(Buffer.from("<html>ok</html>")),
    "public/app.js": new Uint8Array(Buffer.from("console.log(1);")),
  };
  const fakeCtx = {
    filesDir: "/data/files",
    cacheDir: "/data/cache",
    tempDir: "/data/temp",
    resourceManager: {
      getRawFileContentSync(p) {
        if (p in rawfiles) return rawfiles[p];
        throw new Error("not found");
      },
    },
  };
  const cfg = new CapacitorConfig();
  const policy = new SecurityPolicy(cfg.scheme, cfg.hostname);
  const handler = new LocalSchemeHandler(fakeCtx, cfg, policy);

  // Boundary checks on setServerBasePath and setAssetBaseDir
  assert.equal(handler.setServerBasePath("/etc/passwd"), false);
  assert.equal(handler.setServerBasePath("/data/files/ota"), true);
  assert.equal(handler.setServerBasePath(""), true);
  assert.equal(handler.setAssetBaseDir("../secret"), false);
  assert.equal(handler.setAssetBaseDir("public"), true);

  let attachedSchemeHandler = null;
  handler.attachToController({
    setWebSchemeHandler(scheme, h) {
      assert.equal(scheme, "capacitor");
      attachedSchemeHandler = h;
    },
  });

  function dispatch(url, { method = "GET", mainFrame = true, frameUrl = "capacitor://localhost/", headers = [] } = {}) {
    let resp = null;
    const chunks = [];
    let finished = false;
    const req = {
      getRequestUrl: () => url,
      getRequestMethod: () => method,
      isMainFrame: () => mainFrame,
      getFrameUrl: () => frameUrl,
      getHeader: () => headers,
    };
    const resHandler = {
      didReceiveResponse: (r) => { resp = r; },
      didReceiveResponseBody: (b) => { chunks.push(Buffer.from(b)); },
      didFinish: () => { finished = true; },
    };
    const intercepted = attachedSchemeHandler._onStart(req, resHandler);
    // Simulate ArkWeb calling onRequestStop after finish
    attachedSchemeHandler._onStop(req);
    return { intercepted, resp, body: Buffer.concat(chunks).toString("utf8"), finished };
  }

  // Normal 200 GET — MUST NOT call resp.setUrl()!
  const r200 = dispatch("capacitor://localhost/index.html");
  assert.equal(r200.intercepted, true);
  assert.equal(r200.resp.status, 200);
  assert.equal(r200.resp.urlSetCalled, false);
  assert.equal(r200.body, "<html>ok</html>");
  assert.equal(r200.finished, true);

  // HEAD request — returns Content-Length without body bytes
  const rHead = dispatch("capacitor://localhost/index.html", { method: "HEAD" });
  assert.equal(rHead.resp.status, 200);
  assert.equal(rHead.resp.headers.get("content-length"), "15");
  assert.equal(rHead.body, "");

  // Multi-range falls back to 200 OK instead of 416
  const rMulti = dispatch("capacitor://localhost/index.html", {
    headers: [{ headerKey: "Range", headerValue: "bytes=0-3, 5-8" }],
  });
  assert.equal(rMulti.resp.status, 200);

  // Unauthorized host on bound scheme deterministically returns 403 (intercepted = true)
  const rBadHost = dispatch("capacitor://evil.com/index.html");
  assert.equal(rBadHost.intercepted, true);
  assert.equal(rBadHost.resp.status, 403);
  assert.equal(rBadHost.resp.urlSetCalled, false);

  // Cross-origin frame attempting to read local asset / _capacitor_file_ gets 403
  const rCross = dispatch("capacitor://localhost/_capacitor_file_/data/files/secret.txt", {
    mainFrame: false,
    frameUrl: "https://untrusted.example/page",
  });
  assert.equal(rCross.resp.status, 403);

  // Prototype extension name never crashes
  const rProto = dispatch("capacitor://localhost/foo.constructor", { mainFrame: false });
  assert.equal(rProto.resp.status, 404);
});

test("LocalSchemeHandler completes or fails cleanly on sandbox file openSync/readSync errors", () => {
  const fakeCtx = {
    filesDir: "/data/files",
    cacheDir: "/data/cache",
    tempDir: "/data/temp",
    resourceManager: { getRawFileContentSync() { throw new Error("not found"); } },
  };
  let mode = "open_fail";
  const streamMocks = {
    ...baseMocks,
    "@kit.CoreFileKit": {
      fileIo: {
        OpenMode: { READ_ONLY: 0 },
        lstatSync: () => ({ isSymbolicLink: () => false, isFile: () => true, size: 100 }),
        openSync: () => {
          if (mode === "open_fail") throw new Error("EACCES");
          return { fd: 1 };
        },
        readSync: () => {
          if (mode === "premature_eof") return 0;
          throw new Error("EIO");
        },
        closeSync() {},
      },
    },
  };
  const { LocalSchemeHandler: StreamHandler } = loadEtsModule("server/LocalSchemeHandler.ets", streamMocks);
  const cfg = new CapacitorConfig();
  const policy = new SecurityPolicy(cfg.scheme, cfg.hostname);
  const h = new StreamHandler(fakeCtx, cfg, policy);
  let attached = null;
  h.attachToController({ setWebSchemeHandler: (_s, sh) => { attached = sh; } });

  function runSandbox() {
    let status = 0;
    let failedCode = null;
    let finished = false;
    const req = {
      getRequestUrl: () => "capacitor://localhost/_capacitor_file_/data/files/a.mp4",
      getRequestMethod: () => "GET",
      isMainFrame: () => false,
      getFrameUrl: () => "capacitor://localhost/",
      getHeader: () => [],
    };
    const resHandler = {
      didReceiveResponse: (r) => { status = r.status; },
      didReceiveResponseBody: () => {},
      didFinish: () => { finished = true; },
      didFail: (code) => { failedCode = code; },
    };
    attached._onStart(req, resHandler);
    attached._onStop(req);
    return { status, failedCode, finished };
  }

  mode = "open_fail";
  const r1 = runSandbox();
  assert.equal(r1.status, 500);
  assert.equal(r1.finished, true);

  mode = "premature_eof";
  const r2 = runSandbox();
  assert.equal(r2.status, 200);
  assert.equal(r2.failedCode, -2);
  assert.equal(r2.finished, false);
});

test("CapacitorBridge enforces ArkWeb scriptRules, portGeneration isolation, method whitelist, and port cleanup", async () => {
  const fakeCtx = { filesDir: "/data/files", cacheDir: "/data/cache", tempDir: "/data/temp" };
  const cfg = new CapacitorConfig({
    server: { url: "http://192.168.1.10:5173" },
  });
  const bridge = new CapacitorBridge(fakeCtx, cfg);

  // ArkWeb standard custom schemes use ['*'] in scriptRules while NativeBridgeScript enforces origin + nonce checks
  assert.deepEqual(bridge.getDocumentStartScriptRules(), ["*"]);

  let savedResolve = null;
  bridge.registerPlugin({
    getPluginHeader: () => ({
      name: "Echo",
      methods: [
        { name: "echo", rtype: "promise" },
        { name: "slow", rtype: "promise" },
      ],
    }),
    invoke(methodName, call) {
      if (methodName === "echo") {
        call.resolve({ v: call.getString("v") });
      } else if (methodName === "slow") {
        savedResolve = () => call.resolve({ late: true });
      }
    },
  });

  // Connect mock WebviewController & MessagePort
  const createdPorts = [];
  let posted = [];
  const fakeController = {
    setWebSchemeHandler() {},
    clearWebSchemeHandler() {},
    createWebMessagePorts() {
      const p0 = { onMsg: null, sent: [], closed: false, onMessageEvent(cb) { this.onMsg = cb; }, postMessageEvent(m) { this.sent.push(JSON.parse(m)); }, close() { this.closed = true; } };
      const p1 = { closed: false, close() { this.closed = true; } };
      createdPorts.push([p0, p1]);
      return [p0, p1];
    },
    postMessage(name, ports, uri) {
      posted.push({ name, ports, uri });
    },
  };
  bridge.attachController(fakeController);
  bridge.onPageEnd("capacitor://localhost/index.html");
  assert.equal(posted.length, 1);
  assert.equal(posted[0].name, bridge.getPortHandshakeToken());
  assert.equal(posted[0].uri, "*");

  const portGen1 = createdPorts[0][0];

  // Method whitelist blocks undeclared method
  portGen1.onMsg(JSON.stringify({ callbackId: "1", pluginId: "Echo", methodName: "secretInternal", options: {} }));
  assert.equal(portGen1.sent[0].success, false);
  assert.equal(portGen1.sent[0].error.code, "UNIMPLEMENTED");

  // Non-object options rejected
  portGen1.onMsg(JSON.stringify({ callbackId: "2", pluginId: "Echo", methodName: "echo", options: "bad" }));
  assert.equal(portGen1.sent[1].success, false);
  assert.equal(portGen1.sent[1].error.code, "INVALID_OPTIONS");

  // Start slow async call on page 1, then navigate to page 2 -> stale reply MUST be dropped!
  portGen1.onMsg(JSON.stringify({ callbackId: "3", pluginId: "Echo", methodName: "slow", options: {} }));
  bridge.onPageBegin("capacitor://localhost/page2");
  assert.equal(portGen1.closed, true);
  bridge.onPageEnd("capacitor://localhost/page2");
  const portGen2 = createdPorts[1][0];

  savedResolve(); // Late completion from page 1
  assert.equal(portGen2.sent.length, 0);

  // Port failure cleanup: if postMessage throws, both ports are closed
  const failController = {
    setWebSchemeHandler() {},
    clearWebSchemeHandler() {},
    createWebMessagePorts() {
      const p0 = { onMessageEvent() {}, close() { this.closed = true; }, closed: false };
      const p1 = { close() { this.closed = true; }, closed: false };
      this._last = [p0, p1];
      return [p0, p1];
    },
    postMessage() { throw new Error("postMessage failed"); },
  };
  const b2 = new CapacitorBridge(fakeCtx, cfg);
  b2.attachController(failController);
  b2.onPageEnd("capacitor://localhost/");
  assert.equal(failController._last[0].closed, true);
  assert.equal(failController._last[1].closed, true);

  bridge.destroy();
  b2.destroy();
});

test("NativeBridgeScript blocks iframe hijack, validates origin/nonce, and supports native addListener + Exception", async () => {
  const token = "__ohos_cap_port_random_nonce_1234__";
  const script = NativeBridgeScript.build({
    localUrl: "capacitor://localhost",
    serverUrl: "http://192.168.1.10:5173",
    authorizedOrigins: ["capacitor://localhost", "http://192.168.1.10:5173"],
    portHandshakeToken: token,
    platform: "ohos",
    isLoggingEnabled: false,
    pluginHeaders: [
      {
        name: "Echo",
        methods: [
          { name: "echo", rtype: "promise" },
          { name: "fire", rtype: "none" },
        ],
      },
    ],
  });

  // 1. Untrusted origin refuses to initialize
  const evilWin = { location: { origin: "https://evil.com" }, addEventListener() {}, document: {}, console };
  evilWin.window = evilWin;
  evilWin.top = evilWin;
  vm.runInNewContext(script, evilWin);
  assert.equal(evilWin.Capacitor, undefined);

  // 2. Authorized main frame initializes properly
  const listeners = new Map();
  const win = {
    location: { origin: "capacitor://localhost" },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(ev) {
      for (const fn of (listeners.get(ev.type) || [])) fn(ev);
    },
    document: { dispatchEvent() {} },
    console,
  };
  const ctx = vm.createContext(win);
  vm.runInContext("window = this; top = this;", ctx);
  vm.runInContext(script, ctx);
  const vmWin = vm.runInContext("window", ctx);

  assert.equal(vmWin.Capacitor.getServerUrl(), "http://192.168.1.10:5173");
  assert.equal(typeof vmWin.Capacitor.Exception, "function");
  assert.equal(
    vmWin.Capacitor.convertFileSrc("/data/files/a.png"),
    "http://192.168.1.10:5173/_capacitor_file_/data/files/a.png",
  );

  // Queue a call + addListener + rtype:none before handshake
  const echoPromise = vmWin.Capacitor.Plugins.Echo.echo({ value: "hi" });
  vmWin.Capacitor.Plugins.Echo.fire({ silent: true });
  const gotEvents = [];
  const handle = await vmWin.Capacitor.Plugins.Echo.addListener("status", (d) => gotEvents.push(d.ok));

  // Attacker iframe tries to hijack MessagePort -> MUST BE REJECTED!
  const attackerSent = [];
  const attackerPort = { postMessage(p) { attackerSent.push(p); }, start() {}, close() {} };
  win.dispatchEvent({
    type: "message",
    data: token,
    source: { fakeIframe: true },
    origin: "https://evil.com",
    ports: [attackerPort],
  });
  assert.equal(attackerSent.length, 0);

  // Legitimate ArkTS postMessage delivers real MessagePort
  const sentToNative = [];
  const realPort = {
    onmessage: null,
    start() {},
    close() {},
    postMessage(payload) { sentToNative.push(JSON.parse(payload)); },
  };
  win.dispatchEvent({
    type: "message",
    data: token,
    source: vmWin,
    origin: "capacitor://localhost",
    ports: [realPort],
  });

  // Verify 3 queued calls flushed: echo, fire (callbackId '-1'), addListener
  assert.equal(sentToNative.length, 3);
  assert.equal(sentToNative[0].methodName, "echo");
  assert.equal(sentToNative[1].methodName, "fire");
  assert.equal(sentToNative[1].callbackId, "-1");
  assert.equal(sentToNative[2].methodName, "addListener");
  assert.equal(sentToNative[2].options.eventName, "status");

  // Native replies to echo & pushes keepAlive event to addListener callbackId
  realPort.onmessage({
    data: JSON.stringify({
      type: "reply", callbackId: sentToNative[0].callbackId, pluginId: "Echo", methodName: "echo",
      success: true, data: { echoed: "hi" },
    }),
  });
  assert.equal((await echoPromise).echoed, "hi");

  realPort.onmessage({
    data: JSON.stringify({
      type: "reply", callbackId: sentToNative[2].callbackId, pluginId: "Echo", methodName: "addListener",
      success: true, save: true, data: { ok: 42 },
    }),
  });
  assert.deepEqual(gotEvents, [42]);

  // Removing listener calls native removeListener
  const remPromise = handle.remove();
  assert.equal(sentToNative[3].methodName, "removeListener");
  realPort.onmessage({
    data: JSON.stringify({
      type: "reply", callbackId: sentToNative[3].callbackId, pluginId: "Echo", methodName: "removeListener",
      success: true, data: {},
    }),
  });
  await remPromise;
});

test("PluginCall is prototype-safe and guards double settlement", () => {
  const replies = [];
  const call = new PluginCall("1", "Device", "getInfo", { count: 3.9, ok: true, name: "ohos" }, (r) => replies.push(r));
  assert.equal(call.hasOption("toString"), false);
  assert.equal(call.hasOption("constructor"), false);
  assert.equal(call.getObject("__proto__"), undefined);
  assert.equal(call.getInt("count"), 3);

  call.resolve({ model: "2in1" });
  call.reject("ignored");
  assert.equal(replies.length, 1);
  assert.equal(replies[0].success, true);
});

test("Batch 1: CapacitorConfig clamps textZoomRatio & CapacitorBridge supports goBack/reload", () => {
  const cfgDefault = new CapacitorConfig();
  assert.equal(cfgDefault.textZoomRatio, 100);
  assert.equal(cfgDefault.autoReloadOnRenderExit, true);

  const cfgCustom = new CapacitorConfig({ ohos: { textZoomRatio: 500, autoReloadOnRenderExit: false } });
  assert.equal(cfgCustom.textZoomRatio, 300);
  assert.equal(cfgCustom.autoReloadOnRenderExit, false);

  const cfgLow = new CapacitorConfig({ ohos: { textZoomRatio: 10 } });
  assert.equal(cfgLow.textZoomRatio, 50);

  let backCalled = 0;
  let refreshCalled = 0;
  let canBack = true;
  const fakeController = {
    setWebSchemeHandler() {},
    clearWebSchemeHandler() {},
    accessBackward: () => canBack,
    backward: () => { backCalled++; },
    refresh: () => { refreshCalled++; },
    loadUrl() {},
    createWebMessagePorts: () => [{ onMessageEvent() {}, postMessageEvent() {}, close() {} }, { onMessageEvent() {}, postMessageEvent() {}, close() {} }],
    postMessage() {},
  };
  const bridge = new CapacitorBridge({ filesDir: "/tmp", cacheDir: "/tmp" }, cfgDefault);
  assert.equal(bridge.canGoBack(), false);
  bridge.attachController(fakeController);
  assert.equal(bridge.canGoBack(), true);
  assert.equal(bridge.goBack(), true);
  assert.equal(backCalled, 1);
  canBack = false;
  assert.equal(bridge.goBack(), false);
  bridge.reload();
  assert.equal(refreshCalled, 1);
  bridge.destroy();
});
