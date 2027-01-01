#!/usr/bin/env node
import path from "node:path";
import { cmdAdd } from "./commands/add.js";
import { cmdBuild } from "./commands/build.js";
import { cmdCopy } from "./commands/copy.js";
import { cmdMigrate } from "./commands/migrate.js";
import { cmdOpen } from "./commands/open.js";
import { cmdPluginCreate } from "./commands/plugin-create.js";
import { cmdRun } from "./commands/run.js";
import { cmdSign } from "./commands/sign.js";
import { cmdStudio } from "./commands/studio.js";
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
  studio            Launch visual local web workbench (devices, signing, 31 plugins, live logs & screen)
  sign              Cloud AGC auto-sign (--agc), offline OpenHarmony (--auto), discover (--discover), keygen (--gen-key), import (--import-from), sign HAP (--hap), or validate (--check)
  migrate           Wire official Capacitor CLI hooks (npx cap sync) & scaffold ohos/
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
        allowUnsigned: args.includes("--allow-unsigned"),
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

    case "studio": {
      const portRaw = getFlagValue(args, "--port");
      const port = portRaw ? Number(portRaw) : 4800;
      const handle = await cmdStudio(cwd, {
        port: Number.isFinite(port) && port >= 0 ? port : 4800,
        openBrowser: !args.includes("--no-open"),
      });
      console.log(`ohos-cap Studio running at ${handle.url}`);
      console.log(`Project: ${cwd}`);
      console.log("Press Ctrl+C to stop.");
      await new Promise<void>((resolve) => {
        const stop = () => {
          void handle.close().then(resolve);
        };
        process.once("SIGINT", stop);
        process.once("SIGTERM", stop);
      });
      return 0;
    }

    case "sign": {
      const rawType = getFlagValue(args, "--type");
      const res = await cmdSign(cwd, {
        check: args.includes("--check"),
        clear: args.includes("--clear"),
        discover: args.includes("--discover"),
        auto: args.includes("--auto"),
        agc: args.includes("--agc"),
        agcCredentials: getFlagValue(args, "--agc-credentials"),
        agcClientId: getFlagValue(args, "--agc-client-id"),
        agcClientSecret: getFlagValue(args, "--agc-client-secret"),
        agcAppId: getFlagValue(args, "--app-id"),
        agcBaseUrl: getFlagValue(args, "--agc-base-url"),
        agcProfileType: getFlagValue(args, "--profile-type") === "release" ? "release" : "debug",
        udid: getFlagValue(args, "--udid"),
        deviceName: getFlagValue(args, "--device-name"),
        csrPath: getFlagValue(args, "--csr"),
        genKey: args.includes("--gen-key"),
        importFrom: getFlagValue(args, "--import-from"),
        hapPath: getFlagValue(args, "--hap"),
        outHapPath: getFlagValue(args, "--out"),
        target: getFlagValue(args, "--target"),
        fromEnv: args.includes("--env"),
        name: getFlagValue(args, "--name"),
        product: getFlagValue(args, "--product"),
        type: rawType === "OpenHarmony" ? "OpenHarmony" : rawType === "HarmonyOS" ? "HarmonyOS" : undefined,
        certpath: getFlagValue(args, "--cert"),
        profile: getFlagValue(args, "--profile"),
        storeFile: getFlagValue(args, "--store"),
        keyAlias: getFlagValue(args, "--alias"),
        keyPassword: getFlagValue(args, "--key-password"),
        storePassword: getFlagValue(args, "--store-password"),
        signAlg: getFlagValue(args, "--alg"),
        subject: getFlagValue(args, "--subject"),
        skipFileCheck: args.includes("--skip-file-check"),
      });
      for (const note of res.notes) {
        console.log(note);
      }
      if (res.mode === "discover" || (res.mode === "auto" && res.discoveredProfiles)) {
        const list = res.discoveredProfiles ?? [];
        if (list.length > 0) {
          console.log(`\nLocal ~/.ohos/config profiles (${list.length}):`);
          for (const p of list) {
            const flags = [
              p.profileType ?? "unknown",
              p.expired ? "EXPIRED" : `exp:${p.notAfterIso ?? "?"}`,
              p.matchesProjectBundle ? "BUNDLE_MATCH" : "",
              p.matchesTargetUdid ? "UDID_OK" : "",
            ].filter(Boolean);
            console.log(`  - ${p.bundleName ?? "<unknown>"} [${flags.join(" | ")}] (${path.basename(p.profilePath)})`);
          }
        }
        if (res.issues.length > 0) {
          console.error("\nSigning Action Required:");
          for (const issue of res.issues) {
            console.error(`  - ${issue}`);
          }
          return 1;
        }
        return 0;
      }
      if (res.mode === "check") {
        if (!res.valid) {
          console.error(`Signing check FAILED (${res.buildProfilePath}):`);
          for (const issue of res.issues) {
            console.error(`  - ${issue}`);
          }
          return 1;
        }
        console.log(`Signing check PASSED: ${res.signingConfigCount} valid signingConfig(s) in ${res.buildProfilePath}`);
        return 0;
      }
      if (res.mode === "clear") {
        return 0;
      }
      if (res.mode === "sign-hap" && res.signedHapPath) {
        return 0;
      }
      if (res.mode === "gen-key") {
        return 0;
      }
      console.log(`Configured signingConfig "${res.configuredName}" in ${res.buildProfilePath} (${res.signingConfigCount} total).`);
      return 0;
    }

    case "migrate": {
      const res = await cmdMigrate(cwd, {
        hooksOnly: args.includes("--hooks-only"),
        dryRun: args.includes("--dry-run"),
        skipOhpm: args.includes("--no-ohpm"),
        force: args.includes("--force"),
      });
      const changedHooks = res.hooks.filter((h) => h.changed);
      console.log(
        `Capacitor CLI hooks in ${res.packageJsonPath}: ${changedHooks.length} updated (${res.hooks.length} total).`,
      );
      for (const h of res.hooks) {
        console.log(`  - ${h.hook}: ${h.after}${h.changed ? " [updated]" : " [ok]"}`);
      }
      if (res.mappedUpstreamPlugins.length > 0) {
        console.log(`Auto-mapped upstream plugins (${res.mappedUpstreamPlugins.length}):`);
        for (const m of res.mappedUpstreamPlugins) {
          console.log(`  - ${m}`);
        }
      }
      if (res.scaffolded && res.addResult) {
        console.log(`Scaffolded ohos/ project at ${res.addResult.ohosDir}.`);
      }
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
