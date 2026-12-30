import fs from "node:fs";
import path from "node:path";
import { writeSanitizedRawfileConfig } from "../codegen.js";
import { loadCapacitorConfig, type ResolvedOhosConfig } from "../config.js";
import { runPackageHookIfPresent } from "./exec-utils.js";

export interface CopyCommandOptions {
  allowMissingWebDir?: boolean;
  skipHooks?: boolean;
}

export interface CopyCommandResult {
  config: ResolvedOhosConfig;
  publicDir: string;
  rawfileConfigPath: string;
  filesCopied: number;
  skippedSymlinks: string[];
  webDirMissing: boolean;
}

function isInsideDir(baseDir: string, candidate: string): boolean {
  const rel = path.relative(baseDir, candidate);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function copyDirectorySafely(
  projectRoot: string,
  srcRoot: string,
  destRoot: string,
): { filesCopied: number; skippedSymlinks: string[] } {
  const canonicalProjectRoot = fs.realpathSync(projectRoot);
  const canonicalSrcRoot = fs.realpathSync(srcRoot);
  if (!isInsideDir(canonicalProjectRoot, canonicalSrcRoot) || canonicalSrcRoot === canonicalProjectRoot) {
    throw new Error(
      `Security error: webDir "${srcRoot}" resolves outside project root "${canonicalProjectRoot}".`,
    );
  }
  const resolvedDest = path.resolve(destRoot);
  if (isInsideDir(canonicalSrcRoot, resolvedDest) || isInsideDir(resolvedDest, canonicalSrcRoot)) {
    throw new Error(
      `Invalid webDir: "${srcRoot}" overlaps destination "${destRoot}".`,
    );
  }

  fs.rmSync(destRoot, { recursive: true, force: true });
  fs.mkdirSync(destRoot, { recursive: true });

  let filesCopied = 0;
  const skippedSymlinks: string[] = [];
  const visitedDirs = new Set<string>([canonicalSrcRoot]);

  const walk = (srcCurrent: string, destCurrent: string): void => {
    const entries = fs.readdirSync(srcCurrent, { withFileTypes: true });
    for (const entry of entries) {
      const srcPath = path.join(srcCurrent, entry.name);
      const dstPath = path.join(destCurrent, entry.name);
      const stat = fs.lstatSync(srcPath);

      if (stat.isSymbolicLink()) {
        // Guard against symlink traversal outside webDir AND cyclic directory symlinks
        let targetReal: string;
        try {
          targetReal = fs.realpathSync(srcPath);
        } catch {
          skippedSymlinks.push(srcPath);
          continue;
        }
        if (!isInsideDir(canonicalSrcRoot, targetReal)) {
          skippedSymlinks.push(srcPath);
          continue;
        }
        const targetStat = fs.statSync(targetReal);
        if (targetStat.isDirectory()) {
          if (visitedDirs.has(targetReal)) {
            skippedSymlinks.push(srcPath);
            continue;
          }
          visitedDirs.add(targetReal);
          fs.mkdirSync(dstPath, { recursive: true });
          walk(targetReal, dstPath);
        } else if (targetStat.isFile()) {
          fs.mkdirSync(path.dirname(dstPath), { recursive: true });
          fs.copyFileSync(targetReal, dstPath);
          filesCopied += 1;
        }
        continue;
      }

      if (stat.isDirectory()) {
        const realDir = fs.realpathSync(srcPath);
        if (visitedDirs.has(realDir)) {
          continue;
        }
        visitedDirs.add(realDir);
        fs.mkdirSync(dstPath, { recursive: true });
        walk(srcPath, dstPath);
      } else if (stat.isFile()) {
        fs.mkdirSync(path.dirname(dstPath), { recursive: true });
        fs.copyFileSync(srcPath, dstPath);
        filesCopied += 1;
      }
    }
  };

  walk(canonicalSrcRoot, destRoot);
  return { filesCopied, skippedSymlinks };
}

export async function cmdCopy(
  projectRoot: string,
  options: CopyCommandOptions = {},
): Promise<CopyCommandResult> {
  const cfg = await loadCapacitorConfig(projectRoot);
  if (!fs.existsSync(cfg.ohosDir)) {
    throw new Error(
      `OpenHarmony project not found at "${cfg.ohosDir}". Run \`ohos-cap add\` first.`,
    );
  }

  if (!options.skipHooks) {
    await runPackageHookIfPresent(cfg.rootDir, "capacitor:copy:before");
  }

  const publicDir = path.join(cfg.ohosDir, "entry", "src", "main", "resources", "rawfile", "public");
  let filesCopied = 0;
  let skippedSymlinks: string[] = [];
  let webDirMissing = false;

  if (!fs.existsSync(cfg.webDirAbs)) {
    if (!options.allowMissingWebDir) {
      throw new Error(
        `Web assets directory "${cfg.webDir}" (${cfg.webDirAbs}) does not exist. Build your web app first.`,
      );
    }
    webDirMissing = true;
  } else {
    const res = copyDirectorySafely(cfg.rootDir, cfg.webDirAbs, publicDir);
    filesCopied = res.filesCopied;
    skippedSymlinks = res.skippedSymlinks;
  }

  const rawfileConfigPath = writeSanitizedRawfileConfig(cfg);

  if (!options.skipHooks) {
    await runPackageHookIfPresent(cfg.rootDir, "capacitor:copy:after");
  }

  return {
    config: cfg,
    publicDir,
    rawfileConfigPath,
    filesCopied,
    skippedSymlinks,
    webDirMissing,
  };
}
