import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = path.resolve(import.meta.dirname, "..");
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const FORBIDDEN_TAR_ENTRY_RE =
  /(?:^|\/)(?:build|oh_modules|node_modules|\.hvigor|\.signing)\/|BuildProfile\.ets$|oh-package-lock\.json5$/i;

function listDirs(parent) {
  return fs
    .readdirSync(parent, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(parent, d.name))
    .sort();
}

function auditTarball(tgzPath) {
  const tarBuf = zlib.gunzipSync(fs.readFileSync(tgzPath));
  const leaked = [];
  let pkgJsonRaw = "";
  let offset = 0;
  while (offset + 512 <= tarBuf.length) {
    const header = tarBuf.subarray(offset, offset + 512);
    if (header.every((b) => b === 0)) break;
    const name = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
    const prefix = header.subarray(345, 500).toString("utf8").replace(/\0.*$/, "");
    const full = prefix ? `${prefix}/${name}` : name;
    const sizeStr = header.subarray(124, 136).toString("utf8").replace(/\0.*$/, "").trim();
    const size = parseInt(sizeStr || "0", 8) || 0;
    if (full === "package/package.json") {
      pkgJsonRaw = tarBuf.subarray(offset + 512, offset + 512 + size).toString("utf8");
    }
    if (FORBIDDEN_TAR_ENTRY_RE.test(full)) {
      leaked.push(full);
    }
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return { leaked, hasWorkspaceLeak: pkgJsonRaw.includes("workspace:") };
}

const errors = [];
const checkedNpm = [];
const checkedOhpm = [];

function checkPackage(dir, kind) {
  const rel = path.relative(ROOT, dir);
  const pkgPath = path.join(dir, "package.json");
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    if (!pkg.private) {
      if (!pkg.name || !pkg.name.startsWith("@ohos-capacitor/")) {
        errors.push(`${rel}/package.json: invalid name "${pkg.name}"`);
      }
      if (!SEMVER_RE.test(pkg.version ?? "")) {
        errors.push(`${rel}/package.json: non-SemVer version "${pkg.version}"`);
      }
      if (pkg.license !== "MIT") {
        errors.push(`${rel}/package.json: expected license MIT, got "${pkg.license}"`);
      }
      if (!Array.isArray(pkg.files) || pkg.files.length === 0) {
        errors.push(`${rel}/package.json: missing publish "files" allowlist`);
      } else if (kind === "plugin") {
        const normalizedFiles = pkg.files.map((f) =>
          String(f)
            .replace(/\\/g, "/")
            .replace(/^\.\//, "")
            .replace(/\/(\*\*|\*)?$/, ""),
        );
        if (normalizedFiles.includes("ohos")) {
          errors.push(
            `${rel}/package.json: blanket "ohos" in "files" risks leaking ohos/build or ohos/oh_modules; use explicit allowlist entries (ohos/src, ohos/Index.ets, etc.)`,
          );
        }
        const requiredOhosFiles = [
          "ohos/oh-package.json5",
          "ohos/hvigorfile.ts",
          "ohos/build-profile.json5",
          "ohos/Index.ets",
          "ohos/src",
        ];
        for (const reqEntry of requiredOhosFiles) {
          if (!normalizedFiles.includes(reqEntry)) {
            errors.push(`${rel}/package.json: publish "files" is missing required HAR entry "${reqEntry}"`);
          }
        }
      }
      if (!pkg.repository) {
        errors.push(`${rel}/package.json: missing "repository" metadata`);
      }
      if (pkg.publishConfig?.access !== "public") {
        errors.push(`${rel}/package.json: missing publishConfig.access = "public"`);
      }
      if (kind === "plugin") {
        const ohos = pkg.capacitor?.ohos;
        if (!ohos || !Array.isArray(ohos.plugins) || ohos.plugins.length === 0) {
          errors.push(`${rel}/package.json: missing capacitor.ohos.plugins manifest`);
        }
      }
      checkedNpm.push(pkg.name);
    }
  }

  const ohPkgCandidates = [path.join(dir, "oh-package.json5"), path.join(dir, "ohos", "oh-package.json5")];
  for (const ohPath of ohPkgCandidates) {
    if (!fs.existsSync(ohPath)) continue;
    const ohDir = path.dirname(ohPath);
    const raw = fs.readFileSync(ohPath, "utf8");
    const verMatch = /"version"\s*:\s*"([^"]+)"/.exec(raw);
    const nameMatch = /"name"\s*:\s*"([^"]+)"/.exec(raw);
    const descMatch = /"description"\s*:\s*"([^"]+)"/.exec(raw);
    const homeMatch = /"homepage"\s*:\s*"([^"]+)"/.exec(raw);
    const repoMatch = /"repository"\s*:\s*"([^"]+)"/.exec(raw);
    if (!nameMatch) {
      errors.push(`${path.relative(ROOT, ohPath)}: missing "name"`);
    }
    if (!verMatch || !SEMVER_RE.test(verMatch[1])) {
      errors.push(`${path.relative(ROOT, ohPath)}: invalid SemVer version "${verMatch?.[1] ?? ""}"`);
    }
    if (!descMatch || descMatch[1].includes("Please describe")) {
      errors.push(`${path.relative(ROOT, ohPath)}: missing or placeholder "description"`);
    }
    if (!homeMatch || !repoMatch) {
      errors.push(`${path.relative(ROOT, ohPath)}: missing "homepage" or "repository"`);
    }
    for (const reqFile of ["README.md", "CHANGELOG.md", "LICENSE"]) {
      const reqPath = path.join(ohDir, reqFile);
      if (!fs.existsSync(reqPath) || fs.readFileSync(reqPath, "utf8").trim().length < 20) {
        errors.push(`${path.relative(ROOT, ohDir)}: missing or empty ${reqFile} (required by OHPM Central)`);
      }
    }
    checkedOhpm.push(nameMatch?.[1] ?? rel);
  }
}

