import { test, expect } from '@playwright/test';

const paths = ['/zh/effects/ice-lance-throw/', '/ko/normal-map/', '/ja/normal-map/', '/es/normal-map/', '/privacy/', '/zh/privacy/'];
const shots = process.env.ADSENSE_SCREENSHOT_DIR || '/tmp/pixelads-playwright';
for (const viewport of [{width:1440,height:900}, {width:375,height:812}]) {
  for (const path of paths) test(`${viewport.width} ${path}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(() => { window.__shifts = []; new PerformanceObserver(list => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__shifts.push({value:entry.value, sources:entry.sources.map(s => ({node:s.node?.outerHTML?.slice(0,300), previous:s.previousRect, current:s.currentRect}))});
    }).observe({ type: 'layout-shift', buffered: true }); });
    expect((await page.goto(path, {waitUntil:'networkidle'})).status()).toBe(200);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1000);
    const shifts = await page.evaluate(() => window.__shifts);
    const cls = shifts.reduce((a,b) => a+b.value, 0);
    const toggle = page.locator('.nav-toggle');
    if (await toggle.isVisible()) await toggle.click();
    await page.locator('[data-channel="tools"] summary').click();
    const nav = await page.locator('header.head').innerText();
    expect(nav).not.toMatch(/\b(?:vfx|r2|r3|nav|footer|home|common|mcp|tools|freeAssets)\.[a-zA-Z0-9_]+\b/);
    const expected = path.startsWith('/zh/') ? '像素与图像' : path.startsWith('/ko/') ? '픽셀 및 이미지' : path.startsWith('/ja/') ? 'ピクセル・画像' : path.startsWith('/es/') ? 'Píxel e imagen' : 'Pixel & image';
    expect(nav).toContain(expected);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await page.screenshot({path:`${shots}/${viewport.width}-${path.replaceAll('/', '_')}.png`, fullPage:true, animations:'disabled'});
    expect(errors).toEqual([]);
    expect(cls, JSON.stringify(shifts)).toBe(0);
  });
}
