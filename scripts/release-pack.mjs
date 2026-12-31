import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = new Set(process.argv.slice(2));
const dryRun = !args.has("--publish");
const includeOhpm = !args.has("--npm-only");

function listDirs(parent) {
  return fs
    .readdirSync(parent, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(parent, d.name))
    .sort();
}

function getNpmPublishOrder() {
  const coreOrder = [
    path.join(ROOT, "packages", "core-types"),
    path.join(ROOT, "packages", "templates"),
    path.join(ROOT, "packages", "cli"),
  ];
  const plugins = listDirs(path.join(ROOT, "plugins"));
  const all = [...coreOrder, ...plugins].filter((dir) => {
    const pkgPath = path.join(dir, "package.json");
    if (!fs.existsSync(pkgPath)) return false;
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    return !pkg.private;
  });
  return all;
}

function getOhpmPublishOrder() {
  const runtimeDir = path.join(ROOT, "packages", "ohos-runtime");
  const pluginOhosDirs = listDirs(path.join(ROOT, "plugins"))
    .map((d) => path.join(d, "ohos"))
    .filter((d) => fs.existsSync(path.join(d, "oh-package.json5")));
  return [runtimeDir, ...pluginOhosDirs];
}

const npmDirs = getNpmPublishOrder();
const ohpmDirs = getOhpmPublishOrder();
const errors = [];

console.log(`== ohos-capacitor Release Orchestrator (${dryRun ? "DRY-RUN" : "PUBLISH"}) ==`);
console.log(`NPM packages (topological order): ${npmDirs.length}`);
console.log(`OHPM HAR modules (topological order): ${ohpmDirs.length}`);

for (let i = 0; i < npmDirs.length; i++) {
  const dir = npmDirs[i];
  const rel = path.relative(ROOT, dir);
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
  const distDir = path.join(dir, "dist");
  if (!fs.existsSync(distDir)) {
    errors.push(`${rel}: missing dist/ directory (run pnpm run build first)`);
    continue;
  }
  const cmdArgs = dryRun ? ["pack", "--dry-run"] : ["publish", "--access", "public"];
  try {
    execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", cmdArgs, {
      cwd: dir,
      stdio: "pipe",
      shell: process.platform === "win32",
    });
    console.log(`  [npm ${String(i + 1).padStart(2, "0")}/${npmDirs.length}] OK  ${pkg.name}@${pkg.version}`);
  } catch (err) {
    errors.push(`${pkg.name}: npm ${cmdArgs.join(" ")} failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

if (includeOhpm) {
  for (let i = 0; i < ohpmDirs.length; i++) {
    const dir = ohpmDirs[i];
    const rel = path.relative(ROOT, dir);
    const ohPkgPath = path.join(dir, "oh-package.json5");
    const raw = fs.readFileSync(ohPkgPath, "utf8");
    const nameMatch = /"name"\s*:\s*"([^"]+)"/.exec(raw);
    const verMatch = /"version"\s*:\s*"([^"]+)"/.exec(raw);
    const mainMatch = /"main"\s*:\s*"([^"]+)"/.exec(raw);
    const modName = nameMatch?.[1] ?? rel;
    const modVer = verMatch?.[1] ?? "0.0.0";
    if (!mainMatch || !fs.existsSync(path.join(dir, mainMatch[1]))) {
      errors.push(`${rel}: missing OHPM main entrypoint "${mainMatch?.[1] ?? "<unset>"}"`);
      continue;
    }
    console.log(`  [har ${String(i + 1).padStart(2, "0")}/${ohpmDirs.length}] OK  ${modName}@${modVer}`);
  }
}

if (errors.length > 0) {
  console.error("\nRelease pack verification FAILED:");
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(
  `\nRelease orchestrator PASSED (${dryRun ? "dry-run" : "published"}): ${npmDirs.length} npm packages + ${includeOhpm ? ohpmDirs.length : 0} OHPM HAR modules verified in topological order.`,
);
