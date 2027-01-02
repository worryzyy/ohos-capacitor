import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { detectOhosToolchain } from "../packages/cli/dist/toolchain.js";
import { buildToolchainEnv, runProcess } from "../packages/cli/dist/commands/exec-utils.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST_DIR = path.join(ROOT, "dist-ohpm");
const HOST_OHOS_DIR = path.join(ROOT, "apps", "ionic-react", "ohos");
const DEFAULT_PUBLISH_REGISTRY =
  process.env["OHPM_PUBLISH_REGISTRY"] || "https://ohpm.openharmony.cn/ohpm/";
const REPO_URL = "https://github.com/worryzyy/ohos-capacitor.git";
const HOMEPAGE_URL = "https://worryzyy.github.io/ohos-capacitor/";
const AUTHOR = "ohos-capacitor contributors (https://github.com/worryzyy/ohos-capacitor)";
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

function listDirs(parent) {
  return fs
    .readdirSync(parent, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(parent, d.name))
    .sort();
}

function getAllHarSpecs() {
  const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const defaultVersion = rootPkg.version || "0.1.0";

  const specs = [
    {
      id: "runtime",
      hvigorModule: "capacitor_runtime",
      ohpmName: "@ohos-capacitor/runtime",
      npmName: "@ohos-capacitor/runtime",
      version: defaultVersion,
      dir: path.join(ROOT, "packages", "ohos-runtime"),
      description:
        "Pure ArkTS Capacitor 8 core runtime HAR for OpenHarmony & HarmonyOS (Phone, Foldable, Tablet & 2in1 PC).",
      classNames: ["CapacitorHost", "CapacitorWebView", "CapacitorBridge", "LocalSchemeHandler"],
      replaces: [],
      permissions: [],
      isRuntime: true,
    },
  ];

  for (const pluginDir of listDirs(path.join(ROOT, "plugins"))) {
    const slug = path.basename(pluginDir);
    const ohosDir = path.join(pluginDir, "ohos");
    const ohPkgPath = path.join(ohosDir, "oh-package.json5");
    if (!fs.existsSync(ohPkgPath)) continue;

    const npmPkg = JSON.parse(fs.readFileSync(path.join(pluginDir, "package.json"), "utf8"));
    const ohosMeta = npmPkg.capacitor?.ohos ?? {};
    const classNames = Array.isArray(ohosMeta.plugins)
      ? ohosMeta.plugins.map((p) => p.className).filter(Boolean)
      : [];
    const pluginNames = Array.isArray(ohosMeta.plugins)
      ? ohosMeta.plugins.map((p) => p.name).filter(Boolean)
      : [];

    specs.push({
      id: slug,
      hvigorModule: `cap_${slug.replace(/-/g, "_")}`,
      ohpmName: ohosMeta.packageName || npmPkg.name,
      npmName: npmPkg.name,
      version: npmPkg.version || defaultVersion,
      dir: ohosDir,
      description: npmPkg.description || `Pure ArkTS OpenHarmony Capacitor 8 ${slug} plugin.`,
      classNames,
      pluginNames,
      replaces: Array.isArray(ohosMeta.replaces) ? ohosMeta.replaces : [],
      permissions: Array.isArray(ohosMeta.permissions) ? ohosMeta.permissions : [],
      isRuntime: false,
    });
  }

  return specs;
}

function buildOhPackageJson5(spec) {
  const safeSlugKeyword = spec.id.replace(/[^0-9A-Za-z-]/g, "-").slice(0, 20);
  const keywords = [
    "capacitor",
    "capacitor8",
    "harmonyos",
    "openharmony",
    "arkts",
    "ohos",
    ...(safeSlugKeyword ? [safeSlugKeyword] : []),
  ];
  const deps = spec.isRuntime
    ? {}
    : {
        "@ohos-capacitor/runtime": `^${spec.version}`,
      };
  return (
    JSON.stringify(
      {
        name: spec.ohpmName,
        version: spec.version,
        description: spec.description,
        main: "Index.ets",
        author: AUTHOR,
        license: "MIT",
        homepage: HOMEPAGE_URL,
        repository: REPO_URL,
        keywords,
        dependencies: deps,
      },
      null,
      2,
    ) + "\n"
  );
}

