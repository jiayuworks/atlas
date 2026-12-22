const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { resolve } = require("node:path");
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    p.setDefaultTimeout(12000);
    const errors = [];
    p.on("pageerror", (e) => {
      console.error(e);
      errors.push(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.error(m.text().slice(0, 140));
    });
    p.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    const shot = async (n) => {
      if (process.env.SHOTS)
        await p.screenshot({ path: resolve(process.env.SHOTS, n + ".png") });
    };
    await p.goto(pathToFileURL(resolve("offline/index.html")).href);
    await p.waitForSelector("#status", { state: "detached" });
    await p.waitForTimeout(700);
    assert.equal(await p.title(), "Atlas");
    assert.equal(await p.textContent("#home span"), "Atlas");
    assert.equal(await p.textContent("#about h2"), "Atlas");
    assert.equal(await p.getAttribute("html", "lang"), "en");
    await shot("world");
    await p.mouse.move(680, 325);
    await p.waitForSelector("#panel h2");
    await shot("hover");
    await p.mouse.click(680, 325);
    await p.waitForSelector("[data-town]");
    await p.waitForTimeout(1000);
    assert.match(await p.innerText("#panel"), /23.4B LUM/);
    assert.match(await p.innerText("#panel"), /920,000/);
    await shot("region");
    await p.click('[data-town="1"]');
    await p.waitForSelector("#focusLabel");
    await p.click('[data-person="0"]');
    await p.waitForSelector(".step:nth-of-type(3).active");
    await shot("route");
    await p.click("#play");
    await p.waitForFunction(
      () => document.querySelector("#play").textContent === "Pause",
    );
    await p.click("#play");
    await p.waitForFunction(
      () => document.querySelector("#play").textContent === "Resume",
    );
    await p.click(".step:first-child");
    await p.waitForSelector(".resume");
    assert.equal(await p.textContent("#panel h2"), "Duskport");
    await p.click(".resume");
    assert.equal(await p.textContent("#panel h2"), "Milo");
    await p.keyboard.press("Escape");
    await p.waitForSelector("[data-town]");
    const tab = (key) => p.click('nav [data-view="' + key + '"]');
    await tab("team");
    assert.equal(await p.locator("[data-person]").count(), 8);
    await p.waitForTimeout(950);
    assert.equal(await p.locator(".people .avatar svg").count(), 8);
    await shot("team");
    await p.click('[data-person="4"]');
    await p.keyboard.press("Escape");
    assert.equal(await p.locator("[data-person]").count(), 8);
    await tab("economy");
    await p.waitForTimeout(900);
    assert.equal(await p.locator(".legend i").count(), 4);
    const checkYears = async () =>
      assert.deepEqual(await p.locator(".yearlist small").allTextContents(), [
        "127",
        "128",
        "129",
        "130",
        "131",
        "132",
      ]);
    await checkYears();
    await shot("economy");
    await tab("population");
    assert.equal(await p.locator(".yearlist button").count(), 6);
    await checkYears();
    await p.click(".yearlist button:first-child");
    assert.match(await p.textContent(".history output"), /Year 127/);
    await p.click(".yearlist button:last-child");
    assert.match(
      await p.textContent(".history output"),
      /Year 132.*920 Thousands/,
    );
    await shot("population");
    await tab("towns");
    await p.click('[data-sort="average"]');
    assert.equal(
      await p.textContent(".townRow:first-of-type b"),
      "Starfall Bay",
    );
    await p.click(".townRow:first-of-type");
    await p.waitForFunction(
      () =>
        document.querySelector("#focusLabel").textContent === "Starfall Bay",
    );
    await shot("compare");
    await p.click("#home");
    await p.click("#gear");
    await p.click("#names");
    await p.waitForTimeout(900);
    await shot("settings");
    await p.click("#info");
    await shot("about");
    await p.click("#dismiss");
    await p.click("#names");
    await p.click("#solid");
    await p.click("#gear");
    await p.waitForTimeout(1200);
    await shot("relief");
    await p.click("#gear");
    await p.click('[data-mode="dark"]');
    await p.click("#gear");
    await p.waitForTimeout(450);
    assert.equal(await p.getAttribute("html", "data-theme"), "dark");
    await shot("night");
    await p.click("#search");
    await p.fill("#search", "Starfall");
    await p.keyboard.press("Enter");
    await tab("economy");
    await p.waitForTimeout(1000);
    await shot("night-region");
    await p.click("#home");
    await p.click("#gear");
    await p.click('[data-mode="light"]');
    await p.click("#gear");
    await p.setViewportSize({ width: 390, height: 844 });
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.click("#search");
    await p.fill("#search", "Frostpeak");
    await p.keyboard.press("Enter");
    await p.waitForSelector("[data-town]");
    await p.waitForTimeout(500);
    await shot("mobile");
    assert.equal(await p.textContent("#panel h2"), "Frostpeak");
    const search = async (q) => {
      await p.click("#search");
      await p.fill("#search", q);
      await p.keyboard.press("Enter");
    };
    await search("milo");
    assert.equal(await p.textContent("#panel h2"), "Milo");
    await search("Starfall Vale");
    await p.waitForFunction(
      () =>
        document.querySelector("#focusLabel").textContent === "Starfall Vale",
    );
    assert.equal(await p.textContent(".townRow.active b"), "Starfall Vale");
    await tab("economy");
    await shot("narrow");
    assert.deepEqual(errors, []);
    console.log("PASS");
  } finally {
    await browser.close();
  }
})();
