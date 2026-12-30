import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const appRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(appRoot, "..", "..");
const distDir = path.join(appRoot, "dist");
const publicDir = path.join(appRoot, "public");
const builtMainPath = path.join(appRoot, "build-ts", "main.js");

const PLUGIN_SLUGS = [
  "app",
  "device",
  "filesystem",
  "keyboard",
  "network",
  "ohos-window",
  "preferences",
  "splash-screen",
  "status-bar",
];

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(path.join(distDir, "vendor"), { recursive: true });

// Copy static HTML/CSS/assets recursively
fs.cpSync(publicDir, distDir, { recursive: true });

// Copy compiled ES modules for all 9 workspace plugins into dist/vendor/<slug>/
for (const slug of PLUGIN_SLUGS) {
  const srcDist = path.join(repoRoot, "plugins", slug, "dist");
  const dstVendor = path.join(distDir, "vendor", slug);
  fs.mkdirSync(dstVendor, { recursive: true });
  for (const file of fs.readdirSync(srcDist)) {
    if (file.endsWith(".js")) {
      fs.copyFileSync(path.join(srcDist, file), path.join(dstVendor, file));
    }
  }
}

// Rewrite bare `@ohos-capacitor/<slug>` specifiers in built main.js to relative `./vendor/<slug>/index.js`
let mainJs = fs.readFileSync(builtMainPath, "utf8");
for (const slug of PLUGIN_SLUGS) {
  mainJs = mainJs.split(`"@ohos-capacitor/${slug}"`).join(`"./vendor/${slug}/index.js"`);
  mainJs = mainJs.split(`'@ohos-capacitor/${slug}'`).join(`"./vendor/${slug}/index.js"`);
}
fs.writeFileSync(path.join(distDir, "app.js"), mainJs, "utf8");
console.log("Bundled Kitchen Sink web app into", distDir);
