import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const screen = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};
const folder = process.env.FOUNDRY_SCREENSHOTS;

async function capture(page, name) {
  if (!folder) return;
  await mkdir(folder, { recursive: true });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: join(folder, name), animations: "disabled" });
}

for (const [size, viewport] of Object.entries(screen)) {
  for (const lang of ["en", "zh"]) {
    for (const theme of ["dark", "light"]) {
      test(`${size} · ${lang} · ${theme}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        const failures = [];
        page.on("console", message => { if (message.type() === "error") failures.push(message.text()); });
        page.on("pageerror", error => failures.push(error.message));
        page.on("requestfailed", request => failures.push(`${request.failure()?.errorText}: ${request.url()}`));
        page.on("response", response => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`); });
        await page.addInitScript(({ theme }) => {
          localStorage.setItem("pixjuice-theme", theme);
          window.layoutShifts = [];
          new PerformanceObserver(list => {
            window.layoutShifts.push(...list.getEntries().map(({ value, hadRecentInput }) => ({ value, hadRecentInput })));
          }).observe({ type: "layout-shift", buffered: true });
        }, { theme });

        await page.goto(lang === "en" ? "/" : "/zh/");
        const toggle = page.locator(".theme-toggle");
        await expect(toggle).toBeVisible();
        if ((await page.locator("html").getAttribute("data-theme") || "dark") !== theme) await toggle.click();
        expect(await page.locator("html").getAttribute("data-theme") || "dark").toBe(theme);
        const heading = page.locator("h1");
        expect(Number(await heading.evaluate(node => getComputedStyle(node).fontWeight))).toBeLessThanOrEqual(600);
        const stage = page.locator(".home-stage");
        const vfx = page.locator("#foundry-vfx");
        const canvas = vfx.locator("canvas");
        const loadPixels = () => canvas.evaluate(node => node.toDataURL());
        const cast = vfx.locator("[data-hero-cast]");
        await expect(cast).toBeEnabled();
        await expect(canvas).toBeVisible();
        expect(await canvas.evaluate(node => getComputedStyle(node).imageRendering)).toBe("pixelated");
        const bounds = await stage.boundingBox();
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
        expect(bounds.width).toBeGreaterThan(0.89 * viewport.width - (size === "desktop" ? 160 : 0));
        const stageBottom = () => page.locator("#libraries").evaluate(node => node.getBoundingClientRect().top + scrollY);
        const initialBottom = await stageBottom();

        if (size === "mobile") {
          const rail = await page.locator(".nav-toggle, .cmdk-trigger, .head .lang, .theme-toggle").evaluateAll(nodes => nodes.map(node => {
            const { y, height } = node.getBoundingClientRect();
            return { y, height };
          }));
          expect(rail).toHaveLength(4);
          expect(rail.map(item => item.height)).toEqual([40, 40, 40, 40]);
          expect(Math.max(...rail.map(item => item.y)) - Math.min(...rail.map(item => item.y))).toBe(0);
          await page.locator(".nav-toggle").click();
          await expect(page.locator(".nav-channels")).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(page.locator(".nav-channels")).toBeHidden();
        }

        await vfx.locator('[data-hero-fx="fire/fireball"]').click();
        if (lang === "en") await capture(page, `home-${size}-${theme}.png`);
        if (lang === "zh") await capture(page, `home-${size}-zh-${theme}.png`);
        const original = await loadPixels();
        await vfx.locator('[data-hero-pal="cyber"]').click();
        expect(await loadPixels()).not.toBe(original);
        await expect(page.locator("[data-hero-editor]")).toHaveAttribute("href", /fx=fire\/fireball&pal=cyber/);
        const colored = await loadPixels();
        await vfx.locator("[data-hero-shake]").check();
        await vfx.locator("[data-hero-stop]").check();
        const verifyFeel = size === "desktop" && lang === "en" && theme === "dark";
        if (verifyFeel) await page.evaluate(() => {
          const originalDraw = CanvasRenderingContext2D.prototype.drawImage;
          const originalPut = CanvasRenderingContext2D.prototype.putImageData;
          window.castFrames = [];
          CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
            if (this.canvas.closest(".hero-art") && image instanceof HTMLImageElement && image.src.endsWith("/dungeon.webp")) {
              window.castFrames.push({ displaced: args[0] !== -5 || args[1] !== -5 });
            }
            return originalDraw.call(this, image, ...args);
          };
          CanvasRenderingContext2D.prototype.putImageData = function (pixels, ...args) {
            const sample = window.castFrames.at(-1);
            if (!this.canvas.isConnected && sample) {
              sample.frame = pixels.data.reduce((hash, byte) => Math.imul(hash ^ byte, 16777619), 2166136261);
            }
            return originalPut.call(this, pixels, ...args);
          };
        });
        await cast.click({ position: { x: 80, y: 52 } });
        await expect.poll(loadPixels).not.toBe(colored);
        if (verifyFeel) await expect.poll(() => page.evaluate(() => window.castFrames.some((sample, index, frames) =>
          sample.displaced && sample.frame !== undefined && sample.frame === frames[index - 1]?.frame))).toBe(true);

        for (const id of ["melee/sword-slash", "lightning/lightning-strike", "explosions/small-explosion"]) {
          const before = await loadPixels();
          await vfx.locator(`[data-hero-fx="${id}"]`).click();
          expect(await loadPixels()).not.toBe(before);
          await expect(vfx.locator("[data-hero-telemetry]")).toHaveText(/\d+ .* · \d+ fps/);
        }
        const downloading = page.waitForEvent("download");
        await page.locator("[data-hero-download]").click();
        expect((await downloading).suggestedFilename()).toMatch(/small-explosion-cyber\.png$/);

        const vfxTab = page.locator("#foundry-tab-vfx");
        const assets = page.locator("#foundry-assets");
        await vfxTab.focus();
        await page.keyboard.press("ArrowRight");
        const activeTab = page.locator("#foundry-tab-assets");
        await expect(activeTab).toBeFocused();
        await expect(activeTab).toHaveAttribute("aria-selected", "true");
        expect(await activeTab.evaluate(node => {
          const style = getComputedStyle(node);
          return node.matches(":focus-visible") && style.outlineStyle === "solid" && parseInt(style.outlineWidth) >= 2;
        })).toBe(true);
        expect(await stageBottom()).toBe(initialBottom);
        await expect(assets.locator(".foundry-asset-card")).toHaveCount(3);
        await expect(assets.locator(".foundry-status a")).toHaveAttribute("href", /\/free-assets\/$/);
        for (const image of await assets.locator("img").all()) {
          await expect.poll(() => image.evaluate(node => node.complete && node.naturalWidth > 0)).toBe(true);
        }
        if (size === "desktop" && lang === "en" && theme === "dark") await capture(page, "home-stage-assets-dark.png");
        const playing = assets.locator("audio").evaluate(node => new Promise(resolve => node.addEventListener("playing", () => resolve(node.currentSrc), { once: true })));
        await assets.locator("[data-sfx-play]").click();
        expect(await playing).toMatch(/barrel-break/);

        await page.locator("#foundry-tab-feel").click();
        if (size === "desktop" && lang === "en" && theme === "dark") await capture(page, "home-stage-feel-dark.png");
        const feel = page.locator("#foundry-feel");
        expect(await stageBottom()).toBe(initialBottom);
        await expect(feel.locator(".foundry-status a")).toHaveAttribute("href", /\/game-feel\/$/);
        await feel.locator("#foundry-stop").fill("120");
        await feel.locator("#foundry-shake").fill("8");
        await expect(feel.locator('output[for="foundry-stop"]')).toHaveText("120 ms");
        await expect(feel.locator('output[for="foundry-shake"]')).toHaveText("8 px");
        await feel.locator("[data-feel-flash]").uncheck();
        await feel.locator("[data-feel-hit]").click();
        const impact = await feel.locator(".foundry-dummy").evaluate(node => node.getAnimations()[0]?.effect.getKeyframes());
        expect(impact[0].filter).toBe("none");
        expect(impact[1].offset).toBeGreaterThan(0.2);
        expect(impact.some(frame => /translate\([^0]/.test(frame.transform))).toBe(true);

        await vfxTab.click();
        await expect(vfx.locator('[data-hero-pal="cyber"]')).toHaveAttribute("aria-pressed", "true");
        const metrics = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - innerWidth,
          cls: window.layoutShifts.filter(entry => !entry.hadRecentInput).reduce((sum, entry) => sum + entry.value, 0),
          unrequestedShifts: window.layoutShifts.filter(entry => !entry.hadRecentInput),
          broken: [...document.images].filter(img => {
            const { top, bottom, width } = img.getBoundingClientRect();
            return img.currentSrc && top < innerHeight && bottom > 0 && width && getComputedStyle(img).visibility === "visible" && !img.naturalWidth;
          }).map(img => img.currentSrc),
        }));
        expect(metrics).toEqual({ overflow: 0, cls: 0, unrequestedShifts: [], broken: [] });
        expect(failures).toEqual([]);
      });
    }
  }
}

test("pricing retains commercial copy and visible keyboard focus", async ({ page }) => {
  await page.setViewportSize(screen.desktop);
  await page.goto("/pricing/");
  await expect(page.locator("main")).toContainText("$15 USD");
  await page.keyboard.press("Tab");
  const focused = page.locator(":focus-visible");
  await expect(focused).toHaveCount(1);
  expect(await focused.evaluate(node => getComputedStyle(node).outlineStyle)).toBe("solid");
  await capture(page, "pricing-desktop-dark.png");
});

test("generator uses the same bricks and keeps the light checkerboard option", async ({ page }) => {
  await page.setViewportSize(screen.desktop);
  await page.goto("/vfx-generator/");
  const stage = page.locator(".vfx-stage");
  const background = () => stage.evaluate(node => getComputedStyle(node).backgroundImage);
  expect(await background()).toContain("dungeon.webp");
  await capture(page, "generator-desktop-dark.png");
  await page.locator("#vfx-light").check();
  expect(await background()).toContain("conic-gradient");
});
