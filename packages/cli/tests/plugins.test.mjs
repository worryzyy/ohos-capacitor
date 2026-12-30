import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { cmdAdd, cmdSync } from "../dist/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");

const EXPECTED_PLUGINS = [
  { slug: "app", pkg: "@ohos-capacitor/app", cap: "@capacitor/app", name: "App", cls: "AppPlugin" },
  { slug: "device", pkg: "@ohos-capacitor/device", cap: "@capacitor/device", name: "Device", cls: "DevicePlugin" },
  { slug: "preferences", pkg: "@ohos-capacitor/preferences", cap: "@capacitor/preferences", name: "Preferences", cls: "PreferencesPlugin" },
  { slug: "filesystem", pkg: "@ohos-capacitor/filesystem", cap: "@capacitor/filesystem", name: "Filesystem", cls: "FilesystemPlugin" },
  { slug: "network", pkg: "@ohos-capacitor/network", cap: "@capacitor/network", name: "Network", cls: "NetworkPlugin" },
  { slug: "keyboard", pkg: "@ohos-capacitor/keyboard", cap: "@capacitor/keyboard", name: "Keyboard", cls: "KeyboardPlugin" },
  { slug: "status-bar", pkg: "@ohos-capacitor/status-bar", cap: "@capacitor/status-bar", name: "StatusBar", cls: "StatusBarPlugin" },
  { slug: "splash-screen", pkg: "@ohos-capacitor/splash-screen", cap: "@capacitor/splash-screen", name: "SplashScreen", cls: "SplashScreenPlugin" },
  { slug: "ohos-window", pkg: "@ohos-capacitor/ohos-window", cap: null, name: "OhosWindow", cls: "OhosWindowPlugin" },
  { slug: "clipboard", pkg: "@ohos-capacitor/clipboard", cap: "@capacitor/clipboard", name: "Clipboard", cls: "ClipboardPlugin" },
  { slug: "haptics", pkg: "@ohos-capacitor/haptics", cap: "@capacitor/haptics", name: "Haptics", cls: "HapticsPlugin" },
  { slug: "browser", pkg: "@ohos-capacitor/browser", cap: "@capacitor/browser", name: "Browser", cls: "BrowserPlugin" },
  { slug: "share", pkg: "@ohos-capacitor/share", cap: "@capacitor/share", name: "Share", cls: "SharePlugin" },
  { slug: "geolocation", pkg: "@ohos-capacitor/geolocation", cap: "@capacitor/geolocation", name: "Geolocation", cls: "GeolocationPlugin" },
  { slug: "camera", pkg: "@ohos-capacitor/camera", cap: "@capacitor/camera", name: "Camera", cls: "CameraPlugin" },
];

