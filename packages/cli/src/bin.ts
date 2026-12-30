#!/usr/bin/env node
import path from "node:path";
import { cmdAdd } from "./commands/add.js";
import { cmdBuild } from "./commands/build.js";
import { cmdCopy } from "./commands/copy.js";
import { cmdOpen } from "./commands/open.js";
import { cmdPluginCreate } from "./commands/plugin-create.js";
import { cmdRun } from "./commands/run.js";
import { cmdSync } from "./commands/sync.js";
import { cmdUpdate } from "./commands/update.js";
import { detectOhosToolchain } from "./toolchain.js";

function printHelp(): void {
  console.log(`ohos-cap — OpenHarmony Capacitor 8 Build & Runtime Engine CLI

Usage:
  ohos-cap <command> [options]

Commands:
  doctor            Inspect DevEco Studio, OpenHarmony SDK, hvigorw, ohpm, and hdc
  add               Scaffold Universal One-Multi OpenHarmony Stage Model project
  copy              Copy webDir bundle + sanitized capacitor.config.json into rawfile/public
  update            Run 4-layer plugin autolinking, registry codegen & manifest merge
  sync              Run copy + update + ohpm install
  build             Invoke hvigorw assembleHap / assembleApp
  run               Install & launch HAP on device/emulator via hdc (+ live-reload)
  open              Open ohos/ project in DevEco Studio
  plugin:create     Generate a pure ArkTS Capacitor plugin package scaffold

Common Options:
  --cwd <dir>       Web project root directory (default: current working directory)
  --force           Overwrite existing ohos/ directory (for add)
  --no-ohpm         Skip running ohpm install during add/update/sync
  --mode <m>        Build mode: debug | release (for build)
  --product <p>     Product name (default: default)
  --app             Build release/store .app bundle instead of .hap (for build)
  --target <id>     Target hdc device serial (for run)
  --no-build        Skip hvigorw build before install (for run)
  --live-reload <u> Enable hdc rport live-reload against dev server URL (for run)
  --logs            Stream filtered OhosCapacitor hilog output (for run)
`);
}

function getFlagValue(args: readonly string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  return undefined;
}

