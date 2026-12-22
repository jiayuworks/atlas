import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  cpSync,
  rmSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { pathToFileURL } from "node:url";
import { basename, resolve } from "node:path";
import assert from "node:assert/strict";
const dir = mkdtempSync("data/check-"),
  name = basename(dir),
  out = "build-local/" + name;
try {
  cpSync("data/demo", dir, { recursive: true });
  const p = JSON.parse(readFileSync(dir + "/atlas.json"));
  cpSync("data/demo/z.png", dir + "/logo.png");
  p.appearance = "dark";
  p.accent = "#3a7985";
  p.title = "Atlas-" + name;
  const region = p.regions[2];
  region.gdp = [100, 85];
  region.name = "Moonport";
  p.regions.reverse();
  const person = p.people.find(
    (x) =>
      x.organizationId ===
      p.organizations.find((o) => o.regionId === region.id).id,
  );
  person.name = "Moon<Boat>";
  person.history.length = 1;
  p.people = [person];
  writeFileSync(dir + "/atlas.json", JSON.stringify(p));
  function build(pack) {
    execFileSync(
      process.execPath,
      ["node_modules/vite/bin/vite.js", "build", "--mode", "offline"],
      { env: { ...process.env, ATLAS_PACK: pack } },
    );
  }
  build(name);
  build("demo");
  assert.ok(!readFileSync("offline/index.html", "utf8").includes(p.title));
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(pathToFileURL(resolve(out, "offline/index.html")).href);
    await page.waitForSelector("#status", { state: "detached" });
    assert.equal(await page.title(), p.title);
    assert.equal(await page.getAttribute("html", "data-theme"), "dark");
    assert.ok(await page.isVisible("#home img"));
    assert.equal(
      await page.evaluate(() =>
        document.documentElement.style.getPropertyValue("--brand"),
      ),
      p.accent,
    );
    await page.click("#search");
    await page.fill("#search", region.name);
    await page.keyboard.press("Enter");
    await page.waitForSelector("[data-town]");
    assert.equal(await page.textContent("#panel h2"), region.name);
    assert.equal(await page.textContent(".gain"), "-15.0%");
    await page.click("[data-person]");
    await page.waitForSelector(".step.active");
    assert.equal(await page.textContent("#panel h2"), person.name);
    assert.equal(await page.locator(".step").count(), 1);
    assert.equal(
      await page.textContent("#trail text"),
      p.regions.find((x) => x.id === person.history[0].regionId).name,
    );
    await page.keyboard.press("Escape");
    assert.equal(await page.textContent("#panel h2"), region.name);
    assert.deepEqual(errors, []);
    console.log("Custom pack and demo isolation PASS");
  } finally {
    await browser.close();
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
  rmSync(out, { recursive: true, force: true });
}
