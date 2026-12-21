const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 930 });
      await page.goto("http://localhost:3000", { waitUntil: "networkidle" });
      if (process.env.CAPTURE)
        await page.screenshot({ path: `screen${width}.jpg` });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      );
      await page.locator(".arrows button").last().click();
      assert.match(await page.locator("h1").innerText(), /petits/);
      await page.locator(".mast input").fill("baskets");
      await page.locator(".mast input").press("Enter");
      await page.locator("dialog .row button").first().click();
      assert.equal(await page.locator("dialog h2").innerText(), "Chaussures");
      await page.locator('[aria-label="Favori Chaussures"]').click();
      await page.keyboard.press("Escape");
      await page.reload({ waitUntil: "networkidle" });
      await page.locator('[aria-label="Favoris"]').click();
      await page.locator("dialog .row").waitFor();
      assert.match(await page.locator("dialog .row").innerText(), /Chaussures/);
      await page.locator('[aria-label="Favori Chaussures"]').click();
      console.log(width, "OK");
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
