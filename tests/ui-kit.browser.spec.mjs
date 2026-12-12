import { expect, test } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const shotDir = process.env.UIKIT_SCREENSHOTS || "";
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function attachErrorCollector(page) {
  const errors = [];
  page.on("console", msg => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", err => errors.push(err.message));
  await page.addInitScript(() => {
    window.__uikitCls = 0;
    if (PerformanceObserver.supportedEntryTypes.includes("layout-shift")) {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) window.__uikitCls += entry.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    }
  });
  return errors;
}

async function waitSettled(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

async function assertCleanLayout(page, expectedWidth) {
  await waitSettled(page);
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    cls: window.__uikitCls ?? 0,
  }));
  expect(metrics.innerWidth).toBe(expectedWidth);
  expect(metrics.scrollWidth).toBe(expectedWidth);
  expect(metrics.cls).toBe(0);
  return metrics;
}

test("5-palette live recoloring, 9-slice guides toggle, browser PNG export, and category filtering", async ({ page }) => {
  const errors = await attachErrorCollector(page);
  if (shotDir) await mkdir(shotDir, { recursive: true });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/free-assets/ui-kit/");
  await assertCleanLayout(page, 1440);

  // Verify workbench, 36 cards, studio offer bridge, and 4-engine code panel
  const workbench = page.locator("[data-uikit-workbench]");
  await expect(workbench).toBeVisible();
  await expect(workbench).toHaveAttribute("data-active-palette", "obsidian-ember");
  await expect(workbench).toHaveAttribute("data-guides-visible", "true");
  await expect(page.locator("[data-uikit-card]")).toHaveCount(36);
  await expect(page.locator(".studio-offer")).toBeVisible();
  await expect(page.locator(".uikit-engines")).toBeVisible();

  // Capture default Obsidian Ember desktop view (with 9-slice guides visible)
  if (shotDir) {
    await page.screenshot({ path: join(shotDir, "uikit-en-desktop-default-9slice.png") });
  }

  // Click Boss HP Bar on HUD stage -> inspector updates name & margins
  const bossBtn = page.locator('[data-uikit-hud] [data-uikit-select="ui-boss-hp-bar"]');
  await bossBtn.click();
  await expect(page.locator("[data-uikit-selected-size]")).toHaveText("144 × 28 px");
  await expect(page.locator("[data-uikit-selected-margins]")).toContainText("L:18 · R:18 · T:8 · B:8 px");

  // Capture canvas snapshot with 9-Slice guides ON vs OFF
  const canvas = page.locator("[data-uikit-inspector-canvas]");
  const withGuidesPng = await canvas.evaluate(el => el.toDataURL("image/png"));
  const guidesToggle = page.locator("[data-uikit-guides-toggle]");
  await guidesToggle.click();
  await expect(guidesToggle).toHaveAttribute("aria-pressed", "false");
  await expect(workbench).toHaveAttribute("data-guides-visible", "false");
  await waitSettled(page);
  const withoutGuidesPng = await canvas.evaluate(el => el.toDataURL("image/png"));
  expect(withoutGuidesPng).not.toBe(withGuidesPng);

  // Turn 9-Slice guides back ON and switch through all 5 palettes
  await guidesToggle.click();
  await expect(guidesToggle).toHaveAttribute("aria-pressed", "true");
  for (const paletteId of ["arcane-violet", "frost-cyan", "venom-emerald", "gilded-sun"]) {
    await page.locator(`[data-uikit-palette="${paletteId}"]`).click();
    await expect(workbench).toHaveAttribute("data-active-palette", paletteId);
    await expect(page.locator(`[data-uikit-palette="${paletteId}"]`)).toHaveAttribute("aria-pressed", "true");
  }

  // Switch to Arcane Violet and verify real image src changed to data:image/png + screenshot
  await page.locator('[data-uikit-palette="arcane-violet"]').click();
  await expect(page.locator('[data-uikit-hud] img[data-uikit-img="ui-boss-hp-bar"]')).toHaveAttribute("src", /^data:image\/png;base64,/);
  await waitSettled(page);
  if (shotDir) {
    await page.screenshot({ path: join(shotDir, "uikit-en-desktop-arcane-violet.png") });
  }

  // Verify real browser PNG download export with recolored filename & valid PNG signature
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("[data-uikit-export-selected]").click(),
  ]);
  expect(download.suggestedFilename()).toBe("ui-boss-hp-bar-arcane-violet.png");
  const dlPath = await download.path();
  const dlBytes = await readFile(dlPath);
  expect(dlBytes.subarray(0, 8).equals(PNG_SIG)).toBe(true);
  expect(dlBytes.length).toBeGreaterThan(150);

  // Also verify original ZIP download is HTTP 200 & under 2 MB
  const zipHref = await page.locator(".uikit-bundle").getAttribute("href");
  const zipResp = await page.request.get(zipHref);
  expect(zipResp.status()).toBe(200);
  expect((await zipResp.body()).length).toBeLessThan(2_000_000);

  // Verify category filter chips on 36-item catalog
  for (const cat of ["bars", "panels", "slots", "buttons", "badges", "overlays"]) {
    await page.locator(`[data-uikit-filter="${cat}"]`).click();
    await expect(page.locator("[data-uikit-card]:visible")).toHaveCount(6);
  }
  await page.locator('[data-uikit-filter="all"]').click();
  await expect(page.locator("[data-uikit-card]:visible")).toHaveCount(36);

  // Open 4-engine 9-Slice cheatsheet and verify all 4 engines are present
  await page.locator(".uikit-engines summary").click();
  await expect(page.locator(".uikit-engines")).toHaveAttribute("open", "");
  const codeText = await page.locator(".uikit-engines").innerText();
  expect(codeText).toContain("NinePatchRect");
  expect(codeText).toContain("Image.Type.Sliced");
  expect(codeText).toContain("add.nineslice");
  expect(codeText).toContain("border-image");

  expect(errors).toEqual([]);
});

