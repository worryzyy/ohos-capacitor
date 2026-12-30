#!/usr/bin/env node
import { detectOhosToolchain } from "./toolchain.js";

const COMMANDS = new Set([
  "doctor",
  "add",
  "copy",
  "update",
  "sync",
  "build",
  "run",
  "open",
  "plugin:create",
]);

function printHelp(): void {
  console.log(`ohos-cap — OpenHarmony Capacitor 8 Build & Runtime Engine CLI

Usage:
  ohos-cap <command> [options]

Commands:
  doctor            Inspect DevEco Studio, OpenHarmony SDK, hvigorw, ohpm, and hdc
  add               Scaffold Universal One-Multi OpenHarmony Stage Model project
  copy              Copy webDir bundle + capacitor.config.json into rawfile/public
  update            Run 4-layer plugin autolinking, registry codegen & manifest merge
  sync              Run copy + update + ohpm install
  build             Invoke hvigorw assembleHap / assembleApp
  run               Install & launch HAP on device/emulator via hdc (+ live-reload)
  open              Open ohos/ project in DevEco Studio
  plugin:create     Generate a pure ArkTS Capacitor plugin package scaffold
`);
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
  console.log(`  DevEco   : ${report.selectedDevEco ? `${report.selectedDevEco.version ?? "unknown"} (${report.selectedDevEco.root})` : "NOT FOUND"}`);
  if (report.selectedDevEco?.sdk) {
    const s = report.selectedDevEco.sdk;
    console.log(`  OHOS SDK : API ${s.apiVersion} (${s.platformVersion ?? s.version}, ${s.releaseType ?? ""})`);
  }
  console.log(`  hvigorw  : ${report.hvigorBin ?? "NOT FOUND"}`);
  console.log(`  ohpm     : ${report.ohpmBin ?? "NOT FOUND"}`);
  console.log(`  hdc      : ${report.hdcBin ?? "NOT FOUND"}`);
  if (report.devecoInstalls.length > 1) {
    console.log(`  Other SDKs detected: ${report.devecoInstalls.slice(1).map((d) => `API ${d.sdk?.apiVersion ?? "?"} @ ${d.root}`).join(" | ")}`);
  }
  if (report.issues.length > 0) {
    console.log("\nIssues:");
    for (const i of report.issues) console.log(`  - ${i}`);
    return 1;
  }
  console.log("\nStatus: READY");
  return 0;
}

const args = process.argv.slice(2);
const cmd = args[0];

if (!cmd || cmd === "-h" || cmd === "--help") {
  printHelp();
  process.exit(0);
}
if (!COMMANDS.has(cmd)) {
  console.error(`Unknown command: ${cmd}`);
  printHelp();
  process.exit(1);
}

if (cmd === "doctor") {
  process.exit(cmdDoctor(args.includes("--json")));
}

console.error(`Command '${cmd}' is scheduled for implementation in the engine build DAG.`);
process.exit(2);
