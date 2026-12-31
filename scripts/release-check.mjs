import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

function listDirs(parent) {
  return fs
    .readdirSync(parent, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(parent, d.name))
    .sort();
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

// Run real npm pack --dry-run on core packages & sample plugins to guarantee valid publish tarballs
const packTargets = [
  "packages/core-types",
  "packages/templates",
  "packages/cli",
  "plugins/app",
  "plugins/live-update",
  "plugins/barcode-scanner",
];
for (const relTarget of packTargets) {
  const cwd = path.join(ROOT, relTarget);
  try {
    execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["pack", "--dry-run"], {
      cwd,
      stdio: "pipe",
      shell: process.platform === "win32",
    });
  } catch (err) {
    errors.push(`npm pack --dry-run failed in ${relTarget}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

if (errors.length > 0) {
  console.error("Release readiness check FAILED:");
  for (const e of errors) console.error("  -", e);
  process.exit(1);
}

console.log(
  `Release readiness check PASSED: ${checkedNpm.length} npm packages, ${checkedOhpm.length} OHPM HARs, ${packTargets.length} npm pack --dry-run verifications.`,
);
