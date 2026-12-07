import { expect, test } from "@playwright/test";
import { unzipSync } from "fflate";
import { readFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { dungeonProps } from "../src/data/dungeon-props.mjs";

const out = process.env.SCREENSHOT_DIR;
if (out) await mkdir(out, { recursive: true });

async function setup(page) {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.addInitScript(() => {
    window.measuredCLS = 0;
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.measuredCLS += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  return async () => {
    expect(errors).toEqual([]);
    expect(await page.evaluate(() => ({
      cls: window.measuredCLS,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }))).toEqual({ cls: 0, overflow: 0 });
  };
}

for (const [width, height] of [[1440, 900], [375, 812]]) {
  test.describe(`${width}×${height}`, () => {
    test.use({ viewport: { width, height }, isMobile: width === 375, hasTouch: width === 375 });
    test("catalog filters to eight coordinated props", async ({ page }) => {
      const check = await setup(page);
      await page.goto("/zh/free-assets/");
      await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
      await expect(page.locator(".prop-card:visible")).toHaveCount(12);
      const buildings = page.locator('[data-filter="buildings"]');
      if (out) {
        const catalogImages = page.locator(".catalog-page img");
        await catalogImages.evaluateAll(images => images.forEach(image => { image.loading = "eager"; }));
        await expect.poll(() => catalogImages.evaluateAll(images =>
          images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
        await page.screenshot({ path: join(out, `catalog-all-zh-${width}.png`), fullPage: true });
      }
      await buildings.click();
      await expect(buildings).toHaveAttribute("aria-pressed", "true");
      const visibleBuildings = page.locator(".prop-card:visible");
      await expect(visibleBuildings).toHaveCount(4);
      for (const { id } of dungeonProps.filter(asset => asset.assetKind === "building")) {
        await expect(visibleBuildings.locator(`a[href="/zh/free-assets/${id}/"]`)).toBeVisible();
      }
      if (out) await page.screenshot({ path: join(out, `catalog-buildings-zh-${width}.png`), fullPage: true });
      const filter = page.locator('[data-filter="props"]');
      await expect(filter).toHaveText("2D 与 3D 道具");
      await filter.click();
      await expect(filter).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("[data-asset-category]:visible")).toHaveCount(8);
      const cards = page.locator('[data-asset-category="props"]:visible');
      await expect(cards).toHaveCount(8);
      for (const card of await cards.all()) {
        const img = card.locator(".prop-card-model");
        await img.scrollIntoViewIfNeeded();
        await expect(img).toHaveAttribute("src", /\/views\/iso-standard\.png$/);
        await expect.poll(() => img.evaluate(el => [el.naturalWidth, el.naturalHeight])).toEqual([256, 256]);
        await expect(card.locator(".prop-card-stage")).toHaveCSS("aspect-ratio", "16 / 10");
        const href = await card.locator("a").first().getAttribute("href");
        expect(href).toMatch(/^\/zh\/free-assets\//);
      }
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      if (out) await page.screenshot({ path: join(out, `catalog-props-zh-${width}.png`), fullPage: true });
      await check();
    });

    for (const { id, name, source } of dungeonProps) {
      test(`${id} loads and orbits in 3D with four sprite previews and five exact downloads`, async ({ page }) => {
        const check = await setup(page);
        await page.goto(`/zh/free-assets/${id}/`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(name.zh);
        if (id === "blacksmith-forge-hut") {
          const tiles = page.locator(".game-view-tile");
          await expect(tiles).toHaveCount(6);
          for (const tile of await tiles.all()) {
            const view = await tile.getAttribute("data-view");
            await tile.click();
            await expect(tile).toHaveAttribute("aria-pressed", "true");
            await expect(page.locator("[data-view-png]")).toHaveAttribute("href",
              await tile.getAttribute("data-png-256"));
            if (out && ["front-ortho", "iso-high-60"].includes(view)) {
              await page.locator(".game-view-layout").screenshot({ path: join(out, `forge-${view}-zh-${width}.png`) });
            }
          }
        }
        await page.locator('[data-view-mode="orbit"]').click();
        const canvas = page.locator('[data-model-ready="true"] canvas');
        await expect(canvas).toBeVisible();
        const before = await canvas.screenshot();
        const { x, y, width: canvasWidth, height: canvasHeight } = await canvas.boundingBox();
        if (width === 375) {
          const client = await page.context().newCDPSession(page);
          const point = { x: x + canvasWidth / 2, y: y + canvasHeight / 2 };
          await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
          await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{...point, x: point.x + 55}] });
          await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
          await client.detach();
        } else {
          await page.mouse.move(x + canvasWidth / 2, y + canvasHeight / 2);
          await page.mouse.down();
          await page.mouse.move(x + canvasWidth / 2 + 65, y + canvasHeight / 2, { steps: 5 });
          await page.mouse.up();
        }
        await expect.poll(async () => (await canvas.screenshot()).equals(before)).toBe(false);
        // Check actual rendered pixels rather than a canvas element alone.
        const { channels } = await sharp(before).stats();
        expect(channels.some(channel => channel.stdev > 12)).toBe(true);
        const afterDrag = await canvas.screenshot();
        await canvas.focus();
        await page.keyboard.press("ArrowRight");
        await expect.poll(async () => (await canvas.screenshot()).equals(afterDrag)).toBe(false);
        await canvas.blur();

        const samples = page.locator(".prop-samples img");
        await expect(samples).toHaveCount(4);
        for (const image of await samples.all()) {
          await expect(image).toBeVisible();
          await expect.poll(() => image.evaluate(el => el.naturalWidth)).toBeGreaterThan(0);
        }
        const files = page.locator("a[data-bytes]");
        await expect(files).toHaveCount(5);
        for (const file of await files.all()) {
          const response = await page.request.get(await file.getAttribute("href"));
          expect(response.status()).toBe(200);
          expect((await response.body()).length).toBe(Number(await file.getAttribute("data-bytes")));
        }
        const license = await page.request.get(await page.locator("[data-prop-license]").getAttribute("href"));
        expect(license.status()).toBe(200);
        expect(await license.text()).toContain("CC0 1.0 Universal");
        if (id === "knight-shield") {
          const downloaded = page.waitForEvent("download");
          await page.locator("[data-prop-zip]").click();
          const zip = await downloaded;
          expect(zip.suggestedFilename()).toBe(`${id}.zip`);
          const entries = unzipSync(await readFile(await zip.path()));
          expect(Object.keys(entries).sort()).toEqual([
            `${id}_LOD0.glb`, "LICENSE.txt", "icon.png",
            "sprites/idle.png", "sprites/pixel-sheet.png", "sprites/turntable-8dir.png",
          ].sort());
        }
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        if (out && source === "tripo-h3.5") {
          await page.screenshot({ path: join(out, `${id}-zh-${width}.png`), fullPage: true });
        }
        await check();
      });
    }
  });
}
