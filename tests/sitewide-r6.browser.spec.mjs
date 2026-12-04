import { expect, test } from "@playwright/test";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { join } from "node:path";
import sharp from "sharp";

const screenshots = process.env.R6_SCREENSHOTS;
const routes = [
  "", "godot-pixel-art-vfx/", "unity-pixel-art-vfx/", "phaser-pixel-art-vfx/",
  "pixel-art-explosion-sprites/", "effects/", "effects/fireball/", "game-feel/",
  "damage-numbers/", "templates/", "tools/", "free-assets/", "free-assets/chest-wood/", "about/",
  "vfx-generator/", "editor/", "free-assets/props/", "free-assets/sounds/", "free-assets/icons/",
  "templates/upgrade-draft/", "image-to-pixel-art/", "audio-envelope/",
];
const extraRoutes = [
  "feel/", "feel/hit/", "feel/boss-hp/", "feel/jump/", "feel/move/", "feel/camera/", "feel/spring/",
  "camera-shake/", "weapon-switch/", "reload/", "typewriter/", "dash-ghost/", "audio-scenes/",
  "text-fit/", "sprite-sheet/", "normal-map/", "pixel-art-upscaler/", "free-resources/", "free-icons/",
  "templates/gacha/", "templates/save-load/", "templates/settlement/", "free-assets/barrel-wood/",
  "contact/", "privacy/", "terms/", "credits/",
];
const viewports = [
  { width: 1440, height: 900 }, { width: 1150, height: 820 }, { width: 390, height: 844 },
];
const languages = { en: "Home", zh: "首页", ja: "ホーム", ko: "홈", es: "Inicio" };
const localPath = (lang, route) => `/${lang === "en" ? "" : lang + "/"}${route}`;

async function checkPage(page, route, lang, viewport, capture) {
  await page.setViewportSize(viewport);
  const errors = { console: [], page: [] };
  page.on("console", message => { if (message.type() === "error") errors.console.push(message.text()); });
  page.on("pageerror", error => errors.page.push(error.stack ?? error.message));
  await page.addInitScript(() => {
    window.r6Shifts = [];
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) {
          window.r6Shifts.push({
            value: entry.value,
            sources: entry.sources.map(source => ({
              node: source.node?.className || source.node?.nodeName,
              before: source.previousRect.toJSON(),
              after: source.currentRect.toJSON(),
            })),
          });
        }
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  expect((await page.goto(localPath(lang, route) + (route === "editor/" ? "?fx=fire/fireball" : ""))).status()).toBe(200);
  await expect(page.locator("h1")).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
  if (route === "effects/") await expect(page.locator("#grid .tile").first()).toBeVisible();
  if (route === "effects/fireball/") await expect(page.locator(".fxp-live")).toBeVisible();
  await page.waitForTimeout(300);
  const layout = await page.evaluate(() => {
    const rect = el => el.getBoundingClientRect();
    const nav = [...document.querySelectorAll(".nav-channels > a, .nav-channels summary, .head .cmdk-trigger, .head .lang, .head .theme-toggle")];
    const box = el => ({ x: rect(el).x, right: rect(el).right, center: rect(el).y + rect(el).height / 2 });
    const contentWidth = document.documentElement.clientWidth;
    const overflow = document.documentElement.scrollWidth - contentWidth;
    return {
      cls: window.r6Shifts.reduce((total, entry) => total + entry.value, 0),
      shifts: window.r6Shifts,
      viewportWidth: innerWidth,
      overflow,
      offenders: overflow > 0 ? [...document.querySelectorAll("body *")].filter(el => rect(el).right > contentWidth + 1).slice(0, 10).map(el => el.className) : [],
      nav: nav.filter(el => el.getClientRects().length).map(box),
      brand: box(document.querySelector(".head .brand")),
    };
  });
  const home = page.locator("#site-channels > a").first();
  await expect(home).toHaveText(languages[lang]);
  await expect(home).toHaveAttribute("href", localPath(lang, ""));
  if (!route) await expect(home).toHaveAttribute("aria-current", "page");
  if (viewport.width >= 1024) {
    await expect(home).toBeVisible();
    expect.soft(Math.max(...layout.nav.map(item => item.center)) - Math.min(...layout.nav.map(item => item.center)), "header is on a single row").toBeLessThan(3);
    expect.soft(layout.nav[0].x, "brand and navigation do not overlap").toBeGreaterThan(layout.brand.right);
    expect.soft(layout.nav.every(item => item.x >= 0 && item.right <= viewport.width)).toBe(true);
  } else {
    await expect(home).toBeHidden();
  }
  expect.soft(layout.viewportWidth, "layout viewport matches the requested width").toBe(viewport.width);
  expect.soft(layout.overflow, JSON.stringify(layout.offenders)).toBe(0);
  expect.soft(layout.cls, JSON.stringify(layout.shifts)).toBe(0);
  expect.soft(errors.console).toEqual([]);
  expect.soft(errors.page).toEqual([]);
  if (capture && screenshots) {
    const slug = route ? route.slice(0, -1).replaceAll("/", "-") : "home";
    const target = join(screenshots, `${viewport.width}x${viewport.height}`);
    await mkdir(target, { recursive: true });
    await page.screenshot({ path: join(target, `${lang}-${slug}.png`), animations: "disabled" });
    if (route === "godot-pixel-art-vfx/") {
      const setup = await page.locator("[data-r3-tutorial]").boundingBox();
      const full = await page.screenshot({ path: join(target, `${lang}-${slug}-full.png`), fullPage: true, animations: "disabled" });
      await sharp(full).extract({ left: 0, top: Math.floor(setup.y) - 12, width: viewport.width, height: Math.ceil(setup.height) + 24 })
        .toFile(join(target, `${lang}-${slug}-setup.png`));
    }
  }
}

for (const viewport of viewports) {
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    const mobile = viewport.width === 390;
    test.use({ viewport, isMobile: mobile, hasTouch: mobile });
    for (const lang of ["en", "zh"]) {
      for (const route of routes) {
        test(`${lang} ${route || "home"}`, async ({ page }) => checkPage(page, route, lang, viewport, true));
      }
    }
  });
}

