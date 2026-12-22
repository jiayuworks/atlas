import test from "node:test";
import assert from "node:assert/strict";
import { readPack } from "../tools/pack.mjs";
import { validate } from "../src/schema.js";
import geometry from "../data/demo/geometry.json" with { type: "json" };
const { pack } = readPack("demo");
test("reordering regions, shorter histories and declining GDP", () => {
  const p = structuredClone(pack);
  p.regions.reverse();
  p.regions[0].gdp = [10, 9];
  p.people[0].history.length = 1;
  p.people[1].history = [];
  validate(p, geometry);
});
test("a pack without people or organizations is valid", () =>
  validate({ ...pack, people: [], organizations: [] }, geometry));
for (const [field, change] of [
  ["regions[1].id", (p) => (p.regions[1].id = p.regions[0].id)],
  ["regions[0].population", (p) => (p.regions[0].population = 0)],
  [
    "regions[0].children[0].point",
    (p) => (p.regions[0].children[0].point = [5000, 0]),
  ],
  [
    "organizations[0].regionId",
    (p) => (p.organizations[0].regionId = "missing"),
  ],
  ["people[0].organizationId", (p) => (p.people[0].organizationId = "missing")],
  [
    "people[0].history[0].regionId",
    (p) => (p.people[0].history[0].regionId = "missing"),
  ],
  ["people[0].history[1].year", (p) => (p.people[0].history[1].year = 1)],
])
  test("reports " + field, () => {
    const p = structuredClone(pack);
    change(p);
    assert.throws(
      () => validate(p, geometry),
      (err) => err.message.startsWith(field),
    );
  });
test("missing geometry", () =>
  assert.throws(() => validate(pack, {}), /geometry.r1/));
test("pack selector only accepts names", () =>
  assert.throws(() => readPack("../demo"), /ATLAS_PACK/));
test("all sample towns reconcile with regional totals", () => {
  for (const r of pack.regions) {
    for (const field of ["population", "gdp"]) {
      const total = r.children.reduce((total, t) => total + t[field], 0);
      assert.ok(
        Math.abs(total - (field === "gdp" ? r.gdp.at(-1) : r.population)) <
          0.001,
      );
    }
  }
});
for (const [key, change] of [
  ["industries", (r) => (r.industries[0].share = 0)],
  ["populationHistory", (r) => r.populationHistory.pop()],
  ["finance", (r) => (r.finance.revenue = -1)],
  ["children", (r) => (r.children[1].gdp = "42")],
])
  test("reports invalid " + key, () => {
    const sample = structuredClone(pack);
    change(sample.regions[0]);
    assert.throws(
      () => validate(sample, geometry),
      (e) => e.message.includes(key),
    );
  });
test("Default interface and sample data contain no Han characters", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  for (const file of [
    "index.html",
    "data/demo/atlas.json",
    ...readdirSync("src")
      .filter((x) => /\.(js|css)$/.test(x))
      .map((x) => "src/" + x),
  ]) {
    assert.equal(
      /\p{Script=Han}/u.test(readFileSync(file, "utf8")),
      false,
      file,
    );
  }
});
