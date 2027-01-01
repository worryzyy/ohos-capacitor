import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  cmdAdd,
  cmdBuild,
  cmdCopy,
  cmdPluginCreate,
  cmdSync,
  cmdUpdate,
  discoverOhosPlugins,
  loadCapacitorConfig,
  parseHdcTargets,
  parseJson5,
  quoteWinCmdArg,
  sanitizeConfigForRawfile,
} from "../dist/index.js";

function makeTempProject() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "ohos-cap-cli-"));
}

test("parseJson5 strips BOM, rejects unterminated block comments, and handles JSON5 safely", () => {
  const raw = `\uFEFF{
    // line comment
    /* block comment */
    name: 'entry',
    "deviceTypes": ['phone', 'tablet', '2in1',],
    nested: { ok: true, },
  }`;
  const parsed = parseJson5(raw);
  assert.equal(parsed.name, "entry");
  assert.deepEqual(parsed.deviceTypes, ["phone", "tablet", "2in1"]);
  assert.deepEqual(parsed.nested, { ok: true });

  assert.throws(() => parseJson5(`{ /* unclosed comment`), /unterminated block comment/);
});

test("loadCapacitorConfig loads semicolon-less TS config and redacts plugin secrets & URL tokens", async () => {
  const root = makeTempProject();
  try {
    fs.writeFileSync(
      path.join(root, "capacitor.config.ts"),
      `import type { CapacitorConfig } from '@capacitor/cli'
const config: CapacitorConfig = {
  appId: 'com.ohos.testapp',
  appName: 'Test App',
  webDir: 'dist',
  server: {
    hostname: 'app.local',
    url: 'https://user:pass123@dev.local:8443/app?token=SECRET_TOK&view=home'
  },
  plugins: {
    Analytics: { enabled: true, apiKey: 'SUPER_SECRET_API_KEY', nested: { clientSecret: 'NOPE' } }
  },
  ohos: {
    deviceTypes: ['phone', 'tablet', '2in1'],
    signingConfigs: {
      release: {
        storeFile: 'secret.p12',
        storePassword: 'TOP_SECRET_PASSWORD',
        keyAlias: 'key0',
        keyPassword: 'KEY_SECRET_PASSWORD',
        profile: 'app.p7b',
        certpath: 'app.cer'
      }
    }
  }
};
export default config;
`,
      "utf8",
    );

    const cfg = await loadCapacitorConfig(root);
    assert.equal(cfg.bundleName, "com.ohos.testapp");
    assert.equal(cfg.hostname, "app.local");
    assert.deepEqual(cfg.deviceTypes, ["phone", "tablet", "2in1"]);

    const sanitized = sanitizeConfigForRawfile(cfg);
    const serialized = JSON.stringify(sanitized);
    assert.ok(!serialized.includes("TOP_SECRET_PASSWORD"));
    assert.ok(!serialized.includes("KEY_SECRET_PASSWORD"));
    assert.ok(!serialized.includes("signingConfigs"));
    assert.ok(!serialized.includes("SUPER_SECRET_API_KEY"));
    assert.ok(!serialized.includes("clientSecret"));
    assert.ok(!serialized.includes("pass123"));
    assert.ok(!serialized.includes("SECRET_TOK"));
    assert.ok(serialized.includes("view=home"));
    assert.equal(sanitized.plugins.Analytics.enabled, true);
    assert.equal(sanitized.appId, "com.ohos.testapp");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("4-layer autolinking, deterministic codegen, manifest merge, pruning & cross-module deviceTypes", async () => {
  const root = makeTempProject();
  try {
    // Web bundle + config
    fs.mkdirSync(path.join(root, "dist"), { recursive: true });
    fs.writeFileSync(path.join(root, "dist", "index.html"), "<h1>Hello OHOS</h1>", "utf8");
    fs.writeFileSync(
      path.join(root, "capacitor.config.json"),
      JSON.stringify({
        appId: "com.ohos.engine",
        appName: "Engine Test",
        webDir: "dist",
        ohos: { deviceTypes: ["phone", "tablet", "2in1"] },
      }),
      "utf8",
    );

    // Create two fake npm plugins inside node_modules:
    // 1) Alias target `@ohos-capacitor/device` for `@capacitor/device`
    // 2) Direct manifest plugin `my-ohos-camera` with a permission
    cmdPluginCreate({
      packageName: "@ohos-capacitor/device",
      targetDir: path.join(root, "node_modules", "@ohos-capacitor", "device"),
      pluginName: "Device",
      className: "DevicePlugin",
      replaces: "@capacitor/device",
    });
    const camDir = path.join(root, "node_modules", "my-ohos-camera");
    cmdPluginCreate({
      packageName: "my-ohos-camera",
      targetDir: camDir,
      pluginName: "Camera",
      className: "CameraPlugin",
    });
    const camPkg = JSON.parse(fs.readFileSync(path.join(camDir, "package.json"), "utf8"));
    camPkg.capacitor.ohos.permissions = [{ name: "ohos.permission.CAMERA" }];
    fs.writeFileSync(path.join(camDir, "package.json"), JSON.stringify(camPkg, null, 2), "utf8");

    fs.writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({
        name: "engine-test",
        dependencies: {
          "@capacitor/device": "^8.0.0",
          "my-ohos-camera": "^1.0.0",
        },
      }),
      "utf8",
    );

    // Run `add` (which also runs initial sync)
    const addRes = await cmdAdd(root, { skipOhpm: true });
    assert.ok(fs.existsSync(path.join(addRes.ohosDir, "entry", "src", "main", "module.json5")));

    // Add a Layer 3 local ArkTS plugin + a user-custom oh-package dependency
    const localPluginDir = path.join(addRes.ohosDir, "entry", "src", "main", "ets", "plugins");
    fs.mkdirSync(localPluginDir, { recursive: true });
    fs.writeFileSync(
      path.join(localPluginDir, "LocalEchoPlugin.ets"),
      "export class LocalEchoPlugin extends CapacitorPlugin {}\n",
      "utf8",
    );
    const entryOhPkgPath = path.join(addRes.ohosDir, "entry", "oh-package.json5");
    const entryOhPkg = JSON.parse(fs.readFileSync(entryOhPkgPath, "utf8"));
    entryOhPkg.dependencies["@user/custom-har"] = "^1.2.3";
    fs.writeFileSync(entryOhPkgPath, JSON.stringify(entryOhPkg, null, 2), "utf8");

    // Run sync
    const syncRes = await cmdSync(root, { skipOhpm: true, deepLinkSchemes: ["myapp"] });
    assert.equal(syncRes.copy.filesCopied, 1);
    assert.equal(syncRes.update.autolink.plugins.length, 3); // device (alias) + camera (manifest) + local

    // Verify node_modules-sourced HARs are staged inside ohos/capacitor_modules/ (Windows ets-loader safety)
    const buildProfileObj = JSON.parse(fs.readFileSync(path.join(addRes.ohosDir, "build-profile.json5"), "utf8"));
    const stagedDevMod = buildProfileObj.modules.find((m) => m.name === "cap_device");
    const stagedCamMod = buildProfileObj.modules.find((m) => m.name === "cap_my_ohos_camera");
    assert.equal(stagedDevMod?.srcPath, "./capacitor_modules/cap_device");
    assert.equal(stagedCamMod?.srcPath, "./capacitor_modules/cap_my_ohos_camera");
    assert.ok(fs.existsSync(path.join(addRes.ohosDir, "capacitor_modules", "cap_device", "oh-package.json5")));
    assert.ok(fs.existsSync(path.join(addRes.ohosDir, "capacitor_modules", "cap_my_ohos_camera", "oh-package.json5")));

    const registryText = fs.readFileSync(syncRes.update.registryPath, "utf8");
    assert.ok(registryText.includes("import { DevicePlugin } from '@ohos-capacitor/device';"));
    assert.ok(registryText.includes("import { CameraPlugin } from 'my-ohos-camera';"));
    assert.ok(registryText.includes("import { LocalEchoPlugin } from '../plugins/LocalEchoPlugin';"));
    assert.ok(registryText.includes("new DevicePlugin()"));
    assert.ok(registryText.includes("new CameraPlugin()"));
    assert.ok(registryText.includes("new LocalEchoPlugin()"));

    // Verify idempotency: running update again produces identical registry & module.json5
    const beforeMod = fs.readFileSync(syncRes.update.manifest.moduleJsonPath, "utf8");
    const update2 = await cmdUpdate(root, { skipOhpm: true, deepLinkSchemes: ["myapp"] });
    assert.equal(fs.readFileSync(update2.registryPath, "utf8"), registryText);
    assert.equal(fs.readFileSync(update2.manifest.moduleJsonPath, "utf8"), beforeMod);

    const modObj = JSON.parse(beforeMod);
    const permNames = modObj.module.requestPermissions.map((p) => p.name);
    assert.ok(permNames.includes("ohos.permission.INTERNET"));
    assert.ok(permNames.includes("ohos.permission.CAMERA"));
    assert.equal(permNames.filter((n) => n === "ohos.permission.CAMERA").length, 1);

    // Manually add a user-declared permission to ensure pruning preserves user permissions (#15)
    modObj.module.requestPermissions.push({ name: "ohos.permission.KEEP_BACKGROUND_RUNNING" });
    fs.writeFileSync(syncRes.update.manifest.moduleJsonPath, JSON.stringify(modObj, null, 2), "utf8");

    // Verify user custom dep & user permission preserved, while removing `my-ohos-camera` prunes both dep & CAMERA permission
    fs.writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({ name: "engine-test", dependencies: { "@capacitor/device": "^8.0.0" } }),
      "utf8",
    );
    const update3 = await cmdUpdate(root, { skipOhpm: true });
    assert.deepEqual(update3.removedPackages, ["my-ohos-camera"]);
    assert.deepEqual(update3.manifest.permissionsRemoved, ["ohos.permission.CAMERA"]);
    const updatedOhPkg = JSON.parse(fs.readFileSync(entryOhPkgPath, "utf8"));
    assert.equal(updatedOhPkg.dependencies["@user/custom-har"], "^1.2.3");
    assert.equal(updatedOhPkg.dependencies["my-ohos-camera"], undefined);
    assert.ok(
      !fs.existsSync(path.join(addRes.ohosDir, "capacitor_modules", "cap_my_ohos_camera")),
      "Uninstalled plugin staged directory must be pruned from ohos/capacitor_modules/",
    );
    const afterPruneMod = JSON.parse(fs.readFileSync(update3.manifest.moduleJsonPath, "utf8"));
    const afterPrunePerms = afterPruneMod.module.requestPermissions.map((p) => p.name);
    assert.ok(!afterPrunePerms.includes("ohos.permission.CAMERA"), "Uninstalled plugin permission must be pruned");
    assert.ok(afterPrunePerms.includes("ohos.permission.KEEP_BACKGROUND_RUNNING"), "User-declared permission must be preserved");

    // Verify cross-module deviceTypes guard rejects a HAR missing `2in1`
    const devHarModPath = path.join(
      root,
      "node_modules",
      "@ohos-capacitor",
      "device",
      "ohos",
      "src",
      "main",
      "module.json5",
    );
    fs.writeFileSync(
      devHarModPath,
      JSON.stringify({ module: { name: "cap_device", type: "har", deviceTypes: ["phone"] } }),
      "utf8",
    );
    await assert.rejects(
      () => cmdUpdate(root, { skipOhpm: true }),
      /One-Multi deviceTypes mismatch/,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("autolink rejects plugin src path traversal escaping package directory", async () => {
  const root = makeTempProject();
  try {
    const evilDir = path.join(root, "node_modules", "evil-plugin");
    fs.mkdirSync(evilDir, { recursive: true });
    fs.writeFileSync(
      path.join(evilDir, "package.json"),
      JSON.stringify({
        name: "evil-plugin",
        capacitor: {
          ohos: {
            src: "../../outside",
            packageName: "evil-plugin",
            plugins: [{ name: "Evil", className: "EvilPlugin" }],
          },
        },
      }),
      "utf8",
    );
    fs.writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({ name: "app", dependencies: { "evil-plugin": "1.0.0" } }),
      "utf8",
    );
    const cfg = await loadCapacitorConfig(root);
    assert.throws(() => discoverOhosPlugins(cfg), /Security error/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("cmdBuild dryRun constructs valid hvigorw command & parseHdcTargets parses output", async () => {
  const root = makeTempProject();
  try {
    fs.mkdirSync(path.join(root, "dist"), { recursive: true });
    fs.writeFileSync(path.join(root, "dist", "index.html"), "ok", "utf8");
    await cmdAdd(root, { skipOhpm: true });
    const buildRes = await cmdBuild(root, { mode: "release", app: true, dryRun: true });
    assert.equal(buildRes.task, "assembleApp");
    assert.ok(buildRes.args.includes("buildMode=release"));
    assert.ok(buildRes.args.includes("--no-daemon"));
    assert.ok(buildRes.warnings.some((w) => w.includes("signingConfigs")));

    assert.deepEqual(parseHdcTargets("[Empty]\n"), []);
    assert.deepEqual(parseHdcTargets("127.0.0.1:5555\r\nFMR0224\n"), ["127.0.0.1:5555", "FMR0224"]);

    const copyRes = await cmdCopy(root);
    assert.equal(copyRes.filesCopied, 1);

    // Reject product path traversal and unsafe pluginName/packageName
    await assert.rejects(
      () => cmdBuild(root, { product: "../../outside", dryRun: true }),
      /Invalid build product name/,
    );
    assert.throws(
      () =>
        cmdPluginCreate({
          packageName: "@ohos-capacitor/bad",
          targetDir: path.join(root, "bad-plugin"),
          pluginName: "Bad'; process.exit(1); //",
        }),
      /Invalid pluginName/,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("quoteWinCmdArg neutralizes Windows cmd.exe %VAR% expansion, rejects quotes & preserves \\%", () => {
  assert.equal(quoteWinCmdArg("simple"), "simple");
  assert.equal(quoteWinCmdArg("a b"), '"a b"');
  assert.equal(quoteWinCmdArg("%PATH%"), '""^%"PATH"^%""');
  assert.equal(quoteWinCmdArg("a\\%b"), '"a\\\\"^%"b"');
  assert.ok(!quoteWinCmdArg("100%").includes("%%"));
  assert.throws(() => quoteWinCmdArg('"&calc'), /double-quote/);
  assert.throws(() => quoteWinCmdArg("bad\narg"), /control characters/);
});