test.describe("additional mobile templates", () => {
  test.use({ viewport: viewports[2], isMobile: true, hasTouch: true });
  for (const route of extraRoutes) {
    test(`zh ${route}`, async ({ page }) => checkPage(page, route, "zh", viewports[2], true));
  }
});

for (const lang of Object.keys(languages)) {
  test(`${lang} 1024 navigation and guide`, async ({ page }) => {
    await checkPage(page, "godot-pixel-art-vfx/", lang, { width: 1024, height: 768 }, true);
    const cards = page.locator("[data-guide-effect]");
    const hrefs = await cards.locator(".catalog-actions a").evaluateAll(elements => elements.map(link => link.href));
    for (const href of hrefs) expect((await page.request.get(href)).status()).toBe(200);
    const positions = await cards.evaluateAll(elements => elements.map(card => {
      const { x, y, height } = card.getBoundingClientRect();
      return { x, y, height };
    }));
    expect(new Set(positions.map(item => item.y)).size).toBe(2);
    for (const row of [positions.slice(0, 3), positions.slice(3)]) {
      expect(new Set(row.map(item => item.x)).size).toBe(3);
      expect(new Set(row.map(item => item.height)).size).toBe(1);
    }
  });
}

test("mobile drawer, FAQ and clipboard retain their interactions", async ({ page, context, baseURL }) => {
  await checkPage(page, "godot-pixel-art-vfx/", "zh", { width: 320, height: 740 }, false);
  const menu = page.locator(".nav-toggle");
  await menu.click();
  await expect(page.locator("#site-channels > a").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  const question = page.locator("[data-r3-faq] details").first();
  await question.locator("summary").click();
  await expect(question.locator("p")).toBeVisible();
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
  await page.locator("[data-copy-code]").click();
  await expect(page.locator("[data-copy-code]")).toHaveAttribute("data-copy-success", "");
  await expect(page.locator(".code-panel-status")).toContainText("已复制");
  if (screenshots) {
    const target = join(screenshots, "320x740");
    await mkdir(target, { recursive: true });
    await page.screenshot({ path: join(target, "zh-godot-copy-confirmation.png") });
  }
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).toBe(await page.locator(".code-panel pre code").textContent());
});

test("the home navigation is stable when HTML arrives in chunks", async ({ page, baseURL }) => {
  const html = await readFile("dist/index.html", "utf8");
  const searchStart = html.indexOf('<button class="cmdk-trigger"');
  expect(searchStart).toBeGreaterThan(0);
  const server = createServer(async (request, response) => {
    if (request.url === "/") {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.write(html.slice(0, searchStart));
      await delay(800);
      response.end(html.slice(searchStart));
    } else {
      const resource = await fetch(new URL(request.url, baseURL));
      response.statusCode = resource.status;
      response.setHeader("Content-Type", resource.headers.get("content-type") ?? "application/octet-stream");
      response.end(Buffer.from(await resource.arrayBuffer()));
    }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = `http://127.0.0.1:${server.address().port}`;
    await page.setViewportSize(viewports[0]);
    await page.addInitScript(() => {
      window.partialLoadCLS = 0;
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.partialLoadCLS += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(address);
    await expect(page.locator("#site-channels > a").first()).toBeVisible();
    await page.waitForTimeout(300);
    const result = await page.evaluate(() => ({
      cls: window.partialLoadCLS,
      firstPaint: performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
      responseEnd: performance.getEntriesByType("navigation")[0].responseEnd,
    }));
    expect(result.firstPaint, "the browser painted the incomplete response").toBeLessThan(result.responseEnd);
    expect(result.cls).toBe(0);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test("all generated public HTML routes and redirects respond over HTTP", async ({ baseURL }) => {
  test.setTimeout(90_000);
  const files = (await readdir("dist", { recursive: true })).filter(file => file.endsWith(".html"));
  const redirects = (await readFile("dist/_redirects", "utf8")).split("\n")
    .map(line => line.trim().split(/\s+/))
    .filter(([from, , status]) => from?.startsWith("/") && status === "301" && !from.includes("*"));
  const aliases = new Map(redirects);
  const publicPaths = files.filter(file => file !== "404.html").map(file => "/" + file.replace(/(^|\/)index\.html$/, "$1"))
    .filter(path => !aliases.has(path));
  const failures = [];
  async function check(from, status, location) {
    const response = await fetch(new URL(from, baseURL), { redirect: "manual" });
    if (response.status !== status || (location && response.headers.get("location") !== location)) {
      failures.push([from, response.status, response.headers.get("location")]);
    }
    await response.body?.cancel();
  }
  const requests = publicPaths.map(path => [path, 200]);
  requests.push(...redirects.map(([from, to]) => [from, 301, to]));
  requests.push(["/en/godot-pixel-art-vfx?src=qa", 301, "/godot-pixel-art-vfx/?src=qa"]);
  requests.push(["/zh/free-assets", 301, "/zh/free-assets/"], ["/r6-missing-page/", 404]);
  for (let i = 0; i < requests.length; i += 8) {
    await Promise.all(requests.slice(i, i + 8).map(args => check(...args)));
  }
  expect(failures).toEqual([]);
  console.log(`HTTP checks: ${publicPaths.length} canonical HTML routes, ${redirects.length + 2} redirects, one 404`);
});
