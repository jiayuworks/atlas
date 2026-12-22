import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const pack = process.argv[2];
const geo = JSON.parse(readFileSync("data/" + pack + "/geometry.json"));
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 1400, height: 900 },
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.goto(
    pathToFileURL(resolve("build-local", pack, "offline/index.html")).href,
  );
  await p.waitForSelector("#status", { state: "detached" });
  await p.waitForTimeout(550);
  const center = (ring) =>
    [0, 1].map((axis) => {
      const nums = ring.map((p) => p[axis]);
      return (Math.min(...nums) + Math.max(...nums)) / 2;
    });
  const screen = ([x, y]) => [
    700 + ((x - 2000) * 900) / 2480,
    450 + ((y - 1450) * 900) / 2480,
  ];
  if (process.env.SHOTS)
    await p.screenshot({ path: resolve(process.env.SHOTS, "imported.png") });
  await p.mouse.click(...screen(center(geo.west[1])));
  await p.waitForTimeout(500);
  assert.equal(await p.isVisible("#panel"), false);
  await p.mouse.click(...screen(center(geo.east[1])));
  await p.waitForSelector("#panel h2");
  assert.equal(await p.textContent("#panel h2"), "Whitepeak");
  assert.equal(await p.locator(".metric").count(), 0);
  await p.keyboard.press("Escape");
  await p.waitForTimeout(600);
  await p.mouse.click(...screen(center(geo.south[0])));
  await p.waitForSelector("[data-town]");
  assert.equal(await p.textContent("#panel h2"), "Pineshade");
  await p.click('[data-town="1"]');
  await p.waitForSelector("#focusLabel");
  assert.equal(await p.textContent("#focusLabel"), "Pine Bay");
  assert.deepEqual(errors, []);
  console.log("Lake, offshore island, region, town and empty statistics PASS");
} finally {
  await browser.close();
}