test("all 9 Stage 6 official plugins autolink via drop-in aliases + manifest and pass One-Multi checks", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ohos-cap-all-plugins-"));
  try {
    fs.mkdirSync(path.join(root, "dist"), { recursive: true });
    fs.writeFileSync(path.join(root, "dist", "index.html"), "<html><body>All Plugins</body></html>", "utf8");
    fs.writeFileSync(
      path.join(root, "capacitor.config.json"),
      JSON.stringify({
        appId: "com.ohos.kitchensink",
        appName: "Kitchen Sink",
        webDir: "dist",
        ohos: { deviceTypes: ["phone", "tablet", "2in1"] },
      }),
      "utf8",
    );

    // Depend on upstream `@capacitor/*` for the 8 Tier 1 plugins + `@ohos-capacitor/ohos-window` directly
    const deps = { "@ohos-capacitor/ohos-window": "^0.1.0" };
    for (const p of EXPECTED_PLUGINS) {
      if (p.cap) deps[p.cap] = "^8.0.0";
    }
    fs.writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({ name: "kitchen-sink-test", dependencies: deps }, null, 2),
      "utf8",
    );

    await cmdAdd(root, { skipOhpm: true, extraSearchRoots: [REPO_ROOT] });
    const syncRes = await cmdSync(root, { skipOhpm: true, extraSearchRoots: [REPO_ROOT] });

    assert.equal(syncRes.update.autolink.warnings.length, 0);
    assert.equal(syncRes.update.autolink.plugins.length, 15);
    assert.equal(syncRes.update.deviceTypeCheck.ok, true);
    assert.ok(syncRes.update.deviceTypeCheck.checkedModules.includes("@ohos-capacitor/runtime"));

    const registry = fs.readFileSync(syncRes.update.registryPath, "utf8");
    for (const p of EXPECTED_PLUGINS) {
      assert.ok(
        registry.includes(`import { ${p.cls} } from '${p.pkg}';`),
        `Missing import for ${p.cls}`,
      );
      assert.ok(registry.includes(`new ${p.cls}()`), `Missing instantiation for ${p.cls}`);
    }

    // Network, Haptics & Geolocation permissions merged automatically
    const mod = JSON.parse(fs.readFileSync(syncRes.update.manifest.moduleJsonPath, "utf8"));
    const perms = mod.module.requestPermissions.map((r) => r.name);
    assert.ok(perms.includes("ohos.permission.INTERNET"));
    assert.ok(perms.includes("ohos.permission.GET_NETWORK_INFO"));
    assert.ok(perms.includes("ohos.permission.VIBRATE"));
    assert.ok(perms.includes("ohos.permission.APPROXIMATELY_LOCATION"));
    assert.ok(perms.includes("ohos.permission.LOCATION"));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("all 9 Stage 6 plugin TS proxies delegate to native Capacitor.Plugins and fall back cleanly to web", async () => {
  for (const p of EXPECTED_PLUGINS) {
    const entry = path.join(REPO_ROOT, "plugins", p.slug, "dist", "index.js");
    const mod = await import(pathToFileURL(entry).href);
    const pluginObj = mod[p.name];
    assert.ok(pluginObj, `Expected named export ${p.name} in ${p.pkg}`);

    // Verify ArkTS source has zero `any` types and declares proper class & PluginHeader
    const etsPath = path.join(REPO_ROOT, "plugins", p.slug, "ohos", "src", "main", "ets", `${p.cls}.ets`);
    const ets = fs.readFileSync(etsPath, "utf8");
    assert.ok(ets.includes(`export class ${p.cls} extends CapacitorPlugin`));
    assert.ok(ets.includes(`name: '${p.name}'`));
    assert.ok(!/:\s*any\b/.test(ets), `${p.cls}.ets must not use 'any' type in ArkTS`);
  }

  // Test proxy delegation vs web fallback using Device & Preferences
  const devMod = await import(pathToFileURL(path.join(REPO_ROOT, "plugins", "device", "dist", "index.js")).href);
  const webInfo = await devMod.Device.getInfo();
  assert.equal(webInfo.platform, "web");

  globalThis.Capacitor = {
    Plugins: {
      Device: {
        getInfo: async () => ({ platform: "ohos", deviceType: "2in1", is2in1: true }),
      },
    },
  };
  try {
    const nativeInfo = await devMod.Device.getInfo();
    assert.equal(nativeInfo.platform, "ohos");
    assert.equal(nativeInfo.is2in1, true);
  } finally {
    delete globalThis.Capacitor;
  }

  const prefMod = await import(
    pathToFileURL(path.join(REPO_ROOT, "plugins", "preferences", "dist", "index.js")).href
  );
  await prefMod.Preferences.set({ key: "theme", value: "dark" });
  assert.deepEqual(await prefMod.Preferences.get({ key: "theme" }), { value: "dark" });
  assert.deepEqual(await prefMod.Preferences.keys(), { keys: ["theme"] });
  await prefMod.Preferences.remove({ key: "theme" });
  assert.deepEqual(await prefMod.Preferences.get({ key: "theme" }), { value: null });
});

test("Stage 6 ArkTS plugins enforce symmetric cleanup and Filesystem sandbox guard", () => {
  const netEts = fs.readFileSync(
    path.join(REPO_ROOT, "plugins", "network", "ohos", "src", "main", "ets", "NetworkPlugin.ets"),
    "utf8",
  );
  assert.ok(netEts.includes("nc.unregister("), "NetworkPlugin must unregister NetConnection on destroy");

  const kbEts = fs.readFileSync(
    path.join(REPO_ROOT, "plugins", "keyboard", "ohos", "src", "main", "ets", "KeyboardPlugin.ets"),
    "utf8",
  );
  assert.ok(
    kbEts.includes("off('keyboardHeightChange'"),
    "KeyboardPlugin must remove keyboardHeightChange listener on destroy",
  );

  const winEts = fs.readFileSync(
    path.join(REPO_ROOT, "plugins", "ohos-window", "ohos", "src", "main", "ets", "OhosWindowPlugin.ets"),
    "utf8",
  );
  assert.ok(winEts.includes("off('windowStatusChange'"));
  assert.ok(winEts.includes("off('windowSizeChange'"));

  const fsEts = fs.readFileSync(
    path.join(REPO_ROOT, "plugins", "filesystem", "ohos", "src", "main", "ets", "FilesystemPlugin.ets"),
    "utf8",
  );
  assert.ok(fsEts.includes("isInsideRoot"), "FilesystemPlugin must enforce sandbox boundary");
  assert.ok(fsEts.includes("finally {"), "FilesystemPlugin must close file descriptors in finally");
});