const PLUGIN_README_NOTES = {
  clipboard: {
    permissionsLine:
      "- **Required OpenHarmony permissions**: `Clipboard.write()` requires zero permissions. Starting from HarmonyOS API 12, `Clipboard.read()` requires the restricted `system_basic` ACL permission `ohos.permission.READ_PASTEBOARD` — it is **NOT** auto-injected by `ohos-cap sync` (because apps without an AGC ACL profile fail to install on HarmonyOS phones/tablets). Apply for `ohos.permission.READ_PASTEBOARD` in Huawei AppGallery Connect and declare it manually in your `ohos/entry/src/main/module.json5` (with `reason` and `usedScene`), or use HarmonyOS `PasteButton` security component.\n",
  },
  "local-notifications": {
    permissionsLine:
      "- **Required OpenHarmony permissions**: `ohos.permission.PUBLISH_AGENT_REMINDER` (automatically merged by `ohos-cap sync` for scheduled/repeating reminders; on commercial HarmonyOS devices, apply for the **Agent-Powered Reminder / 代理提醒** capability in Huawei AppGallery Connect before signing/release)\n" +
      "- **Repeating intervals**: OS-backed native repeating supports `day`, `week`, `month`, `year` (and `two-weeks` on API 26+). Sub-day repeating (`second`, `minute`, `hour`) is explicitly rejected (`OS-PLUG-LNOT-0007`) because HarmonyOS `reminderAgentManager` enforces a minimum 24-hour repeat interval.\n",
  },
  "live-update": {
    extraOverviewLine:
      "- **Upstream API note**: Implements core OTA bundle management (`download`, `set`, `reload`, `reset`, `notifyAppReady`, `current`, `list`, `delete`, `getLatest`, `sync`) with SHA-256 and asymmetric public-key anti-downgrade verification. Not auto-aliased as a full drop-in for `@capgo/capacitor-updater`.\n",
  },
};

function buildReadme(spec) {
  if (spec.isRuntime) {
    return `# ${spec.ohpmName}

${spec.description}

## Features

- **100% Pure ArkTS** — built directly on official HarmonyOS ArkTS Kits and Stage Model APIs.
- **ArkWeb \`WebSchemeHandler\`** — zero-copy \`rawfile\` and sandbox asset serving with HTTP Byte-Range streaming.
- **Capacitor 8 Security Bridge** — \`WebMessagePort\` + \`@kit.CryptoArchitectureKit\` 128-bit nonce handshake and strict main-frame origin verification.
- **5 Built-in Core Plugins** — \`CapacitorHttp\`, \`CapacitorCookies\`, \`SystemBars\`, \`WebView\`, and \`Console\`.
- **One-Multi & NativeEmbed** — universal \`phone\` / \`tablet\` / \`2in1\` safe-area CSS variables, \`CapacitorPreloadPool\`, and ArkWeb \`NativeEmbed\` same-layer rendering.

## Installation

\`\`\`bash
ohpm install ${spec.ohpmName}
\`\`\`

## Quick Usage (ArkTS)

\`\`\`ts
import { CapacitorHost, CapacitorWebView } from '${spec.ohpmName}';

@Entry
@Component
struct Index {
  private host?: CapacitorHost;

  build() {
    Column() {
      if (this.host) {
        CapacitorWebView({ host: this.host })
          .width('100%')
          .height('100%')
      }
    }
    .width('100%')
    .height('100%')
  }
}
\`\`\`

## Documentation

- Docs: ${HOMEPAGE_URL}
- Repository: ${REPO_URL}

## License

MIT
`;
  }

  const primaryClass = spec.classNames[0] || "Plugin";
  const primaryJsName = spec.pluginNames[0] || spec.id;
  const customNotes = PLUGIN_README_NOTES[spec.id] || {};
  const replacesLine =
    spec.replaces.length > 0
      ? `- **Drop-in replacement for**: ${spec.replaces.map((r) => `\`${r}\``).join(", ")}\n`
      : customNotes.extraOverviewLine || "";
  const permNames = spec.permissions
    .map((p) => (typeof p === "string" ? p : p && typeof p.name === "string" ? p.name : ""))
    .filter(Boolean);
  const permsLine =
    customNotes.permissionsLine ||
    (permNames.length > 0
      ? `- **Required OpenHarmony permissions**: ${permNames.map((p) => `\`${p}\``).join(", ")}\n`
      : `- **Required OpenHarmony permissions**: None (zero extra permissions)\n`);

  return `# ${spec.ohpmName}

