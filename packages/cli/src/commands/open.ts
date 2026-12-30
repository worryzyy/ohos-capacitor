import fs from "node:fs";
import { spawn } from "node:child_process";
import { loadCapacitorConfig } from "../config.js";
import { detectOhosToolchain } from "../toolchain.js";

export interface OpenCommandResult {
  ohosDir: string;
  executable: string;
}

export async function cmdOpen(projectRoot: string): Promise<OpenCommandResult> {
  const cfg = await loadCapacitorConfig(projectRoot);
  if (!fs.existsSync(cfg.ohosDir)) {
    throw new Error(
      `OpenHarmony project not found at "${cfg.ohosDir}". Run \`ohos-cap add\` first.`,
    );
  }
  const toolchain = detectOhosToolchain();
  const exe = toolchain.selectedDevEco?.executable;
  if (!exe) {
    throw new Error(
      "DevEco Studio executable not found. Set DEVECO_STUDIO_HOME or install DevEco Studio.",
    );
  }

  await new Promise<void>((resolve, reject) => {
    const child = spawn(exe, [cfg.ohosDir], {
      detached: true,
      stdio: "ignore",
    });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });

  return { ohosDir: cfg.ohosDir, executable: exe };
}
