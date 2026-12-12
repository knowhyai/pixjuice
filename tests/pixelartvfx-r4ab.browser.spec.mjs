import { expect, test } from "@playwright/test";
import { unzipSync } from "fflate";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const out = process.env.R4AB_SCREENSHOT_DIR;
if (out) await mkdir(out, { recursive: true });
const props = ["chest-wood", "barrel-wood", "gold-pile", "torch-wall", "potion-health", "knight-shield"];

function monitor(page) {
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", message => { if (message.type() === "error") consoleErrors.push(message.text()); });
  page.on("pageerror", error => pageErrors.push(error.message));
  return page.addInitScript(() => {
    window.r4abCLS = 0;
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.r4abCLS += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  }).then(() => async label => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const metrics = await page.evaluate(() => ({
      cls: window.r4abCLS, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    expect({ label, ...metrics, consoleErrors, pageErrors }).toEqual({ label, cls: 0, overflow: 0, consoleErrors: [], pageErrors: [] });
  });
}

async function shot(page, name, width, fullPage = false) {
  if (out) await page.screenshot({ path: join(out, `${name}-${width}.png`), fullPage, animations: "disabled" });
}

async function checkMenuBounds(page, menu) {
  const { x, y, width, height } = await menu.boundingBox();
  expect(x).toBeGreaterThanOrEqual(0);
  expect(y).toBeGreaterThanOrEqual(0);
  expect(x + width).toBeLessThanOrEqual(page.viewportSize().width);
  expect(y + height).toBeLessThanOrEqual(page.viewportSize().height);
}

for (const [width, height] of [[1440, 900], [375, 812]]) {
  const touch = width === 375;
  test.describe(`${width}×${height} R4-A/B`, () => {
    test.use({ viewport: { width, height }, isMobile: touch, hasTouch: touch });

    test("six channels, assets filters and all six pixel previews", async ({ page }) => {
      const check = await monitor(page);
      await page.goto("/zh/free-assets/");
      await expect(page.locator(".brand .sub")).toHaveText("独立游戏的免费打击感与素材工坊");
      await expect(page.locator(".nav-channels > *")).toHaveCount(6);
      await expect(page.locator(".nav-channels > a").first()).toHaveText("首页");
      for (const [channel, expected, target] of [
        ["effects", 7, "/zh/effects/"], ["assets", 4, "/zh/free-assets/props/"],
        ["tools", 10, "/zh/tools/"],
      ]) {
        const details = page.locator(`.nav-channels [data-channel="${channel}"]`);
        const summary = details.locator("summary");
        const menu = details.locator(".tools-menu");
        if (touch) await page.getByRole("button", { name: "菜单" }).tap();
        if (touch) await summary.tap();
        else await summary.hover();
        await expect(menu).toBeVisible();
        await expect(menu.locator("a")).toHaveCount(expected);
        await expect(menu.locator(`a[href="${target}"]`)).toBeVisible();
        if (channel === "tools") await expect(menu.locator('a[href="/zh/tree-generator/"]')).toBeVisible();
        await checkMenuBounds(page, menu);
        await shot(page, `nav-${channel}`, width);
        if (!touch) {
          await summary.click();
          await page.locator(".brand").hover();
          await expect(menu).toBeVisible();
        }
        await page.keyboard.press("Escape");
        await expect(menu).toBeHidden();
        if (touch) {
          await page.keyboard.press("Escape");
          await expect(page.locator(".nav-channels")).toBeHidden();
        }
      }
      if (touch) await page.getByRole("button", { name: "菜单" }).press("Enter");
      const effectSummary = page.locator('[data-channel="effects"] summary');
      await effectSummary.press("Enter");
      await expect(page.locator('[data-channel="effects"]')).toHaveAttribute("open", "");
      await page.keyboard.press("Escape");
      await expect(effectSummary).toBeFocused();
      if (touch) await page.keyboard.press("Escape");
      await page.keyboard.press("Control+k");
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator("select#lang")).toBeVisible();
      await page.locator(".theme-toggle").click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      await page.locator(".theme-toggle").click();
      await expect(page.locator("[data-site-footer] a[href='/zh/credits/']")).toHaveCount(1);
      await expect(page.locator("[data-filter]")).toHaveCount(6);
      await shot(page, "zh-free-assets", width);
      for (const [key, count] of [["props", 8], ["buildings", 4], ["sounds", 1], ["ui-kit", 1], ["icons", 13], ["all", 27]]) {
        await page.locator(`[data-filter="${key}"]`).click();
        await expect(page.locator("[data-asset-category]:visible")).toHaveCount(count);
      }
      await expect(page.locator("[data-sfx-pack]")).toHaveCount(14);
      const crossChannel = page.locator(".asset-cross-channel");
      await expect(crossChannel.locator("a")).toHaveCount(3);
      await crossChannel.scrollIntoViewIfNeeded();
      await shot(page, "zh-other-channels", width);
      await check("asset hub and overlays");

      await page.goto("/zh/free-assets/props/");
      const cards = page.locator(".prop-card");
      await expect(cards).toHaveCount(8);
      await shot(page, "zh-props", width);
      for (const id of props) {
        const card = cards.filter({ has: page.locator(`a[href="/zh/free-assets/${id}/"]`) });
        const sprite = card.locator(".prop-card-sprite");
        const button = card.locator(".prop-card-switch");
        await expect(sprite).toHaveCSS("opacity", "0");
        if (touch) {
          await button.tap();
          await expect(button).toHaveAttribute("aria-pressed", "true");
        } else await card.hover();
        await expect(sprite).toHaveCSS("opacity", "1");
        await expect(sprite).toHaveCSS("image-rendering", "pixelated");
        await expect.poll(() => sprite.evaluate(image => [image.naturalWidth, image.naturalHeight])).toEqual([64, 64]);
        if (id === "chest-wood") await shot(page, "zh-props-pixel", width);
        if (touch) {
          await button.tap();
          await expect(button).toHaveAttribute("aria-pressed", "false");
        } else await page.mouse.move(4, 200);
        await expect(sprite).toHaveCSS("opacity", "0");
      }
      const downloadEvent = page.waitForEvent("download");
      const zipLink = cards.first().locator("a[download]");
      await expect(zipLink).toHaveText(/^ZIP · [\d.]+ [Mk]B$/);
      await zipLink.click();
      const file = await downloadEvent;
      const bytes = await readFile(await file.path());
      expect(Number((await zipLink.textContent()).match(/[\d.]+/)[0])).toBeCloseTo(bytes.length / 1e6, 1);
      expect(Object.keys(unzipSync(bytes))).toEqual(expect.arrayContaining(["LICENSE.txt", "icon.png", "sprites/pixel-sheet.png"]));
      await check("asset props list");
    });

    test("audio downloads, icon transparency and localized contextual links", async ({ page }) => {
      const check = await monitor(page);
      await page.goto("/zh/free-assets/sounds/");
      await expect(page.locator("[data-sfx-card]")).toHaveCount(138);
      await shot(page, "zh-sounds", width);
      const card = page.locator("#torch-crackle-loop");
      const button = card.locator("[data-sfx-play]");
      await button.click();
      await expect.poll(() => card.locator("audio").evaluate(el => el.currentTime)).toBeGreaterThan(0);
      await button.click();
      const sample = page.locator("[data-sfx-pack] a[download]").first();
      const archive = await page.request.get(await sample.getAttribute("href"));
      const sounds = unzipSync(await archive.body());
      const ogg = Object.keys(sounds).find(path => path.endsWith(".ogg"));
      const wav = ogg.replace("OGG/", "WAV/").replace(/\.ogg$/, ".wav");
      expect(Buffer.from(sounds[ogg]).subarray(0, 4).toString()).toBe("OggS");
      expect(Buffer.from(sounds[wav]).subarray(0, 4).toString()).toBe("RIFF");
      await check("sound packs");
      await page.locator('[data-asset-intro] > a[href="/zh/audio-scenes/"]').click();
      await expect(page).toHaveURL(/\/zh\/audio-scenes\//);
      await expect(page.locator('main a[href="/zh/free-assets/sounds/"]')).toBeVisible();

      await page.goto("/zh/free-assets/icons/");
      await expect(page.locator(".inventory-icon")).toHaveCount(12);
      await shot(page, "zh-icons", width);
      for (const link of await page.locator('.catalog-card a[download][href$=".png"]').all()) {
        const image = await page.request.get(await link.getAttribute("href"));
        expect(image.status()).toBe(200);
        const data = await sharp(await image.body()).metadata();
        expect([data.width, data.height, data.hasAlpha]).toEqual([128, 128, true]);
      }
      await expect(page.locator('main a[href="/zh/free-icons/"]')).toBeVisible();
      await check("inventory icons");

      for (const id of props) {
        await page.goto(`/zh/free-assets/${id}/`);
        const pairs = page.locator("[data-prop-pairs]");
        await expect(pairs.getByRole("heading")).toHaveText("最佳搭配");
        if (id !== "chest-wood") {
          await expect(page.locator(".prop-origin")).toContainText("Tripo");
          await page.locator('[data-view-mode="orbit"]').click();
          await expect(page.locator('[data-model-ready="true"]')).toBeVisible();
        } else {
          await expect(page.locator("main .fa-model-wrap")).toBeVisible();
        }
        for (const link of await pairs.getByRole("link").all()) {
          const response = await page.request.get(await link.getAttribute("href"), { maxRedirects: 0 });
          expect(response.status()).toBe(200);
        }
        if (["chest-wood", "torch-wall", "potion-health", "knight-shield"].includes(id)) {
          await shot(page, `zh-detail-${id}`, width, true);
          await pairs.scrollIntoViewIfNeeded();
          await shot(page, `zh-pairs-${id}`, width);
        }
        await check(id);
      }
    });
  });
}
