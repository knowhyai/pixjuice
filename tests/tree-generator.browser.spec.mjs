import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { unzipSync } from "fflate";
import sharp from "sharp";
import { gameViews } from "../src/lib/assets/game-views.mjs";
import { styles } from "../src/tree-gen/settings.mjs";

const shots = process.env.TREE_QA_SHOTS;
const signature = bytes => createHash("sha256").update(bytes).digest("hex");
const viewports = [{ width: 1440, height: 900 }, { width: 1150, height: 820 }, { width: 390, height: 844 }];
const canvas = page => page.locator("#tree-canvas");
const snap = page => canvas(page).evaluate(element => element.toDataURL());
const ready = page => expect(page.locator(".tree-stage")).toHaveAttribute("data-ready", "true", { timeout: 25000 });
const screenshot = async (target, name) => {
  if (!shots) return;
  await mkdir(shots, { recursive: true });
  await target.screenshot({ path: join(shots, name + ".png"), animations: "disabled" });
};
async function download(page, action) {
  const result = page.waitForEvent("download", { timeout: 45000 });
  await page.locator(`[data-tree-export="${action}"]`).click();
  const file = await result;
  expect(await file.failure()).toBeNull();
  return readFile(await file.path());
}

async function checkPNG(input, width, height = width) {
  const bytes = Buffer.from(input);
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height, info.channels]).toEqual([width, height, 4]);
  let clear = 0, colored = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) clear++;
    if (data[i + 3] > 200 && Math.max(data[i], data[i + 1], data[i + 2]) > 35) colored++;
  }
  expect(clear).toBeGreaterThan(width * height * 0.12);
  expect(colored).toBeGreaterThan(width * height * 0.009);
  return bytes;
}
function watch(page) {
  const errors = [], warnings = [], failed = [], textures = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
    if (message.type() === "warning" && /THREE.*deprecat/i.test(message.text())) warnings.push(message.text());
  });
  page.on("response", response => {
    const url = new URL(response.url());
    if (response.status() >= 400) failed.push(response.status() + " " + url.pathname);
    if (url.pathname.includes("/vendor/tree-js-textures/")) textures.push(url);
  });
  return { errors, warnings, failed, textures };
}

