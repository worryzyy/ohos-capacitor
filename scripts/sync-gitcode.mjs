#!/usr/bin/env node
/**
 * Sync the current working tree snapshot to the `gitcode` mirror branch
 * using a Chinese Conventional Commit message (for GitCode / AtomGit),
 * while keeping `main` strictly English Conventional Commits (for GitHub).
 *
 * Usage:
 *   pnpm run gitcode:commit -- "feat(repo): 初始化 ohos-capacitor 开源构建引擎仓库"
 */
import { execFileSync } from "node:child_process";

const CONVENTIONAL_RE = /^(feat|fix|docs|refactor|perf|test|build|ci|chore)(\([a-z0-9_-]+\))?!?: .+/;

function git(args, opts = {}) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], ...opts }).trim();
}

const rawArgs = process.argv.slice(2).filter((a) => a !== "--");
const message = rawArgs.join(" ").trim();

if (!message) {
  console.error('Usage: pnpm run gitcode:commit -- "<type>(<scope>): <中文提交说明>"');
  process.exit(1);
}
if (!CONVENTIONAL_RE.test(message)) {
  console.error(`Commit message must follow Conventional Commits (e.g. "feat(runtime): ..."). Got: ${message}`);
  process.exit(1);
}

const dirty = git(["status", "--porcelain"]);
if (dirty) {
  console.error("Working tree has uncommitted changes. Commit on `main` first before mirroring to `gitcode`.");
  process.exit(1);
}

const treeSha = git(["rev-parse", "HEAD^{tree}"]);
let parentArgs = [];
try {
  const prev = git(["rev-parse", "--verify", "refs/heads/gitcode"]);
  parentArgs = ["-p", prev];
} catch {
  // First mirror commit on `gitcode` branch
}

const commitSha = git(["commit-tree", treeSha, ...parentArgs, "-m", message]);
git(["update-ref", "refs/heads/gitcode", commitSha]);
console.log(`Updated branch 'gitcode' -> ${commitSha.slice(0, 8)} (${message})`);
