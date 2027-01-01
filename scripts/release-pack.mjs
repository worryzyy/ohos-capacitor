import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = new Set(process.argv.slice(2));
const dryRun = !args.has("--publish");
const includeOhpm = !args.has("--npm-only");
const FORBIDDEN_TAR_ENTRY_RE =
  /(?:^|\/)(?:build|oh_modules|node_modules|\.hvigor|\.signing)\/|BuildProfile\.ets$|oh-package-lock\.json5$/i;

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
    path.join(ROOT, "packages", "ohos-runtime"),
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

const npmDirs = getNpmPublishOrder();
const ohpmDirs = getOhpmPublishOrder();
const errors = [];

console.log(`== ohos-capacitor Release Orchestrator (${dryRun ? "DRY-RUN" : "PUBLISH"}) ==`);
console.log(`NPM packages (topological order): ${npmDirs.length}`);
console.log(`OHPM HAR modules (topological order): ${ohpmDirs.length}`);

const tmpPackDir = dryRun ? fs.mkdtempSync(path.join(os.tmpdir(), "ohos-cap-release-pack-")) : null;
try {
  for (let i = 0; i < npmDirs.length; i++) {
    const dir = npmDirs[i];
    const rel = path.relative(ROOT, dir);
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
    const isRuntime = pkg.name === "@ohos-capacitor/runtime";
    const distDir = path.join(dir, "dist");
    if (!isRuntime && !fs.existsSync(distDir)) {
      errors.push(`${rel}: missing dist/ directory (run pnpm run build first)`);
      continue;
    }
    const cmdArgs = dryRun
      ? ["pack", "--pack-destination", tmpPackDir]
      : ["publish", "--access", "public", "--no-git-checks"];
    const before = dryRun ? new Set(fs.readdirSync(tmpPackDir)) : null;
    try {
      const bin = process.platform === "win32" ? "cmd.exe" : "pnpm";
      const execArgs = process.platform === "win32" ? ["/d", "/s", "/c", "pnpm", ...cmdArgs] : cmdArgs;
      execFileSync(bin, execArgs, {
        cwd: dir,
        stdio: "pipe",
      });
      if (dryRun) {
        const created = fs.readdirSync(tmpPackDir).filter((f) => f.endsWith(".tgz") && !before.has(f));
        if (created.length !== 1) {
          errors.push(`${pkg.name}: expected 1 tarball from pnpm pack, got ${created.length}`);
          continue;
        }
        const audit = auditTarball(path.join(tmpPackDir, created[0]));
        if (audit.hasWorkspaceLeak) {
          errors.push(`${pkg.name}: packed package.json contains "workspace:"`);
          continue;
        }
        if (audit.leaked.length > 0) {
          errors.push(`${pkg.name}: leaked build/local files (${audit.leaked.slice(0, 3).join(", ")})`);
          continue;
        }
      }
      console.log(`  [npm ${String(i + 1).padStart(2, "0")}/${npmDirs.length}] OK  ${pkg.name}@${pkg.version}`);
    } catch (err) {
      errors.push(`${pkg.name}: pnpm ${cmdArgs.join(" ")} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
} finally {
  if (tmpPackDir) {
    fs.rmSync(tmpPackDir, { recursive: true, force: true });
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
