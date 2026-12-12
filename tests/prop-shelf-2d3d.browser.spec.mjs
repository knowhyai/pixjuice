import { test, expect } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const out = process.env.R10_SCREENSHOTS;
const presets = ["front-ortho", "iso-high-60", "iso-standard"];
const routes = [
  ["zh", "home-s3", "/zh/"], ["en", "home-s3", "/"],
  ["zh", "free-assets", "/zh/free-assets/"], ["zh", "props", "/zh/free-assets/props/"],
];
const viewports = [[1440, 900], [1150, 820], [390, 844]];
const orbitResources = /\/assets\/(?:prop-orbit|three(?:[.-]|$)|OrbitControls|GLTFLoader|RoomEnvironment)|\.glb(?:$|\?)/i;

async function capture(shelf, name) {
  if (!out) return;
  await mkdir(out, { recursive: true });
  await shelf.screenshot({ path: join(out, name + ".png"), animations: "disabled", style: "header.head { visibility: hidden }", timeout: 25_000 });
}

async function imagesMatch(shelf, view, size = 256) {
  const images = shelf.locator(".prop-card-model");
  // Bring all lazy resources into the sample, including farther cards on narrow screens.
  await images.evaluateAll(elements => { for (const image of elements) image.loading = "eager"; });
  await expect.poll(() => images.evaluateAll(elements => elements.map(image => [
    image.getAttribute("src").split("/").at(-1), image.naturalWidth, getComputedStyle(image).imageRendering,
  ]))).toEqual(Array.from({ length: await images.count() }, () => [
    `${view}${size === 256 ? "" : `-${size}px`}.png`, size, size === 256 ? "auto" : "pixelated",
  ]));
}

async function orbitPixels(canvas) {
  const png = sharp(await canvas.screenshot());
  const { width, height } = await png.metadata();
  // Exclude the overlaid controls and keyboard focus outline from the pixel comparison.
  return png.extract({ left: 4, top: Math.round(height * .25), width: width - 8, height: Math.round(height * .7) })
    .removeAlpha().raw().toBuffer();
}

function changedFraction(before, after) {
  return before.reduce((count, value, index) => count + (Math.abs(after[index] - value) > 12 ? 1 : 0), 0) / before.length;
}

async function drag(page, canvas, mobile) {
  const box = await canvas.boundingBox();
  const x = Math.round(box.x + box.width * .45);
  const y = Math.round(box.y + box.height * .6);
  if (mobile) {
    const session = await page.context().newCDPSession(page);
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 5; i++) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove", touchPoints: [{ x: x + i * 7, y: y - i * 3 }],
      });
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await session.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 55, y - 24, { steps: 8 });
    await page.mouse.up();
  }
}

async function watch(page) {
  const errors = [];
  const requests = [];
  const failures = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("request", request => { if (orbitResources.test(request.url())) requests.push(request.url()); });
  page.on("response", response => { if (response.status() >= 400) failures.push(response.url()); });
  await page.addInitScript(() => {
    const cls = { total: 0 };
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) cls.total += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
    const contexts = new Set();
    let peak = 0;
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...args) {
      const context = getContext.apply(this, args);
      if (args[0] === "webgl2" && context) {
        contexts.add(context);
        peak = Math.max(peak, [...contexts].filter(context => !context.isContextLost()).length);
      }
      return context;
    };
    window.propShelfMetrics = () => ({
      cls: cls.total, overflow: document.documentElement.scrollWidth - innerWidth,
      peak, live: [...contexts].filter(context => !context.isContextLost()).length,
    });
  });
  return { errors, requests, failures };
}