${spec.description}

## Overview

${replacesLine}${permsLine}- **Runtime**: 100% Pure ArkTS HAR for OpenHarmony / HarmonyOS API 12+ (Phone, Foldable, Tablet & 2in1 PC)
- **Dependency**: \`@ohos-capacitor/runtime\`

## Installation

### OHPM (Native HarmonyOS HAR)

\`\`\`bash
ohpm install ${spec.ohpmName}
\`\`\`

### npm (TypeScript / Web Bridge)

\`\`\`bash
npm install ${spec.npmName}
\`\`\`

> When using \`@ohos-capacitor/cli\`, running \`npx ohos-cap sync\` automatically wires both the OHPM dependency and ArkTS plugin registry.

## Native Registration (ArkTS)

\`\`\`ts
import { CapacitorPlugin } from '@ohos-capacitor/runtime';
import { ${primaryClass} } from '${spec.ohpmName}';

export function createPlugins(): CapacitorPlugin[] {
  return [new ${primaryClass}()];
}
\`\`\`

## Web Usage (TypeScript)

\`\`\`ts
import { ${primaryJsName} } from '${spec.npmName}';
\`\`\`

## Documentation

- Docs: ${HOMEPAGE_URL}
- Repository: ${REPO_URL}

## License

MIT
`;
}

function buildChangelog(spec) {
  return `# Changelog

## ${spec.version}

- Initial public OpenHarmony / HarmonyOS Pure ArkTS HAR release of \`${spec.ohpmName}\`.
- Compatible with OpenHarmony / HarmonyOS API 12–26 across \`phone\`, \`tablet\`, and \`2in1\` devices.
`;
}

function prepareAll(specs) {
  const licenseText = fs.readFileSync(path.join(ROOT, "LICENSE"), "utf8");
  for (const spec of specs) {
    fs.writeFileSync(path.join(spec.dir, "oh-package.json5"), buildOhPackageJson5(spec), "utf8");
    fs.writeFileSync(path.join(spec.dir, "README.md"), buildReadme(spec), "utf8");
    fs.writeFileSync(path.join(spec.dir, "CHANGELOG.md"), buildChangelog(spec), "utf8");
    fs.writeFileSync(path.join(spec.dir, "LICENSE"), licenseText, "utf8");
  }
  console.log(`Prepared OHPM metadata, README.md, CHANGELOG.md, and LICENSE for ${specs.length} HAR modules.`);
}

function validateAll(specs) {
  const errors = [];
  for (const spec of specs) {
    const rel = path.relative(ROOT, spec.dir);
    const ohPkgPath = path.join(spec.dir, "oh-package.json5");
    if (!fs.existsSync(ohPkgPath)) {
      errors.push(`${rel}: missing oh-package.json5`);
      continue;
    }
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(ohPkgPath, "utf8"));
    } catch (err) {
      errors.push(`${rel}/oh-package.json5: invalid JSON/JSON5 (${err instanceof Error ? err.message : String(err)})`);
      continue;
    }
    if (!parsed.name || !parsed.name.startsWith("@ohos-capacitor/")) {
      errors.push(`${rel}/oh-package.json5: invalid name "${parsed.name}"`);
    }
    if (!SEMVER_RE.test(parsed.version || "")) {
      errors.push(`${rel}/oh-package.json5: invalid version "${parsed.version}"`);
    }
    if (!parsed.description || parsed.description.includes("Please describe")) {
      errors.push(`${rel}/oh-package.json5: missing/placeholder description`);
    }
    if (!parsed.main || !fs.existsSync(path.join(spec.dir, parsed.main))) {
      errors.push(`${rel}/oh-package.json5: missing main entrypoint "${parsed.main}"`);
    }
    if (parsed.license !== "MIT") {
      errors.push(`${rel}/oh-package.json5: expected license MIT`);
    }
    if (!parsed.homepage || !parsed.repository) {
      errors.push(`${rel}/oh-package.json5: missing homepage or repository`);
    }
    if (!Array.isArray(parsed.keywords) || parsed.keywords.length === 0) {
      errors.push(`${rel}/oh-package.json5: missing keywords`);
    }

    for (const requiredFile of ["README.md", "CHANGELOG.md", "LICENSE"]) {
      const p = path.join(spec.dir, requiredFile);
      if (!fs.existsSync(p) || fs.readFileSync(p, "utf8").trim().length < 20) {
        errors.push(`${rel}: missing or empty ${requiredFile}`);
      }
    }
  }
  return errors;
}

