import { expect, test } from "@playwright/test";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { unzipSync } from "fflate";
import { gameViewCopy } from "../src/data/game-view-copy.mjs";

const out = process.env.SCREENSHOT_DIR;
if (out) await mkdir(out, { recursive: true });
const snap = async (page, filename, fullPage = false) => {
  if (out) await page.screenshot({ path: join(out, `${filename}.png`), fullPage });
};

async function monitor(page) {
  const errors = { console: [], page: [] };
  page.on("pageerror", error => errors.page.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") errors.console.push(message.text());
  });
  await page.addInitScript(() => {
    window.measuredCLS = 0;
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.measuredCLS += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  return async () => {
    const stats = await page.evaluate(() => ({
      cls: window.measuredCLS,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      width: innerWidth,
    }));
    if (out) await appendFile(join(out, "browser-metrics.jsonl"), JSON.stringify({ path: new URL(page.url()).pathname, ...stats, ...errors }) + "\n");
    expect(errors).toEqual({ console: [], page: [] });
    expect(stats.cls).toBe(0);
    expect(stats.overflow).toBe(0);
  };
}

async function actualDownload(page, trigger) {
  const event = page.waitForEvent("download");
  await trigger.click();
  const download = await event;
  expect(await download.failure()).toBeNull();
  const bytes = await readFile(await download.path());
  expect(bytes.length).toBeGreaterThan(100);
  return { bytes, filename: download.suggestedFilename() };
}

async function verifySelectLabels(page) {
  const tightOptions = await page.locator(".game-view-selects select:visible").evaluateAll(selects => {
    const context = document.createElement("canvas").getContext("2d");
    return selects.flatMap(select => {
      const css = getComputedStyle(select);
      context.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      // Reserve space for the native dropdown arrow in addition to CSS padding.
      const contentWidth = select.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - 20;
      return [...select.options].filter(option => context.measureText(option.text).width > contentWidth)
        .map(option => option.text);
    });
  });
  expect(tightOptions).toEqual([]);
}

async function verifyPNG(bytes, size, directions = 1) {
  const image = sharp(bytes);
  const { format, width, height, hasAlpha } = await image.metadata();
  expect({ format, width, height, hasAlpha }).toEqual({ format: "png", width: size * directions, height: size, hasAlpha: true });
  for (let index = 0; index < directions; index++) {
    const cell = await sharp(bytes).extract({ left: size * index, top: 0, width: size, height: size }).png().toBuffer();
    const { channels } = await sharp(cell).stats();
    expect(channels[3].min).toBe(0);
    expect(channels[3].max).toBe(255);
    expect(channels[3].mean).toBeGreaterThan(5);
  }
}

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test.describe(`${width}×${height}`, () => {
    test.use({ viewport: { width, height }, isMobile: width === 390, hasTouch: width === 390 });
    for (const lang of ["en", "zh"]) {
      const prefix = lang === "en" ? "" : "/zh";
      for (const [kind, route] of [["assets", "/free-assets/"], ["props", "/free-assets/props/"]]) {
        test(`${lang} ${kind} formats and links`, async ({ page }) => {
          const check = await monitor(page);
          expect((await page.goto(prefix + route)).status()).toBe(200);
          const cards = page.locator('.prop-card:visible');
          await expect(cards).toHaveCount(kind === "assets" ? 12 : 8);
          await expect(cards.first().locator(".catalog-cta")).toHaveText(gameViewCopy[lang].pick + " →");
          await expect(page.locator("[data-kind-filter]")).toHaveCount(0);
          await snap(page, `${lang}-${width}-${kind}-default`);
          const filterToggle = page.locator("[data-catalog-filter-toggle]");
          if (width === 390 && kind === "assets") {
            await expect(filterToggle).toBeVisible();
            await filterToggle.click();
          }
          for (const format of ["views", "pixel", "glb"]) {
            await page.locator(`[data-format-filter="${format}"]`).click();
            await expect(page.locator(`[data-format-filter="${format}"]`)).toHaveAttribute("aria-pressed", "true");
            await expect(cards).toHaveCount(kind === "assets" ? 12 : 8);
            await expect(page.locator('[data-asset-category="icons"]:visible')).toHaveCount(0);
          }
          await snap(page, `${lang}-${width}-${kind}-filtered`);
          await page.locator('[data-format-filter="all"]').click();
          if (kind === "assets") {
            await expect(page.locator('[data-asset-category="icons"]:visible').first()).toBeVisible();
            await page.locator('[data-filter="sounds"]').click();
            await expect(page.locator("[data-catalog-formats]")).toBeHidden();
            await expect(page.locator('[data-asset-category="sounds"]')).toBeVisible();
          }
          await check();
        });
      }

      test(`${lang} home S3 preserves the twelve-card grid`, async ({ page }) => {
        const check = await monitor(page);
        expect((await page.goto(prefix + "/")).status()).toBe(200);
        const shelf = page.locator("#assets .catalog-grid");
        const cards = shelf.locator("> .prop-card");
        await expect(cards).toHaveCount(12);
        const layout = await shelf.evaluate(grid => ({
          columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
          text: [...grid.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent.trim()).join(""),
        }));
        expect(layout).toEqual({ columns: width === 1440 ? 3 : 1, text: "" });
        await expect(cards.first().locator(".catalog-cta")).toHaveAttribute("href", prefix + "/free-assets/chest-wood/");
        await expect(cards.first()).toContainText(gameViewCopy[lang].views);
        await shelf.scrollIntoViewIfNeeded();
        if (out) await shelf.screenshot({ path: join(out, `${lang}-${width}-home-s3.png`) });
        await check();
      });

      for (const id of ["chest-wood", "knight-shield"]) {
        test(`${lang} ${id} presets, free orbit and real exports`, async ({ page, context }) => {
          const check = await monitor(page);
          await context.grantPermissions(["clipboard-read", "clipboard-write"]);
          const requested = [];
          page.on("request", request => requested.push(request.url()));
          expect((await page.goto(`${prefix}/free-assets/${id}/`)).status()).toBe(200);
          const model = page.locator("[data-prop-model]");
          const image = model.locator("img");
          const tiles = page.locator("[data-view]");
          const png = page.locator("[data-view-png]");
          const style = page.locator("[data-view-style]");
          const screenshot = state => snap(page, `${lang}-${width}-${id}-${state}`);
          await expect(tiles).toHaveCount(6);
          for (const img of await tiles.locator("img").all()) {
            await expect.poll(() => img.evaluate(el => el.naturalWidth)).toBe(256);
          }
          await expect(page.locator('[data-view="iso-standard"]')).toHaveAttribute("aria-pressed", "true");
          expect(requested.filter(url => /prop-preview.*\.js$/.test(url))).toEqual([]);
          await verifySelectLabels(page);
          await screenshot("default");
          for (const preset of ["topdown-30", "low-angle", "iso-standard"]) {
            const tile = page.locator(`[data-view="${preset}"]`);
            await tile.click();
            await expect(tile).toHaveAttribute("aria-pressed", "true");
            await expect(image).toHaveAttribute("src", new RegExp(`/${preset}\\.png$`));
            await expect.poll(() => image.evaluate(el => el.complete && el.naturalWidth)).toBe(256);
            if (width === 1440 && preset === "low-angle") {
              const neighbor = page.locator('[data-view="topdown-30"]');
              await neighbor.hover();
              const activeColor = await page.locator('[data-view-mode="preset"]').evaluate(element => getComputedStyle(element).borderTopColor);
              await expect(tile).toHaveCSS("border-top-color", activeColor);
              await expect(neighbor).not.toHaveCSS("border-top-color", activeColor);
              await expect(neighbor).toHaveCSS("outline-style", "none");
              await expect(page.locator('[data-view][aria-pressed="true"]')).toHaveCount(1);
              await screenshot(preset);
              await page.keyboard.press("Tab");
              await expect(neighbor).toBeFocused();
              await expect(neighbor).toHaveCSS("outline-style", "solid");
              await expect(neighbor).not.toHaveCSS("outline-color", activeColor);
            } else if (preset !== "iso-standard") {
              await screenshot(preset);
            }
          }
          await style.selectOption("64");
          await expect.poll(() => image.evaluate(el => el.naturalWidth)).toBe(64);
          await screenshot("pixel64");
          const staticPng = await actualDownload(page, png);
          expect(staticPng.filename).toBe(`${id}-iso-standard-64px.png`);
          await verifyPNG(staticPng.bytes, 64);
          const archive = await actualDownload(page, page.locator("[data-view-zip]"));
          expect(Object.keys(unzipSync(archive.bytes))).toHaveLength(19);

          await page.locator('[data-view="topdown-30"]').click();
          const sheet = await actualDownload(page, page.locator('[data-view-sheet="8"]'));
          expect(sheet.filename).toBe(`${id}-topdown-30-64px-8dir.png`);
          await verifyPNG(sheet.bytes, 64, 8);
          await page.locator("[data-view-direction]").selectOption("90");
          await expect(model).toHaveAttribute("data-model-ready", "true");
          await expect(page.locator("[data-view-azimuth]")).toHaveText("90°");
          await verifyPNG((await actualDownload(page, page.locator('[data-view-sheet="4"]'))).bytes, 64, 4);
          await page.locator(".game-view-reference summary").click();
          await page.locator('[data-copy-prompt="local"]').click();
          const clipboard = await page.evaluate(() => navigator.clipboard.readText());
          expect(clipboard).toContain(gameViewCopy[lang].presets["topdown-30"][2]);

          await page.locator("[data-view-direction]").selectOption("0");
          await page.locator('[data-view-mode="orbit"]').click();
          const canvas = model.locator("canvas.can-orbit");
          await expect(canvas).toBeVisible();
          const before = await page.locator("[data-view-azimuth]").textContent();
          await canvas.focus();
          await page.keyboard.press("ArrowRight");
          await expect(page.locator("[data-view-azimuth]")).not.toHaveText(before);
          const keyboardAngle = await page.locator("[data-view-azimuth]").textContent();
          const box = await canvas.boundingBox();
          const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
          const end = { ...point, x: point.x + box.width * .08 };
          if (width === 390) {
            const client = await context.newCDPSession(page);
            await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
            await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [end] });
            await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
            await client.detach();
          } else {
            await page.mouse.move(point.x, point.y);
            await page.mouse.down();
            await page.mouse.move(end.x, end.y, { steps: 4 });
            await page.mouse.up();
          }
          await expect(page.locator("[data-view-azimuth]")).not.toHaveText(keyboardAngle);
          const moved = await page.locator("[data-view-azimuth]").textContent();
          await page.locator("[data-view-projection]").selectOption("perspective");
          await expect(page.locator("[data-view-azimuth]")).toHaveText(moved);
          await verifySelectLabels(page);
          await style.selectOption("512");
          const custom = await actualDownload(page, png);
          expect(custom.filename).toBe(`${id}-free-orbit-512px.png`);
          await verifyPNG(custom.bytes, 512);
          await model.scrollIntoViewIfNeeded();
          await screenshot("orbit");
          await page.locator('[data-view-mode="preset"]').click();
          await style.selectOption("256");
          await page.locator('[data-view="iso-standard"]').click();
          await expect(model).not.toHaveAttribute("data-model-ready", "true");
          if (id === "chest-wood") {
            await expect(page.locator('[data-variant="color"]')).toBeVisible();
            await expect(page.locator('[data-variant="state"]')).toBeVisible();
          } else {
            await expect(page.locator(".prop-samples img")).toHaveCount(4);
            await expect(page.locator("a[data-bytes]")).toHaveCount(5);
          }
          await check();
        });
      }
    }
  });
}


