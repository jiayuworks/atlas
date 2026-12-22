function check(ok, path, reason) {
  if (!ok) throw Error(path + " — " + reason);
}
function list(items, path, min = 0) {
  check(
    Array.isArray(items) && items.length >= min,
    path,
    "Expected at least " + min + " entries",
  );
  return items;
}
function fields(item, path, ...names) {
  for (const key of names)
    check(
      typeof item?.[key] === "string" && item[key].trim(),
      path + "." + key,
      "Expected nonempty text",
    );
}
const point = (p) =>
  Array.isArray(p) &&
  p.length === 2 &&
  p.every((n, i) => Number.isFinite(n) && n >= 0 && n <= [4000, 3000][i]);
export function validate(pack, geometry) {
  check(pack?.version === 1, "version", "Only version 1 is supported");
  fields(
    pack,
    "atlas",
    "title",
    "description",
    "badge",
    "calendar",
    "currency",
  );
  check(Number.isSafeInteger(pack.year), "year", "Expected an integer year");
  if (pack.outlines !== undefined)
    list(pack.outlines, "outlines").forEach((line, i) => {
      list(line, "outlines[" + i + "]", 2).forEach((pt, j) =>
        check(
          point(pt),
          "outlines[" + i + "][" + j + "]",
          "Use a point inside the canvas",
        ),
      );
    });
  const ids = new Set(),
    regions = new Set(),
    organizations = new Set(),
    shapes = new Set();
  function register(item, path) {
    fields(item, path, "id", "name");
    check(
      /^[a-zA-Z][\w-]*$/.test(item.id) && !ids.has(item.id),
      path + ".id",
      "Invalid or duplicate ID " + item.id,
    );
    ids.add(item.id);
  }
  function area(item, path) {
    register(item, path);
    const key = "geometry." + item.id;
    shapes.add(item.id);
    list(geometry?.[item.id], key, 1).forEach((ring, i) => {
      const at = key + "[" + i + "]";
      list(ring, at, 3).forEach((p, j) =>
        check(point(p), at + "[" + j + "]", "Invalid or out-of-bounds point"),
      );
    });
  }
  list(pack.regions, "regions", 1).forEach((r, i) => {
    const at = "regions[" + i + "]";
    area(r, at);
    regions.add(r.id);
    fields(r, at, "summary", "subtitle");
    if (r.gdp !== null || r.population !== null) {
      check(
        Number.isFinite(r.population) && r.population > 0,
        at + ".population",
        "Expected a positive number",
      );
      list(r.gdp, at + ".gdp", 2).forEach((v, j) =>
        check(
          Number.isFinite(v) && v > 0,
          at + ".gdp[" + j + "]",
          "Expected a positive number",
        ),
      );
    }
    if (r.populationHistory !== undefined) {
      const seq = list(r.populationHistory, at + ".populationHistory", 2);
      check(
        seq.every((x) => Number.isFinite(x) && x > 0) &&
          seq.at(-1) === r.population,
        at + ".populationHistory",
        "Expected positive values ending at the current population",
      );
    }
    if (r.finance !== undefined)
      for (const field of ["revenue", "spending"]) {
        const v = r.finance?.[field];
        check(
          Number.isFinite(v) && v >= 0,
          at + ".finance." + field,
          "Expected a nonnegative number",
        );
      }
    if (r.industries !== undefined) {
      const sectors = list(r.industries, at + ".industries", 1);
      sectors.forEach((s, j) => {
        const path = at + ".industries[" + j + "]";
        fields(s, path, "name");
        check(
          Number.isFinite(s.share) && s.share >= 0 && s.share <= 100,
          path + ".share",
          "Expected a percentage from 0 to 100",
        );
      });
      check(
        Math.abs(sectors.reduce((a, s) => a + s.share, 0) - 100) < 0.01,
        at + ".industries",
        "Industry shares must total 100%",
      );
    }
    if (r.point !== undefined || !r.children?.length)
      check(point(r.point), at + ".point", "Invalid region anchor");
    list(r.children, at + ".children").forEach((town, j) => {
      const where = at + ".children[" + j + "]";
      area(town, where);
      check(
        town.children === undefined,
        where + ".children",
        "Two levels supported. Use a separate regional pack for deeper subdivisions.",
      );
      if (town.specialty !== undefined) fields(town, where, "specialty");
      for (const key of ["population", "gdp"])
        if (town[key] !== undefined)
          check(
            Number.isFinite(town[key]) && town[key] > 0,
            where + "." + key,
            "Expected a positive number",
          );
      check(point(town.point), where + ".point", "Invalid anchor");
    });
  });
  for (const key of Object.keys(geometry))
    check(shapes.has(key), "geometry." + key, "No matching region or district");
  list(pack.organizations, "organizations").forEach((o, i) => {
    const at = "organizations[" + i + "]";
    register(o, at);
    if (o.mission !== undefined) fields(o, at, "mission");
    organizations.add(o.id);
    check(
      regions.has(o.regionId),
      at + ".regionId",
      "Unknown region " + o.regionId,
    );
  });
  list(pack.people, "people").forEach((p, i) => {
    const at = "people[" + i + "]";
    register(p, at);
    fields(p, at, "role", "bio");
    if (p.specialty !== undefined) fields(p, at, "specialty");
    check(
      organizations.has(p.organizationId),
      at + ".organizationId",
      "Unknown organization " + p.organizationId,
    );
    list(p.history, at + ".history").forEach((e, j) => {
      const where = at + ".history[" + j + "]";
      fields(e, where, "label");
      if (e.organization !== undefined) fields(e, where, "organization");
      check(
        regions.has(e.regionId),
        where + ".regionId",
        "Unknown region " + e.regionId,
      );
      check(
        Number.isSafeInteger(e.year) &&
          e.year <= pack.year &&
          (!j || e.year >= p.history[j - 1].year),
        where + ".year",
        "Expected chronological entries up to the reporting year",
      );
    });
  });
}
