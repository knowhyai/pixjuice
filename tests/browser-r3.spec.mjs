import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const baseURL = process.env.R3_BASE_URL ?? "http://127.0.0.1:4183";
const output = process.env.R3_SCREENSHOTS;
const sizeCases = [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
];
const guides = ["unity-pixel-art-vfx", "godot-pixel-art-vfx", "phaser-pixel-art-vfx", "pixel-art-explosion-sprites"];
const paths = ["free-assets", "effects", ...guides];

async function watchPage(page) {
  const errors = [];
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    window.layoutChanges = [];
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.layoutChanges.push({
          value: entry.value,
          nodes: entry.sources.map(({ node }) => node?.id || node?.className || node?.nodeName),
        });
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  return errors;
}

async function ready(page, path) {
  const response = await page.goto(baseURL + path, { waitUntil: "networkidle" });
  expect(response.status()).toBe(200);
  await page.evaluate(() => document.fonts.ready);
}

async function checkLayout(page, errors) {
  const metrics = await page.evaluate(() => ({
    cls: window.layoutChanges.reduce((sum, entry) => sum + entry.value, 0),
    shifts: window.layoutChanges,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  expect(metrics.cls, JSON.stringify(metrics.shifts)).toBe(0);
  expect(metrics.overflow).toBe(0);
  expect(errors).toEqual([]);
}

async function capture(page, width, name) {
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.screenshot({ path: join(output, `${width}-${name}.png`) });
}

for (const viewport of sizeCases) {
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, isMobile: viewport.width === 375, hasTouch: viewport.width === 375 });

    test("home recolors the same frame, changes effect, and opens the matching look in the editor", async ({ page }) => {
      const errors = await watchPage(page);
      await page.emulateMedia({ reducedMotion: "reduce" });
      const response = await page.goto(baseURL + "/", { waitUntil: "commit" });
      expect(response.status()).toBe(200);
      await expect(page.getByRole("button", { name: "Fireball", exact: true })).toBeEnabled({ timeout: 3000 });
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);
      const canvas = page.locator(".hero-art canvas:not(.hero-transition)");
      const pixels = () => canvas.evaluate(node => node.toDataURL());
      await expect(canvas).toBeVisible();
      await expect(page.getByRole("button", { name: "Fireball", exact: true })).toBeEnabled();
      await capture(page, viewport.width, "home-default");
      const paletteButton = name => page.getByRole("group", { name: "Choose palette" }).getByRole("button", { name, exact: true });
      const fxButton = name => page.getByRole("group", { name: "Choose effect" }).getByRole("button", { name, exact: true });
      const bounds = () => page.locator(".home-hero").evaluate(node => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return { x: x + scrollX, y: y + scrollY, width, height };
      });
      const initialBounds = await bounds();
      const defaultPixels = await pixels();
      for (const name of ["Arcane", "Cyan", "Venom", "Gold"]) {
        const before = await pixels();
        await paletteButton(name).click();
        expect(await pixels()).not.toBe(before);
        await expect(paletteButton(name)).toHaveAttribute("aria-pressed", "true");
      }
      await paletteButton("Default").click();
      expect(await pixels()).toBe(defaultPixels);
      for (const name of ["Slash", "Lightning", "Explosion"]) {
        const previous = await pixels();
        await fxButton(name).click();
        expect(await pixels()).not.toBe(previous);
        const original = await pixels();
        await paletteButton("Cyan").click();
        expect(await pixels()).not.toBe(original);
        await paletteButton("Default").click();
        expect(await pixels()).toBe(original);
      }
      await paletteButton("Venom").click();
      expect(await bounds()).toEqual(initialBounds);
      await checkLayout(page, errors);
      await capture(page, viewport.width, "home-explosion-venom");
      const editor = page.locator("[data-hero-editor]");
      await expect(editor).toHaveAttribute("href", /editor\/\?fx=explosions\/small-explosion&pal=poison$/);
      await editor.click();
      await expect(page.locator("#pal")).toHaveValue("poison");
      expect(new URL(page.url()).searchParams.get("fx")).toBe("explosions/small-explosion");
      expect(errors).toEqual([]);
    });

    test("home animates independently of form controls at normal motion settings", async ({ page }) => {
      const errors = await watchPage(page);
      await ready(page, "/");
      const canvas = page.locator(".hero-art canvas:not(.hero-transition)");
      await expect(canvas).toBeVisible();
      const start = await canvas.evaluate(node => node.toDataURL());
      await expect.poll(() => canvas.evaluate(node => node.toDataURL())).not.toBe(start);
      await checkLayout(page, errors);
    });

    for (const slug of paths) {
      test(`/${slug}/ renders with no errors, overflow or layout shifts`, async ({ page }) => {
        const errors = await watchPage(page);
        await ready(page, `/${slug}/`);
        await expect(page.locator("h1")).toBeVisible();
        if (guides.includes(slug)) {
          await expect(page.locator("[data-guide-effect]").first()).toBeVisible();
          await expect(page.locator("[data-guide-effect] .catalog-cta").first()).toHaveAttribute("href", /^\/editor\/\?fx=/);
          const faq = page.locator("[data-r3-faq] details").first();
          await faq.locator("summary").click();
          await expect(faq.locator("p")).toBeVisible();
          await faq.locator("summary").click();
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        }
        await checkLayout(page, errors);
        await capture(page, viewport.width, slug);
      });
    }
  });
}