for (const lang of ["zh", "en"]) for (const viewport of viewports) {
  const label = lang + "-" + viewport.width;
  test(`${label} renders and changes species, style, seasons, views and output size`, async ({ page }) => {
    const results = watch(page);
    await page.setViewportSize(viewport);
    await page.addInitScript(() => {
      window.treeCLS = [];
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.treeCLS.push({
          value: entry.value, sources: entry.sources.map(source => ({
            node: source.node?.id || source.node?.className || source.node?.nodeName,
            from: source.previousRect.toJSON(), to: source.currentRect.toJSON(),
          })),
        });
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto((lang === "en" ? "" : "/" + lang) + "/tree-generator/");
    await ready(page);
    const opening = await snap(page);
    const { x, y, width, height } = await canvas(page).boundingBox();
    const stage = await page.locator(".tree-stage").boundingBox();
    expect(x).toBeGreaterThanOrEqual(stage.x);
    expect(y).toBeGreaterThanOrEqual(stage.y);
    expect(x + width).toBeLessThanOrEqual(stage.x + stage.width + 1);
    expect(y + height).toBeLessThanOrEqual(stage.y + stage.height + 1);
    await checkPNG(Buffer.from(opening.split(",")[1], "base64"), 256);
    await expect(page.locator("#tree-species option")).toHaveCount(29);
    await expect(page.locator("#tree-style option")).toHaveCount(7);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect(await page.evaluate(() => window.treeCLS)).toEqual([]);
    await screenshot(page, label + "-first-screen");
    const groups = await page.locator(".tree-export .vfx-zone").evaluateAll(nodes => nodes.map(node => {
      const r = node.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, width: r.width };
    }));
    if (viewport.width >= 1150) {
      expect(groups.map(group => group.top)).toEqual(Array(3).fill(groups[0].top));
      expect(Math.abs(groups[2].left - groups[1].right)).toBeLessThan(1);
      expect(groups[2].width).toBeGreaterThan(150);
      const header = page.locator(".nav-channels");
      const rowTops = await header.locator(":scope > *").evaluateAll(nodes => nodes.map(node => Math.round(node.getBoundingClientRect().top)));
      expect(new Set(rowTops).size).toBe(1);
    } else {
      expect(groups[1].top).toBeGreaterThan(groups[0].top);
      expect(groups[2].top).toBeGreaterThan(groups[1].top);
    }
    await page.locator('[data-tree-preset="cherry"]').click();
    await ready(page);
    await expect.poll(() => snap(page)).not.toBe(opening);
    const cherry = await snap(page);
    await page.locator("#tree-style").selectOption("stylized");
    await ready(page);
    await expect.poll(() => snap(page)).not.toBe(cherry);
    await page.locator("#tree-pixel").selectOption("64");
    await expect(canvas(page)).toHaveAttribute("width", "64");
    const captures = new Set();
    for (const { id } of gameViews) {
      const previous = await snap(page);
      if (await page.locator("#tree-view").inputValue() !== id) {
        await page.locator("#tree-view").selectOption(id);
        await expect.poll(() => snap(page)).not.toBe(previous);
      }
      captures.add(await snap(page));
    }
    expect(captures.size).toBe(6);
    const year = new Set();
    for (const season of ["0.12", "0.38", "0.65", "0.92"]) {
      const previous = await snap(page);
      await page.locator(`[data-tree-season="${season}"]`).click();
      await expect(page.locator("#tree-season-value")).toHaveText(season);
      await expect.poll(() => snap(page)).not.toBe(previous);
      year.add(await snap(page));
    }
    expect(year.size).toBe(4);
    await page.locator("#tree-background").selectOption("checker");
    if (label === "zh-1440" || label === "zh-390") {
      await page.locator('[data-tree-season="0.65"]').click();
      await screenshot(page.locator(".tree-stage"), label + "-pixel64");
      await screenshot(page.locator(".tree-export"), label + "-export");
      await screenshot(page.locator(".tree-page .vfx-guide"), label + "-guide");
    }
    const changed = await snap(page);
    await page.locator("#tree-rotate").click();
    await expect.poll(() => snap(page)).not.toBe(changed);
    await page.locator('[data-tree-mode="3d"]').click();
    await canvas(page).focus();
    const orbitBefore = await snap(page);
    await canvas(page).press("ArrowRight");
    await expect.poll(() => snap(page)).not.toBe(orbitBefore);
    const orthographic = await snap(page);
    await page.locator("#tree-projection").selectOption("perspective");
    await expect.poll(() => snap(page)).not.toBe(orthographic);
    const still = await snap(page);
    await page.locator("#tree-wind").check();
    await expect.poll(() => snap(page)).not.toBe(still);
    await page.locator("#tree-wind").uncheck();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    expect(await page.evaluate(() => window.treeCLS)).toEqual([]);
    expect(results.textures.length).toBeGreaterThan(0);
    expect(results.textures.every(url => url.origin === new URL(page.url()).origin)).toBe(true);
    expect(results.errors).toEqual([]);
    expect(results.failed).toEqual([]);
    expect(results.warnings).toEqual([]);
    test.info().annotations.push({ type: "backend", description: await page.locator(".tree-stage").getAttribute("data-backend") });
  });
}

for (const lang of ["zh", "en"]) for (const viewport of viewports) {
  test(`${lang}-${viewport.width} downloads transparent PNGs, four seasons, six views and a textured GLB and shares exact settings`, async ({ page, context }) => {
    const results = watch(page);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize(viewport);
    // Exercise the WebGL2 fallback even on machines that support WebGPU.
    if (lang === "en") await page.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
    await page.goto((lang === "en" ? "" : "/" + lang) + "/tree-generator/");
    await ready(page);
    if (lang === "en") await expect(page.locator(".tree-stage")).toHaveAttribute("data-backend", "webgl2");
    await checkPNG(await download(page, "png"), 256);
    for (const size of [512, 128]) {
      await page.locator("#tree-pixel").selectOption(String(size));
      await checkPNG(await download(page, "png"), size);
    }
    await page.locator("#tree-species").selectOption("cherry");
    await ready(page);
    const styleCaptures = new Set();
    for (const style of styles) {
      await page.locator("#tree-style").selectOption(style);
      await ready(page);
      styleCaptures.add(await snap(page));
    }
    expect(styleCaptures.size).toBe(styles.length);
    await page.locator("#tree-style").selectOption("realistic");
    await ready(page);
    await page.locator("#tree-pixel").selectOption("64");
    const image = await checkPNG(await download(page, "png"), 64);
    const strip = await checkPNG(await download(page, "strip"), 256, 64);
    const frames = new Set();
    for (let i = 0; i < 4; i++) {
      const frame = await sharp(strip).extract({ left: i * 64, top: 0, width: 64, height: 64 }).png().toBuffer();
      await checkPNG(frame, 64);
      frames.add(signature(frame));
    }
    expect(frames.size).toBe(4);
    if (lang === "zh" && viewport.width === 1440 && shots) {
      await sharp(strip).resize(1024, 256, { kernel: "nearest" }).png().toFile(join(shots, "zh-four-seasons-strip.png"));
    }

    const zip = await download(page, "zip");
    expect(zip.subarray(0, 2).toString()).toBe("PK");
    const entries = unzipSync(zip);
    expect(Object.keys(entries).sort()).toEqual(["README.txt", "settings.json", ...gameViews.map(view => `views/${view.id}.png`)].sort());
    const sizes = new Set();
    for (const view of gameViews) sizes.add(signature(await checkPNG(entries[`views/${view.id}.png`], 64)));
    expect(sizes.size).toBe(6);
    const params = JSON.parse(Buffer.from(entries["settings.json"]).toString());
    expect(params.species).toBe("cherry");
    expect(params.width).toBe(64);

    const glb = await download(page, "glb");
    expect(glb.subarray(0, 4).toString()).toBe("glTF");
    expect(glb.readUInt32LE(8)).toBe(glb.length);
    const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
    expect(json.materials.every(material => material.pbrMetallicRoughness)).toBe(true);
    expect(json.meshes.length).toBeGreaterThan(1);
    expect(json.images.length).toBeGreaterThan(0);
    expect(json.animations ?? []).toEqual([]);
    if (lang === "zh" && viewport.width === 1440 && process.env.TREE_GLB_SAMPLE) await (await import("node:fs/promises")).writeFile(process.env.TREE_GLB_SAMPLE, glb);

    await page.locator("#tree-share").click();
    await expect(page.locator("#tree-share")).toHaveAttribute("data-copied", "");
    const url = new URL(await page.evaluate(() => navigator.clipboard.readText()));
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      mode: "2d", view: "iso-standard", style: "realistic", species: "cherry",
      pixel: "64", seed: "42", growth: "0.9", season: "0.62",
    });
    await page.goto(url.href);
    await ready(page);
    expect(signature(await download(page, "png"))).toBe(signature(image));
    await page.locator("#lang").selectOption(lang === "zh" ? "en" : "zh");
    await page.waitForURL(lang === "zh" ? "**/tree-generator/?*" : "**/zh/tree-generator/?*");
    await ready(page);
    await expect(page.locator("#tree-species")).toHaveValue("cherry");
    await expect(page.locator("#tree-pixel")).toHaveValue("64");
    expect(results.textures.some(url => url.pathname.includes("/enchanted/"))).toBe(true);
    expect(results.textures.some(url => url.pathname.includes("/realistic/"))).toBe(true);
    expect(results.errors).toEqual([]);
    expect(results.failed).toEqual([]);
    expect(results.warnings).toEqual([]);
    test.info().annotations.push({ type: "backend", description: await page.locator(".tree-stage").getAttribute("data-backend") });
  });
}


