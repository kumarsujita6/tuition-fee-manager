import { readFile, writeFile, mkdir, rm, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const files = [
  "index.html",
  "style.css",
  "main.js",
  "forms.js",
  "views.js",
  "vault.js",
  "ledger.js",
  "ui.js",
  "reports.js",
  "exports.js",
  "icon.svg",
  "chevron.svg",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
];
await rm("dist", { recursive: true, force: true });
await mkdir("dist");
const hash = createHash("sha256");
for (const f of files) {
  const bytes = await readFile("app/" + f);
  hash.update(f).update(bytes);
  await copyFile("app/" + f, "dist/" + f);
}
const template = await readFile("scripts/sw-template.js", "utf8");
const version = hash.update(template).digest("hex").slice(0, 18);
await writeFile(
  "dist/sw.js",
  template
    .replace("__REVISION__", version)
    .replace("__ASSET_MANIFEST__", JSON.stringify(files)),
);
console.log(
  "Built " +
    files.length +
    " static assets and the offline worker, version " +
    version +
    ".",
);