/**
 * Parses entry names from a gzip-compressed .har tarball without shelling out to `tar`.
 */
function listHarEntries(harFilePath) {
  const compressed = fs.readFileSync(harFilePath);
  const tarBuf = zlib.gunzipSync(compressed);
  const entries = [];
  let offset = 0;
  while (offset + 512 <= tarBuf.length) {
    const header = tarBuf.subarray(offset, offset + 512);
    if (header.every((b) => b === 0)) break;
    const nameRaw = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
    const prefixRaw = header.subarray(345, 500).toString("utf8").replace(/\0.*$/, "");
    const fullName = prefixRaw ? `${prefixRaw}/${nameRaw}` : nameRaw;
    const sizeStr = header.subarray(124, 136).toString("utf8").replace(/\0.*$/, "").trim();
    const size = parseInt(sizeStr || "0", 8) || 0;
    if (fullName) entries.push(fullName);
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return entries;
}

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

async function packAll(specs) {
  const errors = validateAll(specs);
  if (errors.length > 0) {
    console.error("OHPM validation FAILED:");
    for (const e of errors) console.error("  -", e);
    process.exit(1);
  }

  const toolchain = detectOhosToolchain();
  if (!toolchain.hvigorBin) {
    console.error("hvigorw not found. Install DevEco Studio or set DEVECO_STUDIO_HOME.");
    process.exit(1);
  }
  if (!fs.existsSync(path.join(HOST_OHOS_DIR, "build-profile.json5"))) {
    console.error(`Host OHOS workspace not found at ${HOST_OHOS_DIR}. Run \`ohos-cap add && ohos-cap sync\` in apps/ionic-react first.`);
    process.exit(1);
  }

  const env = buildToolchainEnv(toolchain);
  const moduleList = specs.map((s) => `${s.hvigorModule}@default`).join(",");
  console.log(`Building ${specs.length} Release HAR archives via hvigorw assembleHar...`);
  const res = await runProcess(
    toolchain.hvigorBin,
    [
      "assembleHar",
      "--mode",
      "module",
      "-p",
      `module=${moduleList}`,
      "-p",
      "product=default",
      "-p",
      "buildMode=release",
      "--no-daemon",
    ],
    {
      cwd: HOST_OHOS_DIR,
      env,
      inheritStdio: true,
    },
  );
  if (res.exitCode !== 0) {
    console.error(`hvigorw assembleHar failed with exit code ${res.exitCode}.`);
    process.exit(res.exitCode);
  }

  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  const manifestEntries = [];
  const requiredInTar = ["oh-package.json5", "README.md", "CHANGELOG.md", "LICENSE"];
  const packErrors = [];

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    const outputsDir = path.join(spec.dir, "build", "default", "outputs", "default");
    const harCandidates = fs.existsSync(outputsDir)
      ? fs.readdirSync(outputsDir).filter((f) => f.endsWith(".har"))
      : [];
    if (harCandidates.length === 0) {
      packErrors.push(`${spec.ohpmName}: no .har output found in ${path.relative(ROOT, outputsDir)}`);
      continue;
    }
    const srcHar = path.join(outputsDir, harCandidates[0]);
    const destFileName = `ohos-capacitor-${spec.id}-${spec.version}.har`;
    const destHar = path.join(DIST_DIR, destFileName);
    fs.copyFileSync(srcHar, destHar);

    const entries = listHarEntries(destHar);
    const normalized = new Set(entries.map((e) => e.replace(/^\.?\//, "").replace(/^package\//, "")));
    const missing = requiredInTar.filter((req) => !normalized.has(req));
    const hasEntrypoint = normalized.has("Index.d.ets") || normalized.has("Index.ets");
    if (!hasEntrypoint) {
      missing.push("Index.d.ets|Index.ets");
    }
    if (missing.length > 0) {
      packErrors.push(`${spec.ohpmName} (${destFileName}): missing required files inside .har: ${missing.join(", ")}`);
      continue;
    }

    const sizeBytes = fs.statSync(destHar).size;
    const sha256 = sha256File(destHar);
    manifestEntries.push({
      order: i + 1,
      name: spec.ohpmName,
      version: spec.version,
      isRuntime: spec.isRuntime,
      file: destFileName,
      sizeBytes,
      sha256,
      entriesCount: entries.length,
    });
    console.log(
      `  [${String(i + 1).padStart(2, "0")}/${specs.length}] OK  ${spec.ohpmName}@${spec.version} -> dist-ohpm/${destFileName} (${(sizeBytes / 1024).toFixed(1)} KB, ${entries.length} files)`,
    );
  }

  if (packErrors.length > 0) {
    console.error("\nOHPM HAR packaging verification FAILED:");
    for (const e of packErrors) console.error("  -", e);
    process.exit(1);
  }

  fs.writeFileSync(
    path.join(DIST_DIR, "manifest.json"),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        registry: DEFAULT_PUBLISH_REGISTRY,
        count: manifestEntries.length,
        packages: manifestEntries,
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );

  console.log(`\nSuccessfully built and verified ${manifestEntries.length} OHPM Release HAR archives in dist-ohpm/.`);
}

function stripTrailingNewlines(raw) {
  return raw.replace(/[\r\n]+$/, "");
}

function resolveOhpmPassphrase(keyPath) {
  const envPass = process.env["OHPM_KEY_PASSPHRASE"];
  if (typeof envPass === "string" && envPass.length > 0) {
    return envPass;
  }
  const passFileEnv = process.env["OHPM_KEY_PASSPHRASE_FILE"];
  if (typeof passFileEnv === "string" && passFileEnv.trim().length > 0) {
    const resolvedFile = path.resolve(passFileEnv.trim());
    if (!fs.existsSync(resolvedFile)) {
      throw new Error(`OHPM_KEY_PASSPHRASE_FILE does not exist: ${resolvedFile}`);
    }
    const val = stripTrailingNewlines(fs.readFileSync(resolvedFile, "utf8"));
    if (val.length === 0) {
      throw new Error(`OHPM_KEY_PASSPHRASE_FILE is empty: ${resolvedFile}`);
    }
    return val;
  }
  if (keyPath) {
    const siblingPass = `${keyPath}.passphrase.txt`;
    if (fs.existsSync(siblingPass)) {
      const val = stripTrailingNewlines(fs.readFileSync(siblingPass, "utf8"));
      if (val.length > 0) {
        return val;
      }
    }
  }
  return undefined;
}

function resolveOhpmJsEntry(ohpmBin) {
  const realBin = fs.existsSync(ohpmBin) ? fs.realpathSync(ohpmBin) : ohpmBin;
  const binDir = path.dirname(realBin);
  const directCandidate = path.resolve(binDir, "..", "lib", "index.js");
  if (fs.existsSync(directCandidate)) {
    return { ohpmEntry: directCandidate, baseDir: path.resolve(binDir, "..") };
  }
  if (/\.(bat|cmd)$/i.test(realBin) && fs.existsSync(realBin)) {
    const wrapper = fs.readFileSync(realBin, "utf8");
    const m = /["']?([^"'\r\n]*lib[\\/]index\.js)["']?/i.exec(wrapper);
    if (m && m[1]) {
      const cleaned = m[1].replace(/%~dp0/gi, `${binDir}${path.sep}`);
      const resolved = path.resolve(binDir, cleaned);
      if (fs.existsSync(resolved)) {
        return { ohpmEntry: resolved, baseDir: path.resolve(path.dirname(resolved), "..") };
      }
    }
  }
  if (/\.js$/i.test(realBin) && fs.existsSync(realBin)) {
    return { ohpmEntry: realBin, baseDir: path.resolve(binDir, "..") };
  }
  return null;
}

function runOhpmPublishWithPassphrase(toolchain, args, passphrase, cwd, env) {
  const resolved = resolveOhpmJsEntry(toolchain.ohpmBin);
  if (!resolved) {
    throw new Error(
      `Cannot locate ohpm JS entrypoint from "${toolchain.ohpmBin}" for non-interactive passphrase unlock.`,
    );
  }
  const bundledNode = path.resolve(
    resolved.baseDir,
    "..",
    "node",
    process.platform === "win32" ? "node.exe" : "bin/node",
  );

  const shimDir = fs.mkdtempSync(path.join(os.tmpdir(), "ohos-cap-ohpm-tty-"));
  const shimPath = path.join(shimDir, "tty-shim.cjs");
  fs.writeFileSync(
    shimPath,
    [
      '"use strict";',
      'const Module = require("node:module");',
      'const secret = process.env.__OHOS_CAP_OHPM_PASS || "";',
      "delete process.env.__OHOS_CAP_OHPM_PASS;",
      "let attempts = 0;",
      "const origLoad = Module._load;",
      "Module._load = function (request, parent, isMain) {",
      "  const loaded = origLoad.apply(this, arguments);",
      '  if (loaded && typeof loaded === "object" && typeof loaded.questionHideAble === "function" && !loaded.__ohosCapWrapped) {',
      "    Object.defineProperty(loaded, '__ohosCapWrapped', { value: true });",
      "    loaded.questionHideAble = async function () {",
      "      attempts += 1;",
      "      if (attempts > 1) {",
      '        throw new Error("OHPM private key passphrase rejected.");',
      "      }",
      "      return secret;",
      "    };",
      "  }",
      "  return loaded;",
      "};",
      "",
    ].join("\n"),
    { encoding: "utf8", mode: 0o600 },
  );

  const nodeBin = fs.existsSync(bundledNode) ? bundledNode : process.execPath;
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      fs.rmSync(shimDir, { recursive: true, force: true });
      resolve(result);
    };

    let child;
    try {
      child = spawn(nodeBin, ["-r", shimPath, resolved.ohpmEntry, ...args], {
        cwd,
        env: { ...env, __OHOS_CAP_OHPM_PASS: passphrase },
        stdio: ["ignore", "inherit", "inherit"],
      });
    } catch (err) {
      finish({ exitCode: 1, stdout: "", stderr: err instanceof Error ? err.message : String(err) });
      return;
    }

    timer = setTimeout(() => {
      console.error("ohpm publish timed out after 120s.");
      child.kill();
      finish({ exitCode: 124, stdout: "", stderr: "Timed out" });
    }, 120_000);

    child.on("error", (err) => {
      console.error(`Failed to spawn ohpm publish: ${err.message}`);
      finish({ exitCode: 1, stdout: "", stderr: err.message });
    });
    child.on("close", (code) => {
      finish({ exitCode: code ?? 1, stdout: "", stderr: "" });
    });
  });
}

