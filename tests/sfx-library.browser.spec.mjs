import { expect, test } from "@playwright/test";
import { appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const report = process.env.R4D_SCREENSHOTS;
const media = /\.(?:ogg|wav|m4a)(?:\?|$)/;
const regions = [
  ["sounds-en", "/free-assets/sounds/", "#torch-crackle-loop"],
  ["sounds-zh", "/zh/free-assets/sounds/", "#torch-crackle-loop"],
  ["home-zh", "/zh/", '[data-home-sound][data-sfx-player="barrel-break"]'],
  ["barrel-zh", "/zh/free-assets/barrel-wood/", '[data-prop-pairs] [data-sfx-player="barrel-break"]'],
  ["torch-zh", "/zh/free-assets/torch-wall/", '[data-prop-pairs] [data-sfx-player="torch-crackle-loop"]'],
];

async function setup(page, { forceAac = false } = {}) {
  const requests = [], errors = [];
  page.on("request", request => {
    if (media.test(request.url())) requests.push(request.url());
  });
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(({ forceAac }) => {
    window.sfxTest = { contexts: 0, cls: 0, events: [], analyser: null };
    if (forceAac) {
      const canPlayType = HTMLMediaElement.prototype.canPlayType;
      HTMLMediaElement.prototype.canPlayType = function(type) {
        return type.includes("vorbis") ? "" : canPlayType.call(this, type);
      };
    }
    if (PerformanceObserver.supportedEntryTypes.includes("layout-shift")) {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.sfxTest.cls += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    }
    window.AudioContext = class extends AudioContext {
      constructor(...options) {
        super(...options);
        window.sfxTest.contexts++;
      }
      createMediaElementSource(audio) {
        const source = super.createMediaElementSource(audio);
        const analyser = this.createAnalyser();
        source.connect(analyser);
        window.sfxTest.analyser = analyser;
        return source;
      }
    };
    document.addEventListener("playing", event => {
      const audio = event.target;
      if (audio instanceof HTMLAudioElement) {
        window.sfxTest.events.push({ id: audio.closest("[data-sfx-player]").dataset.sfxPlayer,
          src: audio.currentSrc, duration: audio.duration });
      }
    }, true);
    document.addEventListener("timeupdate", event => {
      const audio = event.target;
      if (!(audio instanceof HTMLAudioElement)) return;
      if (audio.loop && audio.currentTime + .1 < Number(audio.dataset.lastTime)) audio.dataset.wrapped = "true";
      audio.dataset.lastTime = String(audio.currentTime);
    }, true);
  }, { forceAac });
  return { requests, errors };
}

async function settled(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

async function layout(page) {
  await settled(page);
  const result = await page.evaluate(() => ({
    width: innerWidth,
    scroll: document.documentElement.scrollWidth,
    cls: PerformanceObserver.supportedEntryTypes.includes("layout-shift") ? window.sfxTest.cls : null,
    contexts: window.sfxTest.contexts,
    events: window.sfxTest.events,
  }));
  expect(result.scroll).toBe(result.width);
  if (result.cls !== null) expect(result.cls).toBe(0);
  return result;
}

async function verifyDownload(page, link) {
  const href = await link.getAttribute("href");
  const response = await page.request.get(href);
  expect(response.status()).toBe(200);
  const file = await response.body();
  expect(file.length).toBeGreaterThan(0);
  if (href.endsWith(".ogg")) expect(file.toString("ascii", 0, 4)).toBe("OggS");
  if (href.endsWith(".zip")) {
    expect(file.readUInt32LE()).toBe(0x04034b50);
    expect(file.length).toBeLessThan(15_000_000);
  }
  return file.length;
}

async function screen(page, filename, selector) {
  if (!report) return;
  await mkdir(report, { recursive: true });
  if (selector) await page.locator(selector).screenshot({ path: join(report, filename) });
  else await page.screenshot({ path: join(report, filename) });
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 375, height: 812 }]) {
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, isMobile: viewport.width === 375, hasTouch: viewport.width === 375 });
    for (const [name, route, clip] of regions) {
      test(name, async ({ page, browserName }, testInfo) => {
        const { requests, errors } = await setup(page);
        expect((await page.goto(route))?.status()).toBe(200);
        const player = page.locator(clip);
        const button = player.locator("[data-sfx-play]");
        await expect(button).toBeEnabled();
        await expect(player.locator("audio")).toHaveAttribute("preload", "none");
        const before = await layout(page);
        expect(before.contexts).toBe(0);
        expect(requests).toEqual([]);
        const stem = `${browserName}-${name}-${viewport.width}`;
        if (name.startsWith("sounds")) {
          await expect(page.locator("[data-sfx-card]")).toHaveCount(138);
          await expect(page.locator("[data-sfx-pack]")).toHaveCount(14);
          await screen(page, stem + "-top.png");
        }
        const loop = player.locator("[data-sfx-loop]");
        if (await loop.count()) {
          await loop.click();
          await expect(loop).toHaveAttribute("aria-pressed", "true");
          expect(requests).toEqual([]);
        }
        await button.focus();
        const beforePlay = await player.boundingBox();
        await button.press("Space");
        await expect.poll(() => page.evaluate(() => window.sfxTest.events.length)).toBe(1);
        await expect.poll(() => page.evaluate(() => {
          const analyser = window.sfxTest.analyser;
          const bins = new Uint8Array(analyser.frequencyBinCount);
          analyser.getByteFrequencyData(bins);
          return Math.max(...bins);
        })).toBeGreaterThan(10);
        expect(requests.length).toBeGreaterThan(0);
        expect(requests.every(url => url.includes("/sfx-library/"))).toBe(true);
        expect(await player.boundingBox()).toEqual(beforePlay);
        await verifyDownload(page, player.locator('a[download][href$=".ogg"]'));
        if (await loop.count()) {
          await expect(player.locator("audio")).toHaveAttribute("data-wrapped", "true");
          await expect(button).toHaveAttribute("aria-pressed", "true");
          await loop.click();
          await expect(loop).toHaveAttribute("aria-pressed", "false");
          await button.click();
          await expect(button).toHaveAttribute("aria-pressed", "false");
        }
        if (name.startsWith("sounds")) {
          const bundle = page.locator("a.sfx-bundle");
          await verifyDownload(page, bundle);
          await verifyDownload(page, page.locator('[data-sfx-pack="dungeon"] a[download]'));
          const search = page.locator("[data-sfx-search]");
          await page.locator('[data-sfx-filter="pickup"]').click();
          await search.fill(name.endsWith("zh") ? "金币" : "coin");
          await expect(page.locator("[data-sfx-card]:visible")).toHaveCount(2);
          await page.locator('[data-sfx-filter="hybrid"]').click();
          await expect(page.locator("[data-sfx-empty]")).toBeVisible();
          await page.locator('[data-sfx-filter="retro"]').click();
          const coin = page.locator("#coin");
          await coin.locator("select").selectOption("coin_03");
          await expect(coin.locator('[data-sfx-format="wav"]')).toHaveAttribute("href", "/sfx-library/coin_03.wav");
          await coin.locator("[data-sfx-play]").click();
          await expect.poll(() => page.evaluate(() => window.sfxTest.events.at(-1).src)).toMatch(/coin_03\.(ogg|m4a)$/);
          await search.fill("");
          await page.locator('[data-sfx-filter="all"]').click();
          await page.locator('[data-sfx-filter="any-style"]').click();
          if (report) {
            await page.locator("[data-sfx-library]").evaluate(element => element.scrollIntoView({ block: "start" }));
            await screen(page, stem + "-browser.png");
          }
        } else {
          await screen(page, stem + ".png", name === "home-zh" ? ".home-sounds" : "[data-prop-pairs]");
        }
        const after = await layout(page);
        expect(after.contexts).toBe(1);
        expect(errors).toEqual([]);
        if (report) await appendFile(join(report, "browser-metrics.jsonl"), JSON.stringify({
          project: testInfo.project.name, route, before, after, errors, requests: requests.length,
        }) + "\n");
      });
    }
  });
}

