import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { cmdAdd, cmdMigrate, cmdSign, parseP7bProfilePayload, readJson5File, scanLocalOhosProfiles, selectBestHap } from "../dist/index.js";

function makeTempProject() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ohos-cap-sign-migrate-"));
  fs.writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify(
      {
        name: "upstream-cap-app",
        version: "1.0.0",
        scripts: {
          "capacitor:copy:after": "echo existing-hook",
        },
        dependencies: {},
      },
      null,
      2,
    ),
    "utf8",
  );
  fs.writeFileSync(
    path.join(root, "capacitor.config.json"),
    JSON.stringify({ appId: "com.demo.capapp", appName: "CapDemo", webDir: "dist" }),
    "utf8",
  );
  return root;
}

test("cmdSign configures, validates (--check), reads OHOS_SIGN_* env, and clears signingConfigs", async () => {
  const root = makeTempProject();
  try {
    await cmdAdd(root, { skipOhpm: true });

    // Before signing: --check fails with clear issue
    const beforeCheck = await cmdSign(root, { check: true });
    assert.equal(beforeCheck.valid, false);
    assert.ok(beforeCheck.issues.some((i) => i.includes("No signingConfigs")));

    // Create dummy signing material files
    const certDir = path.join(root, "certs");
    fs.mkdirSync(certDir, { recursive: true });
    const certFile = path.join(certDir, "release.cer");
    const profileFile = path.join(certDir, "release.p7b");
    const storeFile = path.join(certDir, "release.p12");
    fs.writeFileSync(certFile, "CERT", "utf8");
    fs.writeFileSync(profileFile, "P7B", "utf8");
    fs.writeFileSync(storeFile, "P12", "utf8");

    // Reject wrong extension
    await assert.rejects(
      () =>
        cmdSign(root, {
          certpath: storeFile,
          profile: profileFile,
          storeFile,
          keyAlias: "releaseKey",
          keyPassword: "enc_key_pwd",
          storePassword: "enc_store_pwd",
        }),
      /expected a \.cer file/,
    );

    // Configure via OHOS_SIGN_* environment variables
    const configured = await cmdSign(root, {
      fromEnv: true,
      env: {
        OHOS_SIGN_NAME: "release",
        OHOS_SIGN_TYPE: "HarmonyOS",
        OHOS_SIGN_CERTPATH: certFile,
        OHOS_SIGN_PROFILE: profileFile,
        OHOS_SIGN_STOREFILE: storeFile,
        OHOS_SIGN_KEYALIAS: "releaseKey",
        OHOS_SIGN_KEYPASSWORD: "enc_key_pwd",
        OHOS_SIGN_STOREPASSWORD: "enc_store_pwd",
      },
    });
    assert.equal(configured.valid, true);
    assert.equal(configured.configuredName, "release");
    assert.equal(configured.signingConfigCount, 1);

    // Verify product linkage, NO plaintext password in build-profile.json5, & --check passes via .signing credentials
    const profileRaw = fs.readFileSync(path.join(root, "ohos", "build-profile.json5"), "utf8");
    assert.ok(!profileRaw.includes("enc_key_pwd"), "build-profile.json5 must not store plaintext keyPassword");
    assert.ok(!profileRaw.includes("enc_store_pwd"), "build-profile.json5 must not store plaintext storePassword");
    const profile = readJson5File(path.join(root, "ohos", "build-profile.json5"));
    assert.equal(profile.app.products[0].signingConfig, "release");
    assert.equal(profile.app.signingConfigs[0].material.keyAlias, "releaseKey");
    assert.equal(profile.app.signingConfigs[0].material.keyPassword, "${OHOS_SIGN_KEY_PASSWORD}");

    const afterCheck = await cmdSign(root, { check: true });
    assert.equal(afterCheck.valid, true);
    assert.equal(afterCheck.issues.length, 0);

    // Clear removes signingConfigs cleanly
    const cleared = await cmdSign(root, { clear: true });
    assert.equal(cleared.signingConfigCount, 0);
    const clearedProfile = readJson5File(path.join(root, "ohos", "build-profile.json5"));
    assert.deepEqual(clearedProfile.app.signingConfigs, []);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("cmdMigrate wires Capacitor CLI hooks idempotently while preserving custom hooks", async () => {
  const root = makeTempProject();
  try {
    // Dry-run does not modify package.json
    const preview = await cmdMigrate(root, { dryRun: true, hooksOnly: true });
    assert.equal(preview.hooks.filter((h) => h.changed).length, 3);
    const pkgBefore = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    assert.equal(pkgBefore.scripts["capacitor:sync:after"], undefined);

    // Apply migration (hooks + ohos scaffold)
    const first = await cmdMigrate(root, { skipOhpm: true });
    assert.equal(first.scaffolded, true);
    assert.ok(fs.existsSync(path.join(root, "ohos", "build-profile.json5")));

    const pkgAfter = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    assert.equal(
      pkgAfter.scripts["capacitor:copy:after"],
      "echo existing-hook && ohos-cap copy --allow-missing-webdir",
    );
    assert.equal(pkgAfter.scripts["capacitor:update:after"], "ohos-cap update");
    assert.equal(pkgAfter.scripts["capacitor:sync:after"], "ohos-cap sync --allow-missing-webdir");

    // Re-running migrate is strictly idempotent
    const second = await cmdMigrate(root, { skipOhpm: true });
    assert.equal(second.scaffolded, false);
    assert.equal(second.hooks.filter((h) => h.changed).length, 0);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("parseP7bProfilePayload, scanLocalOhosProfiles, cmdSign importFrom, and selectBestHap work accurately", async () => {
  const root = makeTempProject();
  const fakeConfigDir = fs.mkdtempSync(path.join(os.tmpdir(), "ohos-config-scan-"));
  try {
    await cmdAdd(root, { skipOhpm: true });
    const sampleUdid = "20AEC0CE954D8A74A9E7FFEFFE6B8B6E7888D4215D6D5860A2AE936406BB23F8";
    const futureTs = Math.floor(Date.now() / 1000) + 86400 * 30;
    const fakeP7b = Buffer.concat([
      Buffer.from([0x30, 0x82, 0x01, 0x00]),
      Buffer.from(
        JSON.stringify({
          "version-name": "2.0.0",
          type: "debug",
          validity: { "not-after": futureTs },
          "bundle-info": { "bundle-name": "com.demo.capapp" },
          "debug-info": { "device-ids": [sampleUdid] },
        }),
        "latin1",
      ),
      Buffer.from([0x00, 0x01, 0x02]),
    ]);
    const parsed = parseP7bProfilePayload(fakeP7b);
    assert.equal(parsed?.type, "debug");

    fs.writeFileSync(path.join(fakeConfigDir, "demo.p7b"), fakeP7b);
    fs.writeFileSync(path.join(fakeConfigDir, "demo.cer"), "CERT");
    fs.writeFileSync(path.join(fakeConfigDir, "demo.p12"), "P12");
    const scanned = scanLocalOhosProfiles(fakeConfigDir, "com.demo.capapp", sampleUdid);
    assert.equal(scanned.length, 1);
    assert.equal(scanned[0].matchesProjectBundle, true);
    assert.equal(scanned[0].matchesTargetUdid, true);
    assert.equal(scanned[0].expired, false);

    // Import signingConfigs from another signed project's build-profile.json5
    const otherProfilePath = path.join(root, "other-build-profile.json5");
    fs.writeFileSync(
      otherProfilePath,
      JSON.stringify({
        app: {
          signingConfigs: [
            {
              name: "default",
              type: "HarmonyOS",
              material: {
                certpath: path.join(fakeConfigDir, "demo.cer"),
                profile: path.join(fakeConfigDir, "demo.p7b"),
                storeFile: path.join(fakeConfigDir, "demo.p12"),
                keyAlias: "debugKey",
                keyPassword: "enc",
                storePassword: "enc",
                signAlg: "SHA256withECDSA",
              },
            },
          ],
        },
      }),
      "utf8",
    );
    const imported = await cmdSign(root, { importFrom: otherProfilePath });
    assert.equal(imported.mode, "import");
    assert.equal(imported.valid, true);
    const checked = await cmdSign(root, { check: true });
    assert.equal(checked.valid, true);

    // selectBestHap MUST prefer signed over unsigned
    const picked = selectBestHap([
      { filePath: "/out/entry-default-unsigned.hap" },
      { filePath: "/out/entry-default-signed.hap" },
    ]);
    assert.equal(picked, "/out/entry-default-signed.hap");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(fakeConfigDir, { recursive: true, force: true });
  }
});