test("all 5 locales render cleanly at 1440x900 and 375x812 with zero overflow and zero console errors", async ({ page }) => {
  const errors = await attachErrorCollector(page);
  if (shotDir) await mkdir(shotDir, { recursive: true });

  const locales = [
    ["en", "/free-assets/ui-kit/", true],
    ["zh", "/zh/free-assets/ui-kit/", true],
    ["ja", "/ja/free-assets/ui-kit/", true],
    ["ko", "/ko/free-assets/ui-kit/", false],
    ["es", "/es/free-assets/ui-kit/", false],
  ];

  for (const [lang, path, saveShots] of locales) {
    for (const [label, width, height] of [["desktop", 1440, 900], ["mobile", 375, 812]]) {
      await page.setViewportSize({ width, height });
      await page.goto(path);
      await assertCleanLayout(page, width);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.locator("[data-uikit-workbench]")).toBeVisible();
      await expect(page.locator("[data-uikit-card]")).toHaveCount(36);

      // Verify workbench is visible on first fold even on mobile 375x812
      const box = await page.locator("[data-uikit-workbench]").boundingBox();
      expect(box.y).toBeLessThan(height);

      if (shotDir && saveShots) {
        await page.screenshot({ path: join(shotDir, `uikit-${lang}-${label}.png`) });
      }
    }
  }

  // Verify /free-assets/ hub UI Kit filter & featured card + outfits guides
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/free-assets/");
  await assertCleanLayout(page, 1440);
  await page.locator('[data-filter="ui-kit"]').click();
  await expect(page.locator('[data-asset-category="ui-kit"]')).toBeVisible();
  if (shotDir) {
    await page.screenshot({ path: join(shotDir, "hub-en-desktop-uikit-filter.png") });
  }

  // Verify /guides/outfits-godot/ and /guides/outfits-unity/ return 200 and are in sitemap.xml
  const sitemapResp = await page.request.get("/sitemap.xml");
  expect(sitemapResp.status()).toBe(200);
  const sitemapXml = await sitemapResp.text();
  for (const guidePath of ["/guides/outfits-godot/", "/guides/outfits-unity/", "/free-assets/ui-kit/"]) {
    expect(sitemapXml).toContain(`https://pixelartvfx.com${guidePath}`);
    const resp = await page.request.get(guidePath);
    expect(resp.status()).toBe(200);
  }

  expect(errors).toEqual([]);
});
