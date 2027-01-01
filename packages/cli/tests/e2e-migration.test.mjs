import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { cmdAdd, cmdSync } from "../dist/index.js";

test("E2E zero-modification migration: upstream Capacitor 8 app autolinks pure ArkTS OHOS plugins", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ohos-cap-migrate-e2e-"));
  try {
    // Standard upstream iOS/Android Capacitor 8 app — ZERO @ohos-capacitor/* imports in package.json!
    fs.writeFileSync(
      path.join(tmpDir, "package.json"),
      JSON.stringify(
        {
          name: "upstream-cap8-app",
          version: "1.0.0",
          dependencies: {
            "@capacitor/core": "^8.0.0",
            "@capacitor/app": "^8.0.0",
            "@capacitor/device": "^8.0.0",
            "@capacitor/preferences": "^8.0.0",
            "@capacitor/filesystem": "^8.0.0",
            "@capacitor/dialog": "^8.0.0",
            "@capacitor/toast": "^8.0.0",
            "@capacitor/camera": "^8.0.0",
            "@capacitor/barcode-scanner": "^2.0.0",
            "@capacitor-community/privacy-screen": "^7.0.0",
            "@capacitor/file-transfer": "^2.0.0",
          },
        },
        null,
        2,
      ),
    );
    fs.writeFileSync(
      path.join(tmpDir, "capacitor.config.json"),
      JSON.stringify(
        {
          appId: "com.acme.upstreamcap8",
          appName: "UpstreamCap8",
          webDir: "dist",
        },
        null,
        2,
      ),
    );
    fs.mkdirSync(path.join(tmpDir, "dist"), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, "dist", "index.html"), "<!doctype html><html><body>OK</body></html>");

    // 1. Add OpenHarmony platform
    const addRes = await cmdAdd(tmpDir, { force: true, skipOhpm: true });
    assert.ok(fs.existsSync(path.join(addRes.ohosDir, "entry", "src", "main", "ets", "pages", "Index.ets")));

    // 2. Sync (skip external ohpm binary so test runs deterministically in Linux CI)
    const syncRes = await cmdSync(tmpDir, { skipOhpm: true });
    assert.equal(syncRes.copy.filesCopied, 1);
    assert.equal(syncRes.update.autolink.plugins.length, 10);

    // 3. Verify generated ArkTS plugin registry wires all 10 drop-in pure ArkTS plugins
    const registrySrc = fs.readFileSync(
      path.join(addRes.ohosDir, "entry", "src", "main", "ets", "generated", "CapacitorPluginRegistry.ets"),
      "utf8",
    );
    for (const cls of [
      "AppPlugin",
      "DevicePlugin",
      "PreferencesPlugin",
      "FilesystemPlugin",
      "DialogPlugin",
      "ToastPlugin",
      "CameraPlugin",
      "BarcodeScannerPlugin",
      "PrivacyScreenPlugin",
      "FileTransferPlugin",
    ]) {
      assert.ok(registrySrc.includes(cls), `Expected ${cls} in CapacitorPluginRegistry.ets`);
    }

    // 4. Verify merged module.json5 has required permissions & One-Multi deviceTypes
    const moduleJson = JSON.parse(
      fs.readFileSync(path.join(addRes.ohosDir, "entry", "src", "main", "module.json5"), "utf8"),
    );
    assert.deepEqual(moduleJson.module.deviceTypes, ["phone", "tablet", "2in1"]);
    const permNames = (moduleJson.module.requestPermissions ?? []).map((p) => p.name);
    assert.ok(permNames.includes("ohos.permission.INTERNET"));
    assert.ok(permNames.includes("ohos.permission.PRIVACY_WINDOW"));

    // 5. Verify root build-profile.json5 links all 11 local HAR modules (runtime + 10 plugins)
    const buildProfile = fs.readFileSync(path.join(addRes.ohosDir, "build-profile.json5"), "utf8");
    assert.ok(buildProfile.includes("capacitor_runtime"));
    assert.ok(buildProfile.includes("cap_file_transfer"));
    assert.ok(buildProfile.includes("cap_barcode_scanner"));

    // 6. Verify secure release default: webContentsDebuggingEnabled defaults to false
    const syncedCapConfig = JSON.parse(
      fs.readFileSync(path.join(addRes.ohosDir, "entry", "src", "main", "resources", "rawfile", "capacitor.config.json"), "utf8"),
    );
    assert.equal(syncedCapConfig.ohos.webContentsDebuggingEnabled, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