for (const [width, height] of viewports) {
  test.describe(`${width}×${height}`, () => {
    const mobile = width === 390;
    test.use({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, reducedMotion: "no-preference" });
    for (const [lang, route, path] of routes) {
      test(`${lang} ${route} switches six static previews and keeps one live orbit`, async ({ page }) => {
        const { errors, requests, failures } = await watch(page);
        await page.goto(path);
        const shelf = page.locator("[data-prop-shelf]");
        const sidebar = shelf.locator(".prop-shelf-sidebar");
        const cards = shelf.locator(".prop-card");
        const previewCount = shelf.locator("canvas");
        const mode2D = shelf.locator('[data-prop-mode="2d"]');
        const mode3D = shelf.locator('[data-prop-mode="3d"]');
        const torch = shelf.locator('[data-prop-id="torch-wall"]');
        const chest = shelf.locator('[data-prop-id="chest-wood"]');
        await expect(cards).toHaveCount(route === "props" ? 8 : 12);
        await expect(mode2D).toHaveAttribute("aria-selected", "true");
        const ids = await page.locator("[id]").evaluateAll(nodes => nodes.map(node => node.id));
        expect(new Set(ids).size).toBe(ids.length);
        await imagesMatch(shelf, "iso-standard");
        if (mobile && route === "free-assets") {
          const filterToggle = page.locator("[data-catalog-filter-toggle]");
          await expect(filterToggle).toBeVisible();
          const firstBox = await cards.first().boundingBox();
          expect(firstBox.y).toBeLessThan(580);
          await filterToggle.click();
        }
        const positions = await cards.evaluateAll(elements => elements.map(el => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return { x, y, width, height };
        }));
        const panel = await sidebar.boundingBox();
        if (mobile) {
          expect(positions[0].y).toBeGreaterThan(panel.y + panel.height);
          expect(new Set(positions.map(p => p.x)).size).toBe(1);
        } else {
          expect(panel.width).toBe(220);
          expect(panel.x + panel.width).toBeLessThan(positions[0].x);
          const fullRows = positions.slice(0, Math.floor(positions.length / 3) * 3);
          expect(fullRows.map(p => p.x)).toEqual(fullRows.map((_, i) => positions[i % 3].x));
          expect(positions.map(p => p.y)).toEqual(positions.map((_, i) => positions[i - i % 3].y));
          if (route === "props") {
            const [left, right] = positions.slice(-2);
            expect(left.x).toBe(positions[0].x);
            expect(left.width).toBeCloseTo(right.width, 1);
            expect(right.x + right.width).toBeCloseTo(positions[2].x + positions[2].width, 1);
          }
        }
        const stem = `${lang}-${width}-${route}`;
        if (width === 1440 && route === "home-s3" && lang === "zh") await capture(shelf, stem + "-2d-iso");
        else if ((route === "home-s3" && (lang === "zh" || width === 1440)) || (width === 1440 && route !== "home-s3")) await capture(shelf, stem + "-2d");

        for (const view of presets) {
          await shelf.locator(`[data-prop-view="${view}"]`).click();
          await imagesMatch(shelf, view);
        }
        await shelf.locator('[data-prop-view="front-ortho"]').click();
        const pixel64 = shelf.locator('[data-prop-size="64"]');
        await pixel64.click();
        await imagesMatch(shelf, "front-ortho", 64);
        const activeBorder = await mode2D.evaluate(button => getComputedStyle(button).borderTopColor);
        await expect(pixel64).toHaveCSS("border-top-color", activeBorder);
        if (lang === "zh" && width === 1440 && route === "home-s3") await capture(shelf, stem + "-2d-front-64px");
        await shelf.locator('[data-prop-size="128"]').click();
        await imagesMatch(shelf, "front-ortho", 128);
        await shelf.locator('[data-prop-view="iso-standard"]').click();
        await shelf.locator('[data-prop-size="256"]').click();
        expect(requests).toEqual([]);

        const gridTop = () => shelf.evaluate(element => (
          element.querySelector(".catalog-grid").getBoundingClientRect().top - element.getBoundingClientRect().top
        ));
        const initialGridTop = await gridTop();
        await mode3D.click();
        expect(await gridTop()).toBe(initialGridTop);
        await expect(mode3D).toHaveAttribute("aria-selected", "true");
        await expect(shelf.locator("[data-prop-shelf-exit]")).toBeDisabled();
        await expect(previewCount).toHaveCount(0);
        expect(requests).toEqual([]);
        await torch.locator("[data-prop-orbit]").click();
        const torchCanvas = torch.locator("canvas");
        await expect(torch.locator("[data-orbit-state=ready]")).toBeVisible();
        await expect(torchCanvas).toBeFocused();
        await expect(torchCanvas).toHaveCSS("touch-action", "none");
        await expect(previewCount).toHaveCount(1);
        await torchCanvas.scrollIntoViewIfNeeded();
        const sample = await orbitPixels(torchCanvas);
        expect(new Set(sample).size).toBeGreaterThan(40);
        expect(sample.some(value => value > 100)).toBe(true);
        const box = await torchCanvas.boundingBox();
        expect(box.width / box.height).toBeCloseTo(16 / 10, 1);
        await drag(page, torchCanvas, mobile);
        await expect.poll(async () => changedFraction(sample, await orbitPixels(torchCanvas))).toBeGreaterThan(.02);
        await expect(torch.locator(".catalog-cta")).toBeVisible();
        await expect(torch.locator("a[download]")).toBeVisible();
        expect(requests.some(url => /torch-wall_LOD0\.glb/.test(url))).toBe(true);
        if (lang === "zh" && (width === 1440 || (mobile && route === "free-assets"))) await capture(shelf, stem + "-3d-active");
        if (mobile && route === "free-assets") await capture(torch, stem + "-torch-card");

        await chest.locator("[data-prop-orbit]").click();
        await expect(chest.locator("[data-orbit-state=ready]")).toBeVisible();
        await expect(torchCanvas).toHaveCount(0);
        await expect(torch.locator(".prop-card-model")).toBeVisible();
        await expect(previewCount).toHaveCount(1);
        expect(await page.evaluate(() => window.propShelfMetrics().live)).toBe(1);
        await mode2D.click();
        await expect(previewCount).toHaveCount(0);
        await imagesMatch(shelf, "iso-standard");
        expect(await page.evaluate(() => window.propShelfMetrics())).toEqual({ cls: 0, overflow: 0, peak: 1, live: 0 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        expect(errors).toEqual([]);
        expect(failures).toEqual([]);
      });
    }
  });
}

test("deep links, keyboard controls and hub channel filters preserve the shelf state", async ({ page }) => {
  const { errors, requests } = await watch(page);
  await page.goto("/zh/free-assets/?type=props&format=glb&propView=topdown-30&propMode=3d");
  const shelf = page.locator("[data-prop-shelf]");
  const mode3D = shelf.locator('[data-prop-mode="3d"]');
  const mode2D = shelf.locator('[data-prop-mode="2d"]');
  const launch = shelf.locator("[data-prop-orbit]").first();
  const canvas = shelf.locator("canvas");
  await expect(mode3D).toHaveAttribute("aria-selected", "true");
  await imagesMatch(shelf, "topdown-30");
  expect(requests).toEqual([]);
  await launch.press("Enter");
  await expect(canvas).toBeFocused();
  const initial = await orbitPixels(canvas);
  await canvas.press("ArrowRight");
  await expect.poll(async () => changedFraction(initial, await orbitPixels(canvas))).toBeGreaterThan(.02);
  await shelf.locator("[data-prop-reset]:visible").click();
  await expect.poll(async () => changedFraction(initial, await orbitPixels(canvas))).toBeLessThan(.005);
  await canvas.press("=");
  await expect.poll(async () => changedFraction(initial, await orbitPixels(canvas))).toBeGreaterThan(.02);
  await shelf.locator("[data-prop-reset]:visible").click();
  await expect.poll(async () => changedFraction(initial, await orbitPixels(canvas))).toBeLessThan(.005);
  await canvas.hover();
  await page.mouse.wheel(0, -220);
  await expect.poll(async () => changedFraction(initial, await orbitPixels(canvas))).toBeGreaterThan(.02);
  const chest = shelf.locator('[data-prop-id="chest-wood"]');
  const [download] = await Promise.all([page.waitForEvent("download"), chest.locator("a[download]").click()]);
  expect(download.suggestedFilename()).toBe("chest-wood.zip");
  expect((await readFile(await download.path())).subarray(0, 4)).toEqual(Buffer.from([80, 75, 3, 4]));
  await expect(canvas).toBeVisible();
  await canvas.press("Escape");
  await expect(canvas).toHaveCount(0);
  await expect(launch).toBeFocused();
  await launch.press("Enter");
  await expect(canvas).toBeVisible();
  await shelf.locator("[data-prop-shelf-exit]").click();
  await expect(canvas).toHaveCount(0);
  await expect(launch).toBeFocused();
  await launch.press("Enter");
  await expect(canvas).toBeVisible();
  await page.locator('[data-filter="sounds"]').click();
  await expect(shelf).toBeHidden();
  await expect(canvas).toHaveCount(0);
  await expect(page.locator("[data-sfx-pack]").first()).toBeVisible();
  await page.locator('[data-filter="props"]').click();
  await mode3D.press("ArrowLeft");
  await expect(mode2D).toBeFocused();
  await expect(mode2D).toHaveAttribute("aria-selected", "true");
  await shelf.locator('[data-prop-view="topdown-30"]').press("ArrowRight");
  await imagesMatch(shelf, "iso-low-20");
  expect(new URL(page.url()).searchParams.get("propView")).toBe("iso-low-20");
  expect(new URL(page.url()).searchParams.get("format")).toBe("glb");
  expect(await page.evaluate(() => window.propShelfMetrics())).toEqual({ cls: 0, overflow: 0, peak: 1, live: 0 });
  expect(errors).toEqual([]);
  await mode3D.click();
  await chest.locator("[data-prop-orbit]").click();
  await expect(canvas).toBeVisible();
  await chest.locator(".catalog-cta").click();
  await expect(page).toHaveURL(/\/zh\/free-assets\/chest-wood\/$/);
});

test("switching cards mid-download cancels the stale viewer before allocating WebGL", async ({ page }) => {
  const { errors } = await watch(page);
  let unblock;
  const gate = new Promise(resolve => { unblock = resolve; });
  await page.route("**/torch-wall_LOD0.glb", async route => {
    await gate;
    await route.continue().catch(() => {});
  });
  await page.goto("/free-assets/props/?propMode=3d");
  const torch = page.locator('[data-prop-id="torch-wall"]');
  const chest = page.locator('[data-prop-id="chest-wood"]');
  const request = page.waitForRequest("**/torch-wall_LOD0.glb");
  await torch.locator("[data-prop-orbit]").click();
  await request;
  await expect(torch.locator("[data-orbit-state=loading]")).toBeVisible();
  expect(await page.evaluate(() => window.propShelfMetrics().live)).toBe(0);
  await chest.locator("[data-prop-orbit]").click();
  await expect(chest.locator("[data-orbit-state=ready]")).toBeVisible();
  unblock();
  await expect(torch.locator("canvas")).toHaveCount(0);
  expect(await page.evaluate(() => window.propShelfMetrics())).toEqual({ cls: 0, overflow: 0, peak: 1, live: 1 });
  expect(errors).toEqual([]);
});

test("unavailable WebGL leaves the card usable and supports retry", async ({ page }) => {
  const { errors } = await watch(page);
  await page.addInitScript(() => {
    window.denyWebGL = true;
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind === "webgl2" && window.denyWebGL ? null : getContext.call(this, kind, ...args);
    };
  });
  await page.goto("/free-assets/props/?propMode=3d");
  const torch = page.locator('[data-prop-id="torch-wall"]');
  const launch = torch.locator("[data-prop-orbit]");
  await launch.click();
  await expect(torch.getByRole("status")).toContainText("3D rendering is unavailable");
  await expect(launch).toBeFocused();
  await expect(torch.locator(".prop-card-model")).toBeVisible();
  await expect(torch.locator("a[download]")).toBeVisible();
  await expect(page.locator("[data-prop-shelf] canvas")).toHaveCount(0);
  await page.locator('[data-prop-mode="2d"]').click();
  await expect(torch.getByRole("status")).toBeEmpty();
  await page.locator('[data-prop-mode="3d"]').click();
  await page.evaluate(() => { window.denyWebGL = false; });
  await launch.click();
  await expect(torch.locator("[data-orbit-state=ready]")).toBeVisible();
  await expect(torch.getByRole("status")).toBeEmpty();
  expect(errors).toEqual([]);
});

test("all five languages keep both mode panels within a 320px viewport", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const locale of ["en", "zh", "ja", "ko", "es"]) {
    await page.goto(`${locale === "en" ? "" : "/" + locale}/free-assets/props/`);
    const shelf = page.locator("[data-prop-shelf]");
    const box = await shelf.boundingBox();
    expect(box.x).toBeGreaterThan(0);
    expect(box.x + box.width).toBeLessThan(320);
    const css = await shelf.locator(".prop-shelf-views").evaluate(row => ({
      scroll: row.scrollWidth > row.clientWidth, overflow: getComputedStyle(row).overflowX,
    }));
    expect(css).toEqual({ scroll: true, overflow: "auto" });
    await shelf.locator('[data-prop-mode="3d"]').click();
    await expect(shelf.locator('[role="tabpanel"]:not([inert])')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
});