for (const dir of listDirs(path.join(ROOT, "packages"))) {
  checkPackage(dir, "package");
}
for (const dir of listDirs(path.join(ROOT, "plugins"))) {
  checkPackage(dir, "plugin");
}

// Run real pnpm pack on core packages & sample plugins and inspect tarballs for workspace:/build leaks
const packTargets = [
  "packages/core-types",
  "packages/templates",
  "packages/ohos-runtime",
  "packages/cli",
  "plugins/app",
  "plugins/live-update",
  "plugins/barcode-scanner",
];
const tmpPackDir = fs.mkdtempSync(path.join(os.tmpdir(), "ohos-cap-release-check-"));
try {
  for (const relTarget of packTargets) {
    const cwd = path.join(ROOT, relTarget);
    const before = new Set(fs.readdirSync(tmpPackDir));
    try {
      const bin = process.platform === "win32" ? "cmd.exe" : "pnpm";
      const cmdArgs =
        process.platform === "win32"
          ? ["/d", "/s", "/c", "pnpm", "pack", "--pack-destination", tmpPackDir]
          : ["pack", "--pack-destination", tmpPackDir];
      execFileSync(bin, cmdArgs, {
        cwd,
        stdio: "pipe",
      });
    } catch (err) {
      errors.push(`pnpm pack failed in ${relTarget}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    const created = fs.readdirSync(tmpPackDir).filter((f) => f.endsWith(".tgz") && !before.has(f));
    if (created.length !== 1) {
      errors.push(`${relTarget}: expected 1 tarball from pnpm pack, got ${created.length}`);
      continue;
    }
    const audit = auditTarball(path.join(tmpPackDir, created[0]));
    if (audit.hasWorkspaceLeak) {
      errors.push(`${relTarget}: packed package.json still contains "workspace:" protocol`);
    }
    if (audit.leaked.length > 0) {
      errors.push(
        `${relTarget}: tarball leaked ${audit.leaked.length} build/local artifact(s), e.g. ${audit.leaked.slice(0, 3).join(", ")}`,
      );
    }
  }
} finally {
  fs.rmSync(tmpPackDir, { recursive: true, force: true });
}

if (errors.length > 0) {
  console.error("Release readiness check FAILED:");
  for (const e of errors) console.error("  -", e);
  process.exit(1);
}

console.log(
  `Release readiness check PASSED: ${checkedNpm.length} npm packages, ${checkedOhpm.length} OHPM HARs, ${packTargets.length} pnpm pack tarball audits (0 leaks).`,
);