test("AAC fallback plays decoded audio when Vorbis is unavailable", async ({ page }) => {
  const { errors, requests } = await setup(page, { forceAac: true });
  await page.goto("/free-assets/sounds/dungeon/");
  const torch = page.locator("#torch-crackle-loop");
  await expect(torch.locator("[data-sfx-play]")).toBeEnabled();
  expect(requests).toEqual([]);
  await torch.locator("[data-sfx-play]").click();
  await expect.poll(() => page.evaluate(() => window.sfxTest.events.at(-1)?.src)).toMatch(/torch-crackle-loop\.m4a$/);
  await expect(torch.locator("[data-sfx-play]")).toHaveAttribute("aria-pressed", "true");
  expect(requests.every(url => url.endsWith(".m4a"))).toBe(true);
  expect(errors).toEqual([]);
});

test("low-HP wraps in the narrow light theme with tappable controls", async ({ browser, browserName }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true,
    baseURL: process.env.TEST_URL || "http://127.0.0.1:4189", reducedMotion: "reduce" });
  try {
    const page = await context.newPage();
    const { requests, errors } = await setup(page);
    await page.addInitScript(() => localStorage.setItem("pixjuice-theme", "light"));
    await page.goto("/es/free-assets/sounds/game-state/#low-hp-loop");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(requests).toEqual([]);
    const player = page.locator("#low-hp-loop");
    await player.locator("[data-sfx-loop]").tap();
    await player.locator("[data-sfx-play]").tap();
    await expect(player.locator("audio")).toHaveAttribute("data-wrapped", "true");
    await screen(page, `${browserName}-low-hp-es-320-light.png`, "#low-hp-loop");
    expect((await layout(page)).contexts).toBe(1);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 375, height: 812 }]) {
  test.describe(`Live SFX Studio ${viewport.width}`, () => {
    test.use({ viewport, isMobile: viewport.width === 375, hasTouch: viewport.width === 375 });
    for (const lang of ["en", "ja", "zh", "es", "ko"]) {
      test(lang, async ({ page }) => {
        const { errors } = await setup(page);
        const prefix = lang === "en" ? "" : "/" + lang;
        const root = prefix + "/free-assets/sounds/";
        const shot = async name => {
          if (process.env.GOLD) await page.screenshot({ path: join(process.env.GOLD, `${lang}-${viewport.width}-${name}.png`) });
        };
        for (const cat of ["", "retro-8bit/", "boss-monsters/", "loot-progression/", "dialogue-voices/", "ambience-weather/", "scifi-laser/"]) {
          expect((await page.goto(root + cat))?.status()).toBe(200);
          await expect(page.locator("[data-tune]").first()).toBeEnabled();
          await expect(page.locator(".studio-offer")).toHaveAttribute("href", prefix + "/pricing/");
          await layout(page);
          if (!cat) {
            const packMetrics = await page.locator("[data-sfx-pack]").evaluateAll(cards => cards.map(card => {
              const rect = card.getBoundingClientRect();
              const [title, zip] = [...card.querySelectorAll("a")];
              const titleRect = title.getBoundingClientRect();
              const zipRect = zip.getBoundingClientRect();
              return {
                height: Math.round(rect.height),
                stacked: zipRect.top >= titleRect.bottom - 1,
                overflow: title.scrollWidth > title.clientWidth || zip.scrollWidth > zip.clientWidth,
              };
            }));
            expect(packMetrics).toHaveLength(14);
            expect(new Set(packMetrics.map(item => item.height)).size).toBe(1);
            expect(packMetrics.every(item => item.stacked && !item.overflow)).toBe(true);
          }
          if (!cat || cat === "retro-8bit/") await shot(cat ? "retro" : "library");
        }
        const card = page.locator("#railgun-charge");
        await card.locator("[data-sfx-play]").click();
        await expect.poll(() => page.evaluate(() => window.sfxTest.events.length)).toBe(1);
        await card.locator("[data-tune]").click();
        const dialog = page.locator("[data-studio]");
        await expect(dialog).toBeVisible();
        await expect(dialog.locator("[data-site-footer]")).toHaveCount(0);
        expect(await dialog.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
        await dialog.locator("[data-random]").click();
        await dialog.locator("[name=pitch]").fill("7");
        await dialog.locator("[name=speed]").fill("1.25");
        await dialog.locator("[name=bits]").selectOption("4");
        await dialog.locator("[name=space]").selectOption(".65");
        await dialog.locator("[data-replay]").focus();
        await page.keyboard.press("Space");
        await expect(dialog.locator("output").first()).toHaveText("+7");
        await expect(dialog.locator("[role=status]")).toBeEmpty();
        await layout(page);
        expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        await shot("studio");
        const pending = page.waitForEvent("download");
        await dialog.locator("[data-save]").click();
        const download = await pending;
        expect(download.suggestedFilename()).toBe("railgun-charge-mix.wav");
        const wav = await (await import("node:fs/promises")).readFile(await download.path());
        expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
        expect(wav.readUInt32LE(24)).toBe(44100);
        expect((wav.length - 44) / 88200).toBeCloseTo(.66 / 1.25 + .65, 3);
        expect(wav.subarray(44).some(v => v !== 0)).toBe(true);
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        expect(errors).toEqual([]);
      });
    }
  });
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 375, height: 812 }]) {
  test.describe(`Realistic Dark-Fantasy SFX (Apache-2.0) ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, isMobile: viewport.width === 375, hasTouch: viewport.width === 375 });
    for (const lang of ["en", "zh", "ja", "ko", "es"]) {
      test(lang, async ({ page }) => {
        const { errors, requests } = await setup(page);
        const prefix = lang === "en" ? "" : "/" + lang;
        const shotDir = process.env.REALISTIC_SHOTS;
        const saveShot = async label => {
          if (!shotDir) return;
          await mkdir(shotDir, { recursive: true });
          await page.screenshot({ path: join(shotDir, `${lang}-${viewport.width}-${label}.png`) });
        };

        // 1. Main sounds page: filter Realistic (Apache-2.0) vs Code DSP (CC0)
        expect((await page.goto(`${prefix}/free-assets/sounds/`))?.status()).toBe(200);
        await expect(page.locator("[data-sfx-card]")).toHaveCount(138);
        await expect(page.locator('[data-sfx-filter="realistic"]')).toBeEnabled();
        await layout(page);
        if (lang === "en" || lang === "zh") await saveShot("sounds-all");

        await page.locator('[data-sfx-filter="realistic"]').click();
        await expect(page.locator("[data-sfx-card]:visible")).toHaveCount(30);
        await expect(page.locator('[data-sfx-card][data-license="Apache-2.0"]:visible')).toHaveCount(30);
        await expect(page.locator('[data-sfx-card][data-license="CC0-1.0"]:visible')).toHaveCount(0);
        await saveShot("sounds-filtered-realistic");

        await page.locator('[data-sfx-filter="code-dsp"]').click();
        await expect(page.locator("[data-sfx-card]:visible")).toHaveCount(108);
        await expect(page.locator('[data-sfx-card][data-license="CC0-1.0"]:visible')).toHaveCount(108);
        await expect(page.locator('[data-sfx-card][data-license="Apache-2.0"]:visible')).toHaveCount(0);

        // 2. Dedicated /free-assets/sounds/realistic/ route
        expect((await page.goto(`${prefix}/free-assets/sounds/realistic/`))?.status()).toBe(200);
        await expect(page.locator("[data-sfx-card]")).toHaveCount(30);
        await expect(page.locator('[data-sfx-card][data-license="Apache-2.0"]')).toHaveCount(30);
        await expect(page.locator('[data-sfx-card][data-license="CC0-1.0"]')).toHaveCount(0);
        await layout(page);
        await saveShot("realistic-page");

        // Sub-category filter check (5 clips per realistic category)
        await page.locator('[data-sfx-filter="ambience-loops"]').click();
        await expect(page.locator("[data-sfx-card]:visible")).toHaveCount(5);
        await page.locator('[data-sfx-filter="all"]').click();
        await expect(page.locator("[data-sfx-card]:visible")).toHaveCount(30);

        // Verify Apache-2.0 bundle ZIP download
        await verifyDownload(page, page.locator("a.sfx-bundle"));

        // Play realistic clip + verify decoded Web Audio output
        const dragon = page.locator("#dragon-roar-deep");
        await dragon.locator("[data-sfx-play]").click();
        await expect.poll(() => page.evaluate(() => window.sfxTest.events.length)).toBeGreaterThanOrEqual(1);
        await expect.poll(() => page.evaluate(() => {
          const analyser = window.sfxTest.analyser;
          if (!analyser) return 0;
          const bins = new Uint8Array(analyser.frequencyBinCount);
          analyser.getByteFrequencyData(bins);
          return Math.max(...bins);
        })).toBeGreaterThan(10);
        expect(requests.some(u => u.includes("/sfx-library/realistic/dragon-roar-deep."))).toBe(true);

        // Open Live SFX Studio on realistic clip, tune, and export WAV
        await dragon.locator("[data-tune]").click();
        const dialog = page.locator("[data-studio]");
        await expect(dialog).toBeVisible();
        await dialog.locator("[name=pitch]").fill("-4");
        await dialog.locator("[name=speed]").fill("1.15");
        await dialog.locator("[name=bits]").selectOption("8");
        await dialog.locator("[name=space]").selectOption(".65");
        await expect(dialog.locator("output").first()).toHaveText("-4");
        await layout(page);
        if (lang === "en" || lang === "zh") await saveShot("realistic-studio");
        const pending = page.waitForEvent("download");
        await dialog.locator("[data-save]").click();
        const download = await pending;
        expect(download.suggestedFilename()).toBe("dragon-roar-deep-mix.wav");
        const wav = await (await import("node:fs/promises")).readFile(await download.path());
        expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
        expect(wav.length).toBeGreaterThan(44100);
        expect(wav.subarray(44).some(v => v !== 0)).toBe(true);
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await layout(page);
        expect(errors).toEqual([]);
      });
    }
  });
}
