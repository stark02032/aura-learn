import { modules } from "./build.mjs";
import JSZip from "jszip";
import fs from "node:fs";
import path from "node:path";

const files = [
  ".gitignore",
  ".gitattributes",
  ".github/dependabot.yml",
  ".github/pull_request_template.md",
  "GUIDE.md",
  "PRIVACY.md",
  "SECURITY.md",
  ".github/workflows/test.yml",
  "README.md",
  "LICENSE",
  "CONTRIBUTING.md",
  "package.json",
  "package-lock.json",
  "Start Aura Learn.command",
  "Start Aura Learn.cmd",
  "Start Aura Learn.sh",
  "Aura Learn.webloc",
  "install-mac.py",
  "server.mjs",
  "acp.mjs",
  "media.mjs",
  "media.py",
  "pair.mjs",
  "pairing.mjs",
  "build.mjs",
  "release.mjs",
  "test.mjs",
  "run-tests.mjs",
  "acp-test.mjs",
  "privacy-test.mjs",
  "recovery-test.mjs",
  "mock-provider.mjs",
  "public/index.html",
  "public/style.css",
  "public/app.js",
  ...modules.map((name) => "src/" + name + ".js"),
];
const zip = new JSZip();
for (const file of files) {
  if (
    !fs.lstatSync(file).isFile() ||
    fs.realpathSync(file) !== path.resolve(file)
  )
    throw Error("Unexpected release path " + file);
  const executable = /\.(sh|command)$/.test(file);
  zip.file("aura-learn/" + file, fs.readFileSync(file), {
    unixPermissions: executable ? 0o100755 : 0o100644,
  });
}
const bytes = await zip.generateAsync({
  type: "nodebuffer",
  platform: "UNIX",
  compression: "DEFLATE",
});
const checked = await JSZip.loadAsync(bytes, { checkCRC32: true });
for (const file of files)
  if (!checked.file("aura-learn/" + file)) throw Error("Missing " + file);
fs.writeFileSync("aura-learn-source.zip", bytes);
console.log(
  "Packaged " + files.length + " source files in aura-learn-source.zip",
);
