import { expect, test } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { strToU8, unzipSync, zipSync } from 'fflate';

const screenshotDir = process.env.WAFFO_SCREENSHOT_DIR;
const fixture = 'PixelArtVFX browser fulfillment fixture';
const zip = Buffer.from(zipSync({ 'README.txt': strToU8(fixture) }));
const checkoutUrl = 'https://checkout.waffo.ai/checkout/browser-fixture';
const orderRef = 'PXV_' + 'a'.repeat(32);
const email = 'buyer@example.test';
const orderId = 'ORD_BrowserFixture';

async function capture(page, name) {
  if (!screenshotDir) return;
  await mkdir(screenshotDir, { recursive: true });
  await page.screenshot({ path: join(screenshotDir, name), fullPage: true, animations: 'disabled' });
}

async function expectZip(download) {
  expect(download.suggestedFilename()).toBe('pixelartvfx-pro-pack.zip');
  expect(await download.failure()).toBeNull();
  const actual = unzipSync(await readFile(await download.path()));
  expect(Buffer.from(actual['README.txt']).toString('utf8')).toBe(fixture);
}

for (const lang of ['en', 'zh']) {
  for (const [screen, viewport] of Object.entries({ desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } })) {
    for (const theme of ['dark', 'light']) {
      test(`${lang} ${screen} ${theme} starts hosted checkout, returns and restores a real ZIP`, async ({ page }) => {
        const path = lang === 'en' ? '/pricing/' : '/zh/pricing/';
        const errors = [];
        const purchases = [];
        const downloads = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
        await page.setViewportSize(viewport);
        await page.addInitScript(theme => localStorage.setItem('pixjuice-theme', theme), theme);
        const route = async (path, handler) => page.route(path, async intercepted => {
          expect(intercepted.request().method()).toBe('POST');
          await handler(intercepted, intercepted.request().postDataJSON());
        });
        await route('**/api/waffo/checkout', async (request, payload) => {
          purchases.push(payload);
          await request.fulfill({ json: { orderRef, checkoutUrl } });
        });
        await page.route(checkoutUrl, request => request.fulfill({
          contentType: 'text/html', body: '<!doctype html><title>Hosted checkout fixture</title><p>Checkout complete</p>',
        }));
        await route('**/api/waffo/download', async (request, payload) => {
          downloads.push(payload);
          await request.fulfill({
            body: zip, contentType: 'application/zip',
            headers: { 'Content-Disposition': 'attachment; filename="pixelartvfx-pro-pack.zip"', 'Cache-Control': 'no-store' },
          });
        });

        await page.goto(path);
        const buy = page.locator('[data-pack-buy]');
        await expect(buy).toBeEnabled();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.locator('.commercial-price').first()).toHaveText('$15 USD');
        expect(await buy.evaluate(node => node.getBoundingClientRect().bottom)).toBeLessThan(viewport.height);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

        if ((lang === 'en' && screen === 'desktop') || (lang === 'zh' && screen === 'mobile' && theme === 'dark')) {
          await capture(page, `${lang}-pricing-${screen}-${theme}.png`);
        }
        await page.keyboard.press('Tab');
        await buy.focus();
        const order = page.locator('#pack-order');
        const purchaseEmail = page.locator('#pack-email');
        const submit = page.locator('[data-pack-restore] button');
        for (const control of [buy, order, purchaseEmail, submit]) {
          await control.focus();
          expect(await control.evaluate(node => ({
            visible: node.matches(':focus-visible'),
            style: getComputedStyle(node).outlineStyle,
            width: getComputedStyle(node).outlineWidth,
          }))).toEqual({ visible: true, style: 'solid', width: '2px' });
        }

        await buy.click();
        await page.waitForURL(checkoutUrl);
        expect(purchases).toEqual([{ locale: lang }]);
        const returned = page.waitForEvent('download');
        const returnQuery = lang === 'en' ? `&orderId=${orderId}` : '';
        await page.goto(`${path}?checkout=success${returnQuery}`);
        await expectZip(await returned);
        await expect(page).toHaveURL(new RegExp(`${path}$`));
        await expect(page.locator('#pack-restore-status')).toHaveText(await page.locator('form[data-pack-restore]').getAttribute('data-done'));
        if (lang === 'en' && screen === 'desktop' && theme === 'dark') {
          await capture(page, 'en-pricing-checkout-return.png');
        }

        const manualReference = lang === 'en' ? orderRef : orderId;
        await order.fill(manualReference);
        await purchaseEmail.fill(email);
        const restored = page.waitForEvent('download');
        await submit.click();
        await expectZip(await restored);
        expect(downloads).toEqual([
          lang === 'en' ? { orderId } : {},
          lang === 'en' ? { orderRef, email } : { orderId, email },
        ]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
        expect(errors).toEqual([]);
      });
    }
  }
}

