// Runs only after both desktop jobs pass. Sign the final packages, including the DEB.
import { execFileSync } from "node:child_process";
import { readFileSync, copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const config = JSON.parse(readFileSync("src-tauri/tauri.conf.json"));
const { version } = config;
assert.match(version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
assert.equal(version, JSON.parse(readFileSync("package.json")).version);
assert(process.env.TAURI_SIGNING_PRIVATE_KEY, "Missing updater signing key");
const targets = {
  "windows-x86_64-nsis": ["nsis", "x64-setup.exe"],
  "windows-x86_64-msi": ["msi", "x64_en-US.msi"],
  "linux-x86_64-appimage": ["appimage", "amd64.AppImage"],
  "linux-x86_64-deb": ["deb", "amd64.deb"],
};
const platforms = {};
const base = "https://github.com/ncvq/ncvqRPC/releases/download/v" + version;
mkdirSync("release");
for (const [target, [folder, suffix]] of Object.entries(targets)) {
  const name = `ncvqRPC_${version}_${suffix}`;
  const file = "release/" + name;
  copyFileSync("packages/" + folder + "/" + name, file);
  execFileSync(
    "node_modules/.bin/tauri",
    ["signer", "sign", "--app-version", version, file],
    { stdio: "inherit" },
  );
  const signature = readFileSync(file + ".sig", "utf8").trim();
  platforms[target] = { url: base + "/" + name, signature };
}
const manifest = {
  version,
  notes: process.env.RELEASE_NOTES || "",
  pub_date: new Date().toISOString(),
  platforms,
};
writeFileSync("release/latest.json", JSON.stringify(manifest, null, 2) + "\n");
