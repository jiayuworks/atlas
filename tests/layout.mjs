import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 910, height: 880 },
    reducedMotion: "reduce",
  });
  await page.goto(pathToFileURL(resolve("offline/index.html")).href);
  await page.waitForSelector("#status", { state: "detached" });
  const problems = [];
  for (const region of [
    "Frostpeak",
    "Amberwood",
    "Duneshore",
    "Starfall",
    "Azuray",
    "Windmere",
    "Mistveil",
    "Duskport",
  ]) {
    await page.click("#search");
    await page.fill("#search", region);
    await page.keyboard.press("Enter");
    await page.waitForSelector("nav");
    for (const width of [910, 390, 320, 360, 375, 851, 1024, 1440]) {
      await page.setViewportSize({ width, height: 880 });
      for (const key of [
        "population",
        "overview",
        "team",
        "economy",
        "towns",
      ]) {
        const issues = await page.evaluate((key) => {
          document.querySelector('nav [data-view="' + key + '"]').click();
          const elements = document.querySelectorAll(
            "#panel, #panel nav,nav button,.sort,.sort button,.metric >div,.people button,.pairs>div,.yearlist,.townRow,.legend",
          );
          const errors = [];
          for (const el of elements)
            if (el.scrollWidth > el.clientWidth + 1)
              errors.push([
                el.className || el.tagName,
                el.scrollWidth - el.clientWidth,
              ]);
          const panels = document.querySelectorAll("nav button");
          if (
            panels.length !== 5 ||
            !document.querySelector('nav [aria-pressed="true"] span')
              .offsetWidth
          )
            errors.push("missing selection");
          return errors;
        }, key);
        if (issues.length) problems.push({ region, width, key, issues });
        if (
          region === "Frostpeak" &&
          process.env.SHOTS &&
          ((width === 910 && key !== "towns") ||
            ([320, 390].includes(width) && key === "population"))
        ) {
          await page.waitForTimeout(350);
          await page
            .locator("#panel")
            .screenshot({
              path: resolve(process.env.SHOTS, width + "-" + key + ".png"),
            });
        }
      }
    }
  }
  assert.deepEqual(problems, []);
  console.log("Responsive layout checks passed");
} finally {
  await browser.close();
}