test('checkout surfaces a localized unavailable message and can retry', async ({ page }) => {
  await page.route('**/api/waffo/checkout', route => route.fulfill({ status: 503, json: { error: 'unavailable' } }));
  await page.goto('/zh/pricing/');
  await page.locator('[data-pack-buy]').click();
  await expect(page.locator('#pack-purchase-status')).toHaveText('结账暂时不可用，请稍后重试。');
  await expect(page.locator('[data-pack-buy]')).toBeEnabled();
  await expect(page).toHaveURL(/\/zh\/pricing\/$/);
});

test('the private ZIP cannot be downloaded as a static asset', async ({ request }) => {
  for (const path of ['/pixelartvfx-pro-pack.zip', '/.pro-pack/pixelartvfx-pro-pack.zip', '/assets/pixelartvfx-pro-pack.zip']) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    expect(response.headers()['content-type'], path).not.toContain('application/zip');
  }
});

for (const canvasOnly of [false, true]) test(`offline Phaser replays a hit (Canvas forced: ${canvasOnly})`, async ({ page }) => {
  if (canvasOnly) await page.addInitScript(() => {
    const context = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.includes('webgl') ? null : context.call(this, type, ...args);
    };
  });
  const archive = await readFile('.pro-pack/pixelartvfx-pro-pack.zip').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  test.skip(archive === null, 'Build the private archive with npm run build:pro-pack');
  const assets = unzipSync(archive, { filter: ({ name }) =>
    name.startsWith('phaser/') || ['assets/props/chest-wood/icon.png', 'assets/sfx/wav/sword-hit.wav'].includes(name),
  });
  const types = { html: 'text/html', js: 'application/javascript', mjs: 'application/javascript', png: 'image/png', wav: 'audio/wav' };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.route('http://pack.test/**', route => {
    const path = new URL(route.request().url()).pathname.replace(/^\//, '').replace(/\/$/, '/index.html');
    if (path === 'favicon.ico') return route.fulfill({ status: 204 });
    const bytes = assets[path];
    expect(bytes, path).toBeDefined();
    return route.fulfill({ body: Buffer.from(bytes), contentType: types[path.split('.').at(-1)] });
  });
  const audio = page.waitForResponse(response => response.url().endsWith('/sword-hit.wav'));
  await page.goto('http://pack.test/phaser/');
  expect((await audio).ok()).toBe(true);
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  if (canvasOnly) {
    await expect(page.locator('#canvas-notice')).toBeVisible();
    expect(await canvas.evaluate(node => Boolean(node.getContext('2d')))).toBe(true);
  }
  await canvas.click();
  await page.waitForTimeout(550);
  await canvas.click();
  await page.waitForTimeout(550);
  expect(errors).toEqual([]);
});

test('a five-second payment delay recovers in this browser without a second checkout', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await context.addCookies([{ name: 'pxv_checkout', value: 'test-only', url: 'http://127.0.0.1:4193', httpOnly: true }]);
  let start;
  let attempts = 0;
  let purchases = 0;
  await page.route('**/api/waffo/checkout', route => { purchases++; return route.abort(); });
  await page.route('**/api/waffo/download', async route => {
    start ??= Date.now();
    attempts++;
    expect(route.request().postDataJSON()).toEqual({});
    expect(await route.request().headerValue('cookie')).toContain('pxv_checkout=test-only');
    await route.fulfill(Date.now() - start < 5000 ? { status: 403 } : { body: zip, contentType: 'application/zip' });
  });
  const download = page.waitForEvent('download', { timeout: 12000 });
  await page.goto('/pricing/?checkout=success');
  await expect(page.locator('#pack-restore-status')).toContainText('Waiting for payment confirmation');
  await expectZip(await download);
  expect(attempts).toBe(4);
  expect(purchases).toBe(0);
});

test('bounded confirmation, service outage and manual recheck stay distinct', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let attempts = 0;
  await page.route('**/api/waffo/download', route => {
    expect(route.request().postDataJSON()).toEqual({});
    attempts++;
    return route.fulfill(attempts <= 4 ? { status: 403 } : attempts === 5 ? { status: 503 } : { body: zip, contentType: 'application/zip' });
  });
  await page.goto('/pricing/?checkout=success');
  const retry = page.getByRole('button', { name: 'Check payment status again' });
  await expect(retry).toBeEnabled({ timeout: 10000 });
  expect(attempts).toBe(4);
  await expect(page.locator('#pack-restore-status')).toContainText('Waiting for payment confirmation');
  await expect(page.locator('.pack-restore')).toContainText('receipt');
  await expect(page.locator('.pack-restore a')).toHaveAttribute('href', 'mailto:support@pixelartvfx.com');
  await retry.click();
  await expect(page.locator('#pack-restore-status')).toContainText('temporarily unavailable');
  const download = page.waitForEvent('download');
  await retry.click();
  await expectZip(await download);
  await expect(retry).toBeHidden();
});