test("SSR image and four guides remain usable with JavaScript disabled", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: sizeCases[1], isMobile: true });
  try {
    const page = await context.newPage();
    await ready(page, "/");
    const still = page.locator(".hero-art img");
    await expect(still).toBeVisible();
    expect(await still.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    await expect(page.locator(".hero-art canvas:not(.hero-transition)")).toBeHidden();
    await capture(page, 375, "home-no-js");
    for (const slug of guides) {
      await ready(page, `/${slug}/`);
      await expect(page.locator("[data-r3-tutorial] p").first()).toBeVisible();
      await expect(page.locator("[data-r3-faq] summary")).toHaveCount(4);
    }
  } finally {
    await context.close();
  }
});

test("localized mobile hero and guide paths stay within 375px", async ({ browser }) => {
  const context = await browser.newContext({ viewport: sizeCases[1], isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  try {
    const page = await context.newPage();
    const errors = await watchPage(page);
    for (const lang of ["zh", "ja", "ko", "es"]) {
      await ready(page, `/${lang}/`);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await page.locator('[data-hero-pal="gold"]').click();
      await expect(page.locator("[data-hero-editor]")).toHaveAttribute("href", new RegExp(`/${lang}/editor/.*pal=gold`));
      await checkLayout(page, errors);
      for (const slug of ["free-assets", ...guides]) {
        await ready(page, `/${lang}/${slug}/`);
        await expect(page.locator("html")).toHaveAttribute("lang", lang);
        await checkLayout(page, errors);
      }
    }
  } finally {
    await context.close();
  }
});

test("the old asset roots redirect directly while the canonical collection is indexed", async ({ request }) => {
  for (const prefix of ["", "/zh", "/ja", "/ko", "/es"]) {
    for (const slash of ["", "/"]) {
      const res = await request.get(baseURL + prefix + "/assets" + slash + "?tag=props", { maxRedirects: 0 });
      expect(res.status()).toBe(301);
      expect(res.headers().location).toBe(prefix + "/free-assets/?tag=props");
    }
    const res = await request.get(baseURL + prefix + "/free-assets/");
    expect(res.status()).toBe(200);
    expect(await res.text()).not.toMatch(/<meta name="robots" content="[^"]*noindex/i);
  }
});


test("engine guide cards produce the matching downloadable ZIPs", async ({ page }) => {
  const errors = await watchPage(page);
  for (const [engine, extension] of [["unity", "slice-spec.json"], ["godot", ".tres"], ["phaser", ".json"]]) {
    await ready(page, `/${engine}-pixel-art-vfx/`);
    await page.locator("[data-guide-effect] .catalog-cta").first().click();
    const button = page.locator(`#exp-${engine}`);
    await expect(button).toBeEnabled();
    const downloadPromise = page.waitForEvent("download");
    await button.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(new RegExp(`-${engine}\\.zip$`));
    const members = execFileSync("unzip", ["-Z1", await download.path()], { encoding: "utf8" }).trim().split("\n");
    expect(members).toHaveLength(3);
    expect(members.some(name => name.endsWith(extension))).toBe(true);
    expect(members.some(name => name.endsWith(".png"))).toBe(true);
    expect(members).toContain("README.txt");
  }
  expect(errors).toEqual([]);
});
