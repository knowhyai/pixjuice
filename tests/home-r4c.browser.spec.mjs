import { test, expect } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const reportDir = process.env.R4C_SCREENSHOTS;
const viewports = [{ width: 1440, height: 900 }, { width: 375, height: 812 }];
const languages = [["en", "/", "Free Pixel Art VFX for Indie Games"], ["zh", "/zh/", "独立游戏免费像素特效与统一画风素材"]];

for (const viewport of viewports) {
  for (const [lang, path, heading] of languages) {
    test(`${lang} ${viewport.width}×${viewport.height}: stage, export and shared asset interactions`, async ({ browser }) => {
      const mobile = viewport.width === 375;
      const context = await browser.newContext({ viewport, locale: "en-US", isMobile: mobile, hasTouch: mobile });
      const page = await context.newPage();
      const errors = [];
      const failures = [];
      const audioRequests = [];
      page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
      page.on("pageerror", error => errors.push(error.message));
      page.on("response", response => { if (response.status() >= 400) failures.push(response.url()); });
      page.on("request", request => { if (/\/audio-scenes\/(?:samples|wav)\//.test(request.url())) audioRequests.push(request.url()); });
      await page.addInitScript(() => {
        window.homeMetrics = { cls: 0, lcp: 0, lcpSource: "", contexts: 0, clips: [] };
        new PerformanceObserver(entries => {
          for (const entry of entries.getEntries()) {
            if (!entry.hadRecentInput) window.homeMetrics.cls += entry.value;
          }
        }).observe({ type: "layout-shift", buffered: true });
        new PerformanceObserver(entries => {
          const entry = entries.getEntries().at(-1);
          window.homeMetrics.lcp = entry.startTime;
          window.homeMetrics.lcpSource = entry.url || entry.element?.tagName || "";
        }).observe({ type: "largest-contentful-paint", buffered: true });
        window.AudioContext = class extends window.AudioContext {
          constructor(...args) {
            super(...args);
            window.homeMetrics.contexts++;
          }
        };
        document.addEventListener("playing", event => {
          if (event.target.closest?.("[data-home-sound]")) window.homeMetrics.clips.push(event.target.currentSrc);
        }, true);
      });
      const response = await page.goto(path);
      expect(response.status()).toBe(200);
      await expect(page.locator("h1")).toHaveText(heading);
      const stage = page.locator(".hero-art");
      const canvas = stage.locator("canvas").first();
      await expect(canvas).toBeVisible();
      const stageBounds = await stage.boundingBox();
      const homeBounds = await page.locator(".home-hero").boundingBox();
      expect(stageBounds.width).toBeGreaterThanOrEqual(homeBounds.width - 2);
      if (!mobile) expect(stageBounds.width / stageBounds.height).toBeGreaterThan(3);
      const initial = await canvas.evaluate(element => element.toDataURL());
      await expect.poll(() => canvas.evaluate(element => element.toDataURL())).not.toBe(initial);
      await expect(page.locator('[data-hero-pal="arcane"]')).toHaveAttribute("aria-pressed", "true", { timeout: 5000 });
      expect(audioRequests).toEqual([]);
      await page.locator('[data-hero-fx="explosions/small-explosion"]').click();
      await page.locator('[data-hero-pal="poison"]').click();
      await expect(page.locator("[data-hero-editor]")).toHaveAttribute("href", new RegExp(`^${lang === "zh" ? "/zh" : ""}/editor/\\?fx=explosions/small-explosion&pal=poison$`));
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.locator("[data-hero-download]").click(),
      ]);
      expect(download.suggestedFilename()).toMatch(/small-explosion-poison\.png$/);
      const png = await readFile(await download.path());
      const metadata = await sharp(png).metadata();
      expect(metadata.format).toBe("png");
      expect(metadata.hasAlpha).toBe(true);
      expect(metadata.width).toBeGreaterThan(300);
      expect(metadata.height).toBeGreaterThan(240);
      await page.waitForTimeout(3150);
      await expect(page.locator('[data-hero-pal="poison"]')).toHaveAttribute("aria-pressed", "true");

      if (!mobile) {
        const shelf = page.locator("[data-shelf-preview]").first();
        await shelf.focus();
        const motion = shelf.locator("[data-motion]");
        await expect(motion).toHaveAttribute("src", /fire-motion\.webp$/);
        await expect.poll(() => motion.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
        await expect(shelf).toHaveAttribute("href", /\/effects\/\?cat=fire$/);
        await shelf.evaluate(element => element.blur());
      }

      const shelfGrids = page.locator(".home-fx-grid, #assets .catalog-grid, .home-sounds, .home-labs, .home-templates, .home-tools-grid");
      const strayText = await shelfGrids.evaluateAll(grids => grids.flatMap(grid =>
        Array.from(grid.childNodes)
          .filter(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim())
          .map(node => node.textContent.trim())));
      expect(strayText, "homepage grids contain no stray direct text").toEqual([]);

      const cards = page.locator("#assets .catalog-grid > .prop-card");
      await expect(cards).toHaveCount(12);
      if (!mobile) {
        const positions = await cards.evaluateAll(elements => elements.map(card => {
          const { x, y, right, bottom } = card.getBoundingClientRect();
          return { x, y, right, bottom };
        }));
        const [first, second, third, fourth] = positions;
        expect(positions.map(({ x }) => x)).toEqual(positions.map((_, index) => positions[index % 3].x));
        expect(positions.map(({ y }) => y)).toEqual(positions.map((_, index) => positions[index - index % 3].y));
        expect(second.x).toBeGreaterThan(first.right);
        expect(third.x).toBeGreaterThan(second.right);
        expect(fourth.y).toBeGreaterThan(first.bottom);
      }
      const barrel = cards.filter({ has: page.locator('img[src*="barrel-wood"]') });
      const pixel = barrel.locator(".prop-card-switch");
      await pixel.click();
      await expect(pixel).toHaveAttribute("aria-pressed", "true");
      await expect(barrel.locator(".prop-card-sprite")).toHaveCSS("opacity", "1");
      const originalDimensions = await barrel.locator(".prop-card-sprite").evaluate(img => [img.naturalWidth, img.naturalHeight]);
      expect(originalDimensions).toEqual([64, 64]);
      await pixel.click();
      await expect(pixel).toHaveAttribute("aria-pressed", "false");
      await expect(barrel.locator("[download]")).toHaveText(/ZIP · [\d.,]+ MB/);
      for (const index of [0, 1]) {
        const clip = page.locator("[data-home-sound]").nth(index);
        await expect(clip.locator("audio")).toHaveAttribute("preload", "none");
        await clip.locator("button").click();
        await expect.poll(() => page.evaluate(() => window.homeMetrics.clips.length)).toBe(index + 1);
      }
      expect(await page.evaluate(() => window.homeMetrics.contexts)).toBe(1);
      await expect(page.locator(".home-audio-status")).toHaveText(["", "", "", ""]);
      await expect(page.locator(".home-faq-list > details > summary")).toHaveCount(6);
      await page.evaluate(() => document.fonts.ready);
      const layout = await page.evaluate(() => ({ ...window.homeMetrics, viewport: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
      expect(layout.scrollWidth).toBe(layout.viewport);
      expect(layout.cls).toBe(0);
      expect(layout.lcpSource).toMatch(/\/previews\/home\/(?:stage|dungeon)\.webp$/);
      expect(errors).toEqual([]);
      expect(failures).toEqual([]);

      if (reportDir) {
        await mkdir(reportDir, { recursive: true });
        const stem = `${lang}-${viewport.width}`;
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.locator('[data-hero-fx="fire/fireball"]').click();
        await page.locator('[data-hero-pal=""]').click();
        await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
        await page.screenshot({ path: join(reportDir, `${stem}-viewport.png`), animations: "disabled" });
        for (const [index, selector] of [".home-hero", "#libraries", "#assets", "#live", "#templates", "#tools", "#coverage", ".home-faq-list", "footer"].entries()) {
          const block = page.locator(selector);
          await block.scrollIntoViewIfNeeded();
          await block.locator("img[src]").evaluateAll(images => {
            for (const image of images) image.loading = "eager";
            return Promise.allSettled(images.map(image => image.decode()));
          });
          await block.screenshot({ path: join(reportDir, `${stem}-${index + 1}.png`), animations: "disabled" });
        }
        await writeFile(join(reportDir, `${stem}-metrics.json`), JSON.stringify({ ...layout, errors, failures, png: download.suggestedFilename(), pngBytes: png.length, pngWidth: metadata.width, pngHeight: metadata.height }, null, 2));
      }
      await context.close();
    });
  }
}

test("reduced motion and no-JS visitors get a stable stage", async ({ browser }) => {
  const reduced = await browser.newContext({ locale: "en-US", reducedMotion: "reduce" });
  const page = await reduced.newPage();
  await page.goto("/");
  const canvas = page.locator(".hero-art canvas").first();
  await expect(canvas).toBeVisible();
  const start = await canvas.evaluate(element => element.toDataURL());
  await page.waitForTimeout(3200);
  expect(await canvas.evaluate(element => element.toDataURL())).toBe(start);
  await expect(page.locator('[data-hero-pal=""]')).toHaveAttribute("aria-pressed", "true");
  await page.locator('[data-hero-pal="gold"]').click();
  expect(await canvas.evaluate(element => element.toDataURL())).not.toBe(start);
  await reduced.close();
  const staticContext = await browser.newContext({ locale: "en-US", javaScriptEnabled: false });
  const staticPage = await staticContext.newPage();
  await staticPage.goto("/");
  await expect(staticPage.locator(".hero-art img")).toBeVisible();
  await expect(staticPage.locator(".hero-art canvas").first()).toBeHidden();
  await expect(staticPage.locator("[data-hero-download]")).toHaveAttribute("href", "/editor/?fx=fire/fireball");
  await staticContext.close();
});

test("featured effects links apply the catalog category and All clears it", async ({ page }) => {
  await page.goto("/effects/?cat=fire");
  await expect(page.locator('.chip[data-cat="fire"]').first()).toHaveAttribute("aria-pressed", "true");
  await page.locator('.chip[data-cat="all"]').first().click();
  await expect(page.locator('.chip[data-cat="all"]').first()).toHaveAttribute("aria-pressed", "true");
  expect(new URL(page.url()).searchParams.has("cat")).toBe(false);
  await page.goBack();
  await expect(page.locator('.chip[data-cat="fire"]').first()).toHaveAttribute("aria-pressed", "true");
});

test("the static header still supports mobile navigation, theme, locale and quick search", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: "en-US" });
  const page = await context.newPage();
  await page.goto("/");
  const toggle = page.locator(".nav-toggle");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.locator('[data-channel="assets"] summary').click();
  await expect(page.locator('[data-channel="assets"] a[href="/free-assets/props/"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-channel="assets"]')).not.toHaveAttribute("open");
  await page.locator(".theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.locator("select#lang").selectOption("zh");
  await expect(page).toHaveURL(/\/zh\/$/);
  await expect(page.locator("h1")).toHaveText("独立游戏免费像素特效与统一画风素材");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.locator(".cmdk-trigger").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await context.close();
});
