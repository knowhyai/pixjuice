import { expect, test } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { unzipSync } from "fflate";
import sharp from "sharp";

const evidenceDir = process.env.VFX_ARTIFACTS;
const canvas = page => page.locator("#vfx-canvas");
const signature = page => canvas(page).evaluate(node => node.toDataURL());
const frame = (page, value) => page.locator("#vfx-frame").evaluate((slider, target) => {
  slider.value = String(target);
  slider.dispatchEvent(new Event("input", { bubbles: true }));
}, value);

async function exportFile(page, format) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(`[data-export="${format}"]`).click(),
  ]);
  expect(await download.failure()).toBeNull();
  const data = await readFile(await download.path());
  expect(data.byteLength).toBeGreaterThan(100);
  return { data, name: download.suggestedFilename() };
}

async function screenshot(page, testInfo, label) {
  if (!evidenceDir) return;
  await mkdir(evidenceDir, { recursive: true });
  await page.screenshot({ path: join(evidenceDir, `${testInfo.project.name}-${label}.png`) });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.layoutShifts = [];
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.layoutShifts.push({ value: entry.value, time: entry.startTime, nodes: entry.sources.map(source => source.node?.nodeName) });
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
});

test("procedural studio, settings restoration, and real downloads", async ({ page, context }, testInfo) => {
  const errors = [];
  const outside = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("request", req => { if (!req.url().startsWith(testInfo.project.use.baseURL) && /^https?:/.test(req.url())) outside.push(req.url()); });

  let maxOverflow = 0;
  let cls = 0;
  const checkLayout = async () => {
    const measured = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      shifts: window.layoutShifts,
    }));
    expect(measured.overflow).toBe(0);
    expect(measured.shifts).toEqual([]);
    maxOverflow = Math.max(maxOverflow, measured.overflow);
    cls += measured.shifts.reduce((sum, entry) => sum + entry.value, 0);
  };

  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/vfx-generator/");
  await expect(page.locator("h1")).toHaveText("Pixel Art VFX Generator");
  await expect(page.locator("#vfx-play")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => canvas(page).evaluate(node => node.getContext("2d").getImageData(0, 0, node.width, node.height).data.some((value, i) => i % 4 === 3 && value > 0))).toBe(true);

  await frame(page, 5);
  await expect(page.locator("#vfx-play")).toHaveAttribute("aria-pressed", "false");
  const initial = await signature(page);
  const canvasFits = () => canvas(page).evaluate(node => {
    const rect = node.getBoundingClientRect();
    const stage = node.parentElement.getBoundingClientRect();
    return rect.top >= stage.top && rect.bottom <= stage.bottom && rect.left >= stage.left && rect.right <= stage.right;
  });
  expect(await canvasFits()).toBe(true);
  await screenshot(page, testInfo, "default");
  const effectHashes = new Set([initial]);
  for (const template of ["loot-beam", "coin-burst", "summon-circle"]) {
    const button = page.locator(`[data-template="${template}"]`);
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await frame(page, 5);
    effectHashes.add(await signature(page));
  }
  expect(effectHashes.size).toBe(4);
  const unedited = await signature(page);
  await page.locator('[data-palette="cyan"]').click();
  const recolored = await signature(page);
  expect(recolored).not.toBe(unedited);
  await page.locator("#vfx-seed").fill("orbit-星-209");
  const reseeded = await signature(page);
  expect(reseeded).not.toBe(recolored);
  await page.locator("#vfx-random").click();
  await expect(page.locator("#vfx-seed")).toHaveValue(/^\d+$/);
  expect(await signature(page)).not.toBe(reseeded);
  await page.locator("#vfx-reset").click();
  await expect(page.locator("#vfx-seed")).toHaveValue("1217");
  await frame(page, 5);
  expect(await signature(page)).toBe(unedited);

  await page.locator("#vfx-resolution").selectOption("96");
  await page.locator("#vfx-frames").selectOption("24");
  await page.locator("#vfx-fps").selectOption("20");
  await page.locator("#vfx-gravity").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#vfx-gravity-out")).toHaveText("-19");
  await page.locator("#vfx-size").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#vfx-size-out")).toHaveText("3 px");
  await page.locator("#vfx-core").evaluate(input => {
    input.value = "#ffcc66";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.locator("#vfx-loop").uncheck();
  await page.locator("#vfx-light").check();
  await expect(page.locator("#vfx-stage")).toHaveAttribute("data-light", "true");
  await expect(page.locator("#vfx-sheet-spec")).toHaveText("2304 × 96 px · 24 × 1");
  await page.locator("#vfx-next").click();
  await expect(page.locator("#vfx-frame-no")).toHaveText("06 / 24");
  await page.locator("#vfx-prev").click();
  await expect(page.locator("#vfx-frame-no")).toHaveText("05 / 24");
  const beforeShare = await signature(page);
  await page.locator("#vfx-share").click();
  await expect(page.locator("#vfx-status")).toHaveText("Settings link copied.");
  const shareUrl = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  expect(Object.fromEntries(shareUrl.searchParams)).toMatchObject({
    template: "summon-circle", resolution: "96", frames: "24", fps: "20",
    core: "ffcc66", gravity: "-19", size: "3", loop: "0", bg: "light",
  });

  const png = await exportFile(page, "png");
  const gif = await exportFile(page, "gif");
  const godot = await exportFile(page, "godot");
  const unity = await exportFile(page, "unity");
  const phaser = await exportFile(page, "phaser");
  expect(await sharp(png.data).metadata()).toMatchObject({ format: "png", width: 2304, height: 96, hasAlpha: true });
  expect(await sharp(gif.data, { animated: true }).metadata()).toMatchObject({ format: "gif", pages: 24, pageHeight: 96, hasAlpha: true });
  expect(Buffer.from(unzipSync(godot.data)["vfx/pixel-vfx-summon-circle/effect.png"])).toEqual(png.data);
  expect(Buffer.from(unzipSync(phaser.data)["effect.png"])).toEqual(png.data);
  expect(Buffer.from(unzipSync(unity.data)["effect.png"])).toEqual(png.data);
  await page.locator("#vfx-dark-gif").check();
  const dark = await exportFile(page, "gif");
  expect(await sharp(dark.data).metadata()).toMatchObject({ hasAlpha: false });
  if (evidenceDir) for (const file of [png, gif, godot, unity, phaser, { ...dark, name: "dark-" + dark.name }]) {
    await writeFile(join(evidenceDir, `${testInfo.project.name}-${file.name}`), file.data);
  }

  await checkLayout();
  const networkAttempted = [];
  const intercept = route => {
    networkAttempted.push(route.request().url());
    return route.abort();
  };
  // Changing the address-bar query can trigger a browser favicon refresh.
  const blocksNetwork = url => /^https?:$/.test(url.protocol) && url.href !== new URL("/favicon.svg", page.url()).href;
  await page.route(blocksNetwork, intercept);
  await page.locator('[data-template="loot-beam"]').click();
  const offline = await exportFile(page, "png");
  expect(offline.name).toContain("loot-beam");
  await page.unroute(blocksNetwork, intercept);
  expect(networkAttempted).toEqual([]);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(shareUrl.href);
  await expect(page.locator("#vfx-play")).toHaveAttribute("aria-pressed", "false");
  await frame(page, 5);
  expect(await signature(page)).toBe(beforeShare);
  expect(await canvasFits()).toBe(true);
  await canvas(page).scrollIntoViewIfNeeded();
  await screenshot(page, testInfo, "custom-summon");
  if (testInfo.project.name === "375x812") {
    await page.locator("#vfx-export-heading").scrollIntoViewIfNeeded();
    await screenshot(page, testInfo, "export");
  }
  await expect(page.locator("#vfx-loop")).not.toBeChecked();
  await page.locator("#vfx-play").click();
  await expect(page.locator("#vfx-frame-no")).toHaveText("24 / 24");
  await expect(page.locator("#vfx-play")).toHaveAttribute("aria-pressed", "false");

  const query = shareUrl.search;
  const locales = [
    ["zh", "像素特效生成器"], ["ja", "ピクセルアート VFX ジェネレーター"],
    ["ko", "픽셀 아트 VFX 생성기"], ["es", "Generador de VFX pixel art"],
  ];
  await checkLayout();
  for (const [locale, heading] of locales) {
    await page.locator("#lang").selectOption(locale);
    await expect(page).toHaveURL(new RegExp(`/${locale}/vfx-generator/`));
    expect(new URL(page.url()).search).toBe(query);
    await expect(page.locator("h1")).toHaveText(heading);
    await expect(page.locator(".vfx-guide .tpl-faq > details")).toHaveCount(4);
    await frame(page, 5);
    expect(await signature(page)).toBe(beforeShare);
    const menu = page.locator('[data-channel="effects"]');
    const mobileNavigation = page.locator(".nav-toggle");
    if (await mobileNavigation.isVisible()) await mobileNavigation.click();
    await menu.locator("summary").click();
    await expect(menu.locator(`a[href="/${locale}/vfx-generator/"]`)).toBeVisible();
    await checkLayout();
  }
  expect(errors).toEqual([]);
  expect(outside).toEqual([]);
  if (evidenceDir) {
    const metrics = { viewport: testInfo.project.use.viewport, cls, horizontalOverflow: maxOverflow, errors, outside, png: png.data.length,
      gif: gif.data.length, darkGif: dark.data.length, godot: godot.data.length, unity: unity.data.length, phaser: phaser.data.length };
    await writeFile(join(evidenceDir, `${testInfo.project.name}-metrics.json`), JSON.stringify(metrics, null, 2) + "\n");
  }
});
