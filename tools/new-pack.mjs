import { copyFileSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { readPack } from "./pack.mjs";
const [name, mode] = process.argv.slice(2);
if (
  !name ||
  !/^[a-zA-Z][\w-]*$/.test(name) ||
  (mode && mode !== "--empty") ||
  process.argv.length > 4
) {
  console.error("Usage: npm run create:pack -- mymap [--empty]");
  process.exit(1);
}
const { dir, pack } = readPack("demo");
const target = join("data", name);
try {
  mkdirSync(target);
} catch (e) {
  console.error(
    e.code === "EEXIST" ? "Pack already exists. Choose a new name." : e.message,
  );
  process.exit(1);
}
try {
  for (const f of ["map.jpg", "z.png", "geometry.json"])
    copyFileSync(join(dir, f), join(target, f));
  if (mode) {
    pack.people = [];
    pack.organizations = [];
    for (const r of pack.regions) {
      r.gdp = r.population = null;
      delete r.industries;
      delete r.finance;
      delete r.populationHistory;
      r.children = r.children.map(({ id, name, point }) => ({
        id,
        name,
        point,
      }));
    }
  }
  pack.title = name;
  pack.accent = "#146BD2";
  pack.appearance = "system";
  writeFileSync(
    join(target, "atlas.json"),
    JSON.stringify(pack, null, 2) + "\n",
  );
  readPack(name);
  console.log(
    "Created " +
      target +
      "/atlas.json\nPreview: ATLAS_PACK=" +
      name +
      " npm run dev",
  );
} catch (e) {
  rmSync(target, { recursive: true, force: true });
  throw e;
}