test.describe("narrow and offline rendering", () => {
  test.use({ viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true });
  test("Japanese, Korean and Spanish presets appear and download with scripts blocked", async ({ page }) => {
    const check = await monitor(page);
    await page.route("**/*.js", route => route.fulfill({ body: "", contentType: "text/javascript" }));
    for (const lang of ["ja", "ko", "es"]) {
      expect((await page.goto(`/${lang}/free-assets/knight-shield/`)).status()).toBe(200);
      const preset = page.locator('[data-view="iso-standard"]');
      await expect(preset).toHaveAttribute("aria-pressed", "true");
      await expect(preset.locator(".game-view-name")).toHaveText(gameViewCopy[lang].presets["iso-standard"][0]);
      const image = page.locator("[data-prop-model] img");
      await expect.poll(() => image.evaluate(el => el.naturalWidth)).toBe(256);
      const png = await actualDownload(page, page.locator("[data-view-png]"));
      await verifyPNG(png.bytes, 256);
      await check();
    }
  });
});


test("all twelve workbenches download their own LOD0 and all five locales fit their controls", async ({ page }) => {
  const check = await monitor(page);
  const { assets } = JSON.parse(await readFile("public/free-assets/manifest.json", "utf8"));
  for (const asset of assets.filter(asset => asset.game_views)) {
    const href = `/free-assets/${asset.glb.lod0}`;
    await page.goto(`/free-assets/${asset.product_id ?? asset.id}/`);
    const glb = page.locator(".game-view-downloads [data-view-glb]");
    await expect(glb).toHaveAttribute("href", href);
    await expect(glb.locator("span").first()).toHaveText("3D GLB Model");
    await expect(glb.locator(".prop-bytes")).toHaveText(/^[\d.,]+ [Mk]B$/);
    const file = await actualDownload(page, glb);
    expect(file.filename).toBe(href.split("/").at(-1));
    expect(file.bytes.length).toBe(asset.file_bytes[asset.glb.lod0]);
    expect(file.bytes.toString("ascii", 0, 4)).toBe("glTF");
    await check();
  }
  for (const lang of Object.keys(gameViewCopy)) {
    const prefix = lang === "en" ? "" : `/${lang}`;
    for (const width of [1440, 820, 430, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${prefix}/free-assets/knight-shield/`);
      await expect(page.locator("[data-view-glb] span").first()).toHaveText(gameViewCopy[lang].modelDownload);
      await verifySelectLabels(page);
      await check();
    }
  }
});
