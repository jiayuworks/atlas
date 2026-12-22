import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { readPack } from "../tools/pack.mjs";
test("Starter preserves the map, drops statistics and refuses overwrites", () => {
  const name = "starter-" + randomUUID();
  const create = () =>
    spawnSync(process.execPath, ["tools/new-pack.mjs", name, "--empty"], {
      encoding: "utf8",
    });
  try {
    const made = create();
    assert.equal(made.status, 0, made.stderr);
    const { dir, pack } = readPack(name);
    assert.equal(pack.title, name);
    assert.equal(pack.people.length + pack.organizations.length, 0);
    assert.ok(
      pack.regions.every((r) => r.gdp === null && r.population === null),
    );
    assert.notEqual(create().status, 0);
    const save = () => writeFileSync(dir + "/atlas.json", JSON.stringify(pack));
    pack.accent = "not-a-color";
    save();
    assert.throws(() => readPack(name), /accent/);
    pack.accent = "#526478";
    pack.regions[0].children[0].children = [];
    save();
    assert.throws(() => readPack(name), /Two levels/);
  } finally {
    rmSync("data/" + name, { recursive: true, force: true });
  }
});