test("custom presets, growth and seed work with mouse, wheel and touch orbit", async ({ page, context }) => {
  const results = watch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tree-generator/");
  await ready(page);
  const oak = await snap(page);
  await page.locator('[data-tree-preset="willow"]').click();
  await ready(page);
  const willow = await snap(page);
  expect(willow).not.toBe(oak);
  await page.locator("#tree-growth").focus();
  await page.locator("#tree-growth").press("Home");
  await expect(page.locator("#tree-growth-value")).toHaveText("0.15");
  await expect.poll(() => snap(page)).not.toBe(willow);
  await page.locator('[data-tree-preset="dead"]').click();
  await ready(page);
  await expect(page.locator("#tree-style")).toHaveValue("enchanted");
  await expect(page.locator('[data-tree-preset="dead"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator("#tree-seed").fill("199");
  await page.locator("#tree-seed").blur();
  await ready(page);
  await page.locator("#tree-random").click();
  await expect(page.locator("#tree-seed")).not.toHaveValue("199");
  await ready(page);
  await page.locator("#tree-reset").click();
  await ready(page);
  for (const [control, value] of Object.entries({ species: "oak", style: "painterly", growth: "0.9", season: "0.62", seed: "42" })) {
    await expect(page.locator("#tree-" + control)).toHaveValue(value);
  }
  await checkPNG(Buffer.from((await snap(page)).split(",")[1], "base64"), 256);
  await page.locator('[data-tree-mode="3d"]').click();
  await canvas(page).scrollIntoViewIfNeeded();
  const box = await canvas(page).boundingBox();
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  const orbit = await snap(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 34, y + 20, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => snap(page)).not.toBe(orbit);
  const rotated = await snap(page);
  await page.mouse.wheel(0, -90);
  await expect.poll(() => snap(page)).not.toBe(rotated);
  const zoomed = await snap(page);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - 36, y: y - 20 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(() => snap(page)).not.toBe(zoomed);
  await cdp.detach();
  expect(results.errors).toEqual([]);
  expect(results.failed).toEqual([]);
});

test("the localized tools catalog displays the tree preview and links to its generator", async ({ page }) => {
  await page.setViewportSize(viewports[0]);
  const results = watch(page);
  await page.goto("/zh/tools/");
  const card = page.locator('main .catalog-card[href="/zh/tree-generator/"]');
  await expect(card).toContainText("树木生成器");
  expect(await card.locator("img").evaluate(img => img.decode().then(() => img.naturalWidth))).toBe(640);
  await screenshot(page.locator("main"), "zh-tools");
  await card.click();
  await ready(page);
  expect(results.errors).toEqual([]);
  expect(results.failed).toEqual([]);
});

test("existing 3D knight lab and reduced chest model render with the shared Three.js version", async ({ page }) => {
  const results = watch(page);
  await page.goto("/feel/hit/");
  await expect(page.locator("#feel-demo .feel-host-wrap")).toHaveAttribute("data-ready", "1", { timeout: 25000 });
  await expect(page.locator("#feel-demo canvas")).toBeVisible();
  await page.locator(".feel-attack").click();
  await expect(page.locator(".feel-dmg").first()).toBeVisible();
  await page.goto("/free-assets/chest-wood/");
  await page.locator(".fa-model-wrap").first().scrollIntoViewIfNeeded();
  const initialStats = page.locator('.fa-remesh [role="status"][data-ratio="1"]').first();
  await expect(initialStats).toHaveAttribute("data-triangles", /^\d+$/, { timeout: 25000 });
  const initialTriangles = Number(await initialStats.getAttribute("data-triangles"));
  const reduced = page.locator('.fa-remesh button[data-ratio="0.25"]').first();
  await reduced.click({ timeout: 25000 });
  const modelStats = page.locator('.fa-remesh [role="status"][data-ratio="0.25"]').first();
  await expect(modelStats).toHaveAttribute("data-triangles", /^\d+$/, { timeout: 25000 });
  expect(Number(await modelStats.getAttribute("data-triangles"))).toBeLessThan(initialTriangles);
  await expect(page.locator(".fa-model-wrap canvas").first()).toBeVisible();
  expect(results.errors).toEqual([]);
  expect(results.warnings).toEqual([]);
  expect(results.failed).toEqual([]);
});
