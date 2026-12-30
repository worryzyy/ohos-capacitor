import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { renderUniversalTemplate, UNIVERSAL_TEMPLATE_DIR } from "../dist/index.js";

test("renderUniversalTemplate produces a complete One-Multi Stage Model project", () => {
  assert.ok(fs.existsSync(UNIVERSAL_TEMPLATE_DIR));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ohos-cap-tpl-"));
  try {
    const { filesWritten } = renderUniversalTemplate(tmpDir, {
      bundleName: "com.example.demo",
      appName: 'Demo "One-Multi" App',
      deviceTypes: ["phone", "tablet", "2in1"],
      targetSdkVersion: "6.0.0(20)",
      compatibleSdkVersion: "5.0.0(12)",
      runtimeOS: "HarmonyOS",
    });

    assert.ok(filesWritten.includes("hvigor/hvigor-config.json5"));
    assert.ok(filesWritten.includes("build-profile.json5"));
    assert.ok(filesWritten.includes("AppScope/app.json5"));
    assert.ok(filesWritten.includes("entry/src/main/module.json5"));
    assert.ok(filesWritten.includes("entry/src/main/ets/entryability/EntryAbility.ets"));
    assert.ok(filesWritten.includes("entry/src/main/ets/pages/Index.ets"));
    assert.ok(filesWritten.includes("entry/src/main/ets/generated/CapacitorPluginRegistry.ets"));

    const appJson = JSON.parse(fs.readFileSync(path.join(tmpDir, "AppScope/app.json5"), "utf8"));
    assert.equal(appJson.app.bundleName, "com.example.demo");

    const appStrings = JSON.parse(
      fs.readFileSync(path.join(tmpDir, "AppScope/resources/base/element/string.json"), "utf8"),
    );
    assert.equal(appStrings.string[0].value, 'Demo "One-Multi" App');

    const modJson = JSON.parse(
      fs.readFileSync(path.join(tmpDir, "entry/src/main/module.json5"), "utf8"),
    );
    assert.deepEqual(modJson.module.deviceTypes, ["phone", "tablet", "2in1"]);
    assert.equal(modJson.module.abilities[0].preferMultiWindowOrientation, "landscape_auto");

    const rawCfg = JSON.parse(
      fs.readFileSync(path.join(tmpDir, "entry/src/main/resources/rawfile/capacitor.config.json"), "utf8"),
    );
    assert.equal(rawCfg.appId, "com.example.demo");
    assert.equal(rawCfg.ohos.scheme, "capacitor");

    // Verify icons are valid PNGs (magic header 89 50 4E 47)
    const png1 = fs.readFileSync(path.join(tmpDir, "AppScope/resources/base/media/app_icon.png"));
    const png2 = fs.readFileSync(path.join(tmpDir, "entry/src/main/resources/base/media/startIcon.png"));
    assert.deepEqual([...png1.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
    assert.deepEqual([...png2.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("renderUniversalTemplate uses single-pass replacement so token-like appName is never re-expanded", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ohos-cap-tpl-pass-"));
  try {
    renderUniversalTemplate(tmpDir, {
      bundleName: "com.example.safe",
      appName: "Demo {{DEVICE_TYPES_JSON}}",
    });
    const appStrings = JSON.parse(
      fs.readFileSync(path.join(tmpDir, "AppScope/resources/base/element/string.json"), "utf8"),
    );
    assert.equal(appStrings.string[0].value, "Demo {{DEVICE_TYPES_JSON}}");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("renderUniversalTemplate rejects invalid bundleName and foldable deviceType", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ohos-cap-tpl-bad-"));
  try {
    assert.throws(
      () => renderUniversalTemplate(tmpDir, { bundleName: "bad_bundle", appName: "Bad" }),
      /Invalid OpenHarmony bundleName/,
    );
    assert.throws(
      () =>
        renderUniversalTemplate(tmpDir, {
          bundleName: "com.example.bad",
          appName: "Bad",
          // @ts-expect-error runtime guard test
          deviceTypes: ["phone", "foldable"],
        }),
      /foldable/,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
