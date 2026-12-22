import atlas from "@pack/atlas.json";
import geometry from "@pack/geometry.json";
import { validate } from "./schema.js";
validate(atlas, geometry);
export const pack = atlas;
export const regions = pack.regions.map((r) => [r.name, geometry[r.id]]);
export const districts = pack.regions.map((r) =>
  r.children.map((t) => [t.name, t.point, geometry[t.id]]),
);
export const anchors = pack.regions.map((r) => r.point ?? r.children[0].point);
export const stories = pack.regions.map((r) => r.summary);
export const biomes = pack.regions.map((r) => r.subtitle);
const indices = new Map(pack.regions.map((r, i) => [r.id, i]));
const orgs = new Map(pack.organizations.map((o) => [o.id, o]));
export const people = regions.map(() => []);
for (const person of pack.people) {
  const org = orgs.get(person.organizationId);
  people[indices.get(org.regionId)].push({
    ...person,
    organization: org.name,
    stops: person.history.map((e) => indices.get(e.regionId)),
  });
}
export const stats = pack.regions.map(({ population: p, gdp }) => {
  if (gdp === null) return null;
  const g = gdp.at(-1);
  return { g, p, rate: (g / gdp.at(-2) - 1) * 100, values: gdp };
});
export const rank = (i, key) =>
  1 + stats.filter((s) => s && s[key] > stats[i][key]).length;
