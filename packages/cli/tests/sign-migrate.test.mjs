import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { cmdAdd, cmdMigrate, cmdSign, readJson5File } from "../dist/index.js";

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

    // Verify product linkage & --check passes
    const profile = readJson5File(path.join(root, "ohos", "build-profile.json5"));
    assert.equal(profile.app.products[0].signingConfig, "release");
    assert.equal(profile.app.signingConfigs[0].material.keyAlias, "releaseKey");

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
