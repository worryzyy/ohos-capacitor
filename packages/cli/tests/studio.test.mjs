import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { cmdAdd, cmdStudio } from "../dist/index.js";

function makeTempProject() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ohos-cap-studio-"));
  fs.writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({ name: "studio-demo", version: "1.0.0", dependencies: {} }, null, 2),
    "utf8",
  );
  fs.writeFileSync(
    path.join(root, "capacitor.config.json"),
    JSON.stringify({ appId: "com.demo.studio", appName: "StudioDemo", webDir: "dist" }),
    "utf8",
  );
  fs.mkdirSync(path.join(root, "dist"), { recursive: true });
  fs.writeFileSync(path.join(root, "dist", "index.html"), "<h1>Studio</h1>", "utf8");
  return root;
}

test("cmdStudio serves dashboard HTML, /api/status, /api/plugins, and executes copy/migrate actions", async () => {
  const root = makeTempProject();
  await cmdAdd(root, { skipOhpm: true });
  const studio = await cmdStudio(root, { port: 0, openBrowser: false });

  try {
    const htmlResp = await fetch(`${studio.url}/`);
    assert.equal(htmlResp.status, 200);
    const html = await htmlResp.text();
    assert.ok(html.includes("ohos-cap Studio"));

    const statusResp = await fetch(`${studio.url}/api/status`);
    assert.equal(statusResp.status, 200);
    const status = await statusResp.json();
    assert.equal(status.config.bundleName, "com.demo.studio");
    assert.equal(status.ohosExists, true);
    assert.equal(status.signing.valid, false);

    const pluginsResp = await fetch(`${studio.url}/api/plugins`);
    assert.equal(pluginsResp.status, 200);
    const pluginsData = await pluginsResp.json();
    assert.equal(pluginsData.plugins.length, 31);
    assert.equal(pluginsData.plugins.filter((p) => p.builtIn).length, 5);

    // Unauthenticated POST without CSRF token must be rejected with 403
    const unauthResp = await fetch(`${studio.url}/api/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "copy" }),
    });
    assert.equal(unauthResp.status, 403);

    // Cross-origin POST with forged Origin must be rejected with 403
    const badOriginResp = await fetch(`${studio.url}/api/action`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example",
        "X-Ohos-Studio-Token": studio.token,
      },
      body: JSON.stringify({ action: "copy" }),
    });
    assert.equal(badOriginResp.status, 403);

    const copyResp = await fetch(`${studio.url}/api/action`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Ohos-Studio-Token": studio.token,
      },
      body: JSON.stringify({ action: "copy" }),
    });
    assert.equal(copyResp.status, 200);
    const copyData = await copyResp.json();
    assert.equal(copyData.ok, true);
    assert.ok(copyData.summary.includes("Copied 1"));

    const badResp = await fetch(`${studio.url}/api/action`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Ohos-Studio-Token": studio.token,
      },
      body: JSON.stringify({ action: "unknown-op" }),
    });
    assert.equal(badResp.status, 400);
  } finally {
    await studio.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
