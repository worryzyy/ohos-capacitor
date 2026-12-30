import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { detectOhosToolchain } from "../dist/index.js";

test("detectOhosToolchain picks highest API DevEco Studio from extraRoots", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ohos-cap-tc-"));
  try {
    const fake = path.join(tmp, "DevEco-Fake-99");
    fs.mkdirSync(path.join(fake, "sdk", "default", "openharmony", "ets"), { recursive: true });
    fs.mkdirSync(path.join(fake, "sdk", "default", "openharmony", "toolchains"), { recursive: true });
    fs.mkdirSync(path.join(fake, "tools", "hvigor", "bin"), { recursive: true });
    fs.mkdirSync(path.join(fake, "tools", "ohpm", "bin"), { recursive: true });

    fs.writeFileSync(path.join(fake, "product-info.json"), JSON.stringify({ version: "99.0.0" }));
    fs.writeFileSync(
      path.join(fake, "sdk", "default", "openharmony", "ets", "oh-uni-package.json"),
      JSON.stringify({ apiVersion: "99", platformVersion: "99.0.0", version: "99.0.0.1", releaseType: "Release" }),
    );
    const isWin = process.platform === "win32";
    fs.writeFileSync(path.join(fake, "tools", "hvigor", "bin", isWin ? "hvigorw.bat" : "hvigorw"), "");
    fs.writeFileSync(path.join(fake, "tools", "ohpm", "bin", isWin ? "ohpm.bat" : "ohpm"), "");
    fs.writeFileSync(path.join(fake, "sdk", "default", "openharmony", "toolchains", isWin ? "hdc.exe" : "hdc"), "");

    const report = detectOhosToolchain([fake]);
    assert.equal(report.selectedDevEco?.sdk?.apiVersion, "99");
    assert.ok(report.hvigorBin?.includes("hvigorw"));
    assert.ok(report.ohpmBin?.includes("ohpm"));
    assert.ok(report.hdcBin?.includes("hdc"));
    assert.equal(report.issues.length, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
