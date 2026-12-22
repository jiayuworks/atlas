import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

// The release ships the demo only. Private packs and locally installed
// dependencies are outside the distribution and may use other languages.
const root = fileURLToPath(new URL("../", import.meta.url));
const excluded = new Set([
  ".git",
  ".venv",
  "node_modules",
  "__pycache__",
  "build-local",
]);
const escaped =
  /\\u\{([a-fA-F\d]{1,6})\}|\\u([a-fA-F\d]{4})|\\U([a-fA-F\d]{8})|&#[xX]([a-fA-F\d]+);|&#(\d+);/g;

function containsCjk(text) {
  const decoded = text.replace(escaped, (raw, brace, short, long, hex, dec) => {
    const n = dec ? Number(dec) : parseInt(brace ?? short ?? long ?? hex, 16);
    return n <= 0x10ffff ? String.fromCodePoint(n) : raw;
  });
  if (/\p{Script=Han}/u.test(decoded)) return true;
  for (const char of decoded) {
    const n = char.codePointAt(0);
    if ((n >= 0x3000 && n <= 0x303f) || (n >= 0xff01 && n <= 0xff60))
      return true;
  }
  return false;
}

const errors = [];
let files = 0;
function scan(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    const path = relative(root, file);
    if (
      excluded.has(entry.name) ||
      (dir === join(root, "data") && entry.name !== "demo")
    )
      continue;
    if (containsCjk(entry.name)) errors.push(path + " (file name)");
    if (entry.isDirectory()) {
      scan(file);
      continue;
    }
    if (
      !entry.isFile() ||
      /\.(png|jpe?g|gif|webp|woff2?|ico|pyc)$/i.test(entry.name)
    )
      continue;
    const content = readFileSync(file, "utf8");
    files++;
    if (containsCjk(content)) {
      const line = content.split("\n").findIndex(containsCjk) + 1;
      errors.push(path + ":" + line);
    }
  }
}
scan(root);
if (errors.length) {
  console.error(
    "Unexpected Han characters or CJK punctuation in release files:\n" +
      errors.join("\n"),
  );
  process.exitCode = 1;
} else console.log("Release text check passed (" + files + " files).");