function cmdDoctor(jsonOut: boolean): number {
  const report = detectOhosToolchain();
  if (jsonOut) {
    console.log(JSON.stringify(report, null, 2));
    return report.issues.length === 0 ? 0 : 1;
  }
  console.log("== ohos-capacitor Toolchain Diagnostics ==");
  console.log(`  Platform : ${report.platform}`);
  console.log(`  Node.js  : ${report.nodeVersion}`);
  console.log(
    `  DevEco   : ${report.selectedDevEco ? `${report.selectedDevEco.version ?? "unknown"} (${report.selectedDevEco.root})` : "NOT FOUND"}`,
  );
  if (report.selectedDevEco?.sdk) {
    const s = report.selectedDevEco.sdk;
    console.log(
      `  OHOS SDK : API ${s.apiVersion} (${s.platformVersion ?? s.version}, ${s.releaseType ?? ""})`,
    );
  }
  console.log(`  hvigorw  : ${report.hvigorBin ?? "NOT FOUND"}`);
  console.log(`  ohpm     : ${report.ohpmBin ?? "NOT FOUND"}`);
  console.log(`  hdc      : ${report.hdcBin ?? "NOT FOUND"}`);
  if (report.devecoInstalls.length > 1) {
    console.log(
      `  Other SDKs detected: ${report.devecoInstalls
        .slice(1)
        .map((d) => `API ${d.sdk?.apiVersion ?? "?"} @ ${d.root}`)
        .join(" | ")}`,
    );
  }
  if (report.issues.length > 0) {
    console.log("\nIssues:");
    for (const i of report.issues) console.log(`  - ${i}`);
    return 1;
  }
  console.log("\nStatus: READY");
  return 0;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const cmd = args[0];

  if (!cmd || cmd === "-h" || cmd === "--help") {
    printHelp();
    return 0;
  }

  const cwd = path.resolve(getFlagValue(args, "--cwd") ?? process.cwd());

  switch (cmd) {
    case "doctor":
      return cmdDoctor(args.includes("--json"));

    case "add": {
      const res = await cmdAdd(cwd, {
        force: args.includes("--force"),
        skipSync: args.includes("--no-sync"),
        skipOhpm: args.includes("--no-ohpm"),
      });
      console.log(`Scaffolded OpenHarmony One-Multi project at ${res.ohosDir} (${res.filesWritten.length} files).`);
      if (res.syncResult) {
        console.log(`Autolinked ${res.syncResult.update.autolink.plugins.length} plugin(s).`);
      }
      return 0;
    }

    case "copy": {
      const res = await cmdCopy(cwd, {
        allowMissingWebDir: args.includes("--allow-missing-webdir"),
      });
      console.log(`Copied ${res.filesCopied} web asset(s) to ${res.publicDir}`);
      console.log(`Wrote sanitized config to ${res.rawfileConfigPath}`);
      return 0;
    }

    case "update": {
      const res = await cmdUpdate(cwd, {
        skipOhpm: args.includes("--no-ohpm"),
      });
      console.log(`Updated ${res.registryPath} (${res.autolink.plugins.length} plugin(s)).`);
      console.log(`Synced ${res.manifest.moduleJsonPath} (deviceTypes: [${res.manifest.deviceTypes.join(", ")}], permissions: ${res.manifest.totalPermissions}).`);
      for (const w of res.autolink.warnings) {
        console.warn(`Warning: ${w}`);
      }
      return 0;
    }

    case "sync": {
      const res = await cmdSync(cwd, {
        skipOhpm: args.includes("--no-ohpm"),
        allowMissingWebDir: args.includes("--allow-missing-webdir"),
      });
      console.log(`Synced web assets (${res.copy.filesCopied} files) and ${res.update.autolink.plugins.length} plugin(s).`);
      for (const w of res.update.autolink.warnings) {
        console.warn(`Warning: ${w}`);
      }
      return 0;
    }

    case "build": {
      const modeArg = getFlagValue(args, "--mode");
      const mode = modeArg === "release" ? "release" : "debug";
      const res = await cmdBuild(cwd, {
        mode,
        product: getFlagValue(args, "--product"),
        app: args.includes("--app"),
        daemon: args.includes("--daemon"),
      });
      for (const w of res.warnings) {
        console.warn(`Warning: ${w}`);
      }
      console.log(`Completed hvigorw ${res.task} (${res.mode}). Artifacts:`);
      for (const a of res.artifacts) {
        console.log(`  - ${a.filePath} (${a.sizeBytes} bytes)`);
      }
      return 0;
    }

    case "run": {
      const res = await cmdRun(cwd, {
        target: getFlagValue(args, "--target"),
        noBuild: args.includes("--no-build"),
        liveReloadUrl: getFlagValue(args, "--live-reload"),
        logs: args.includes("--logs"),
      });
      console.log(`Launched ${res.config.bundleName}/${res.launchedAbility} on ${res.target}`);
      return 0;
    }

    case "open": {
      const res = await cmdOpen(cwd);
      console.log(`Opened ${res.ohosDir} in ${res.executable}`);
      return 0;
    }

    case "plugin:create": {
      const pkgName = args[1];
      if (!pkgName || pkgName.startsWith("-")) {
        console.error("Usage: ohos-cap plugin:create <package-name> [--dir <path>] [--class-name <Name>] [--replaces <@capacitor/pkg>]");
        return 1;
      }
      const shortDir = pkgName.replace(/^@[^/]+\//, "");
      const targetDir = path.resolve(cwd, getFlagValue(args, "--dir") ?? shortDir);
      const res = cmdPluginCreate({
        packageName: pkgName,
        targetDir,
        className: getFlagValue(args, "--class-name"),
        replaces: getFlagValue(args, "--replaces"),
      });
      console.log(`Created pure ArkTS plugin "${res.packageName}" (${res.className}) at ${res.targetDir} (${res.filesWritten.length} files).`);
      return 0;
    }

    default:
      console.error(`Unknown command: ${cmd}`);
      printHelp();
      return 1;
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err: unknown) => {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