async function publishAll(specs, options) {
  const manifestPath = path.join(DIST_DIR, "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    console.log("dist-ohpm/manifest.json not found — running --pack first...");
    await packAll(specs);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const targets = manifest.packages.filter((p) => {
    if (options.runtimeOnly) return p.isRuntime;
    if (options.pluginsOnly) return !p.isRuntime;
    return true;
  });

  const toolchain = detectOhosToolchain();
  if (!toolchain.ohpmBin) {
    console.error("ohpm binary not found. Install DevEco Studio or set DEVECO_STUDIO_HOME.");
    process.exit(1);
  }
  const env = buildToolchainEnv(toolchain);

  let resolvedKeyPath = "";
  if (!options.dryRun) {
    const keyRes = await runProcess(toolchain.ohpmBin, ["config", "get", "key_path"], { cwd: ROOT, env });
    const idRes = await runProcess(toolchain.ohpmBin, ["config", "get", "publish_id"], { cwd: ROOT, env });
    const keyPath = keyRes.stdout.trim();
    resolvedKeyPath = keyPath;
    const publishId = idRes.stdout.trim();
    const keyUnset = !keyPath || keyPath === "undefined" || keyPath === "null";
    const idUnset = !publishId || publishId === "undefined" || publishId === "null";
    if (keyUnset || idUnset) {
      console.error("OHPM Central credentials are not configured yet.\n");
      console.error("Complete the one-time setup on https://ohpm.openharmony.cn :");
      console.error("  1. Sign in and create the organization: ohos-capacitor");
      console.error('  2. Generate a passphrase-protected RSA-4096 PEM key:');
      console.error('       ssh-keygen -m PEM -t RSA -b 4096 -f ~/.ssh_ohpm/ohos_cap_key');
      console.error("  3. Upload ~/.ssh_ohpm/ohos_cap_key.pub in OHPM Personal Center -> Authentication Management");
      console.error("  4. Configure local ohpm CLI:");
      console.error('       ohpm config set key_path ~/.ssh_ohpm/ohos_cap_key');
      console.error('       ohpm config set publish_id <YOUR_PUBLISH_ID>');
      console.error(`       ohpm config set publish_registry ${options.registry}`);
      console.error("\nThen publish in two stages (runtime must be approved before plugins):");
      console.error("  Stage 1: pnpm run ohpm:publish -- --runtime-only");
      console.error("  Stage 2: pnpm run ohpm:publish -- --plugins-only");
      process.exit(1);
    }
  }

  console.log(
    `Publishing ${targets.length} HAR archive(s) to ${options.registry}${options.dryRun ? " (DRY-RUN)" : ""}...`,
  );
  for (let i = 0; i < targets.length; i++) {
    const pkg = targets[i];
    const harPath = path.join(DIST_DIR, pkg.file);
    const args = ["publish", harPath, "--publish_registry", options.registry];
    if (options.dryRun) {
      console.log(`  [${String(i + 1).padStart(2, "0")}/${targets.length}] DRY  ohpm ${args.join(" ")}`);
      continue;
    }
    console.log(`  [${String(i + 1).padStart(2, "0")}/${targets.length}] PUB  ${pkg.name}@${pkg.version}...`);
    const passphrase = resolveOhpmPassphrase(resolvedKeyPath);
    if (!passphrase && !process.stdin.isTTY) {
      console.error(
        "Non-interactive terminal detected without OHPM_KEY_PASSPHRASE or OHPM_KEY_PASSPHRASE_FILE configured.",
      );
      process.exit(1);
    }
    const res = passphrase
      ? await runOhpmPublishWithPassphrase(toolchain, args, passphrase, DIST_DIR, env)
      : await runProcess(toolchain.ohpmBin, args, {
          cwd: DIST_DIR,
          env,
          inheritStdio: true,
        });
    if (res.exitCode !== 0) {
      console.error(`Failed to publish ${pkg.name}@${pkg.version} (exit ${res.exitCode}).`);
      process.exit(res.exitCode);
    }
  }
  console.log(`\nCompleted OHPM publish run for ${targets.length} package(s).`);
}

async function main() {
  const argv = process.argv.slice(2);
  const hasFlag = (f) => argv.includes(f);
  const getFlagValue = (f) => {
    const idx = argv.indexOf(f);
    return idx >= 0 && idx + 1 < argv.length ? argv[idx + 1] : undefined;
  };

  const specs = getAllHarSpecs();

  if (hasFlag("--prepare")) {
    prepareAll(specs);
    return;
  }

  if (hasFlag("--publish")) {
    await publishAll(specs, {
      runtimeOnly: hasFlag("--runtime-only"),
      pluginsOnly: hasFlag("--plugins-only"),
      dryRun: hasFlag("--dry-run"),
      registry: getFlagValue("--registry") || DEFAULT_PUBLISH_REGISTRY,
    });
    return;
  }

  // Default: --pack
  await packAll(specs);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack || err.message : String(err));
  process.exit(1);
});
