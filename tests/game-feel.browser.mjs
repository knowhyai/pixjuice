// R4-C acceptance run for the Game Feel sandbox (/game-feel/) on the built site.
// Start `vite preview` first, then:
//   PLAYWRIGHT_MODULE=/path/to/playwright/index.js PLAYWRIGHT_CHANNEL=chrome \
//   TEST_URL=http://localhost:4173 SCREENSHOT_DIR=/path/for/screenshots node --test tests/game-feel.browser.mjs
// (or set CHROMIUM_EXECUTABLE, as browser.mjs documents). With SCREENSHOT_DIR set it
// also saves the acceptance screenshots and writes REPORT.md next to them.
//
// What it proves on 1440×900 and 390×844:
//   sliders → the generated Godot / Unity / Phaser numbers, and the canvas itself
//   (pixel read-back under a stepped clock: flash color, flash frames, shake amplitude)
//   engine tabs + copy (Clipboard API, legacy fallback, manual selection)
//   recipe link → copy → a fresh page restores the tune (en and zh)
//   Trigger button and the Space key; presets + reset
//   no horizontal overflow, no console errors, no page errors
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const chromium = pw.chromium ?? pw.default.chromium;
const base = process.env.TEST_URL || "http://localhost:4173";
const out = process.env.SCREENSHOT_DIR || "";
if (out) await mkdir(out, { recursive: true });

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };
const results = [];
const note = (name, detail) => results.push({ name, detail, ok: true });

// one browser for the whole run: a launch is the slowest step on a busy machine
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  channel: process.env.CHROMIUM_EXECUTABLE ? undefined : process.env.PLAYWRIGHT_CHANNEL || undefined,
  headless: true,
  timeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

/** A page that records every console error and uncaught exception. */
const contexts = [];
async function open(browser, viewport, init, mobile = false) {
  const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 3 : 1 });
  contexts.push(context);
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  // generous: the run has to survive a busy dev machine
  page.setDefaultTimeout(90000);
  page.setDefaultNavigationTimeout(180000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return { context, page, errors };
}

const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const code = (page) => page.locator("#gf-codebox pre").innerText();
const shot = async (page, name, opts = {}) => {
  if (out) await page.screenshot({ path: join(out, name), ...opts });
};
const waitHit = (page, n) => page.waitForFunction((want) => Number(document.querySelector("#gf-canvas").dataset.hits ?? 0) >= want, n);
/** The hit in flight has played out (freeze over, victim home, spring settled, sparks gone). */
const waitIdle = (page) => page.waitForFunction(() => document.querySelector("#gf-canvas").dataset.phase === "idle");
const lastHit = (page, values) =>
  page.waitForFunction((want) => {
    const ds = document.querySelector("#gf-canvas").dataset;
    return Object.entries(want).every(([k, v]) => ds[k] === v);
  }, values);

test("desktop 1440: sliders rebuild Godot / Unity / Phaser code with the exact numbers", async () => {
  const b = browser;
  try {
    const { context, page, errors } = await open(b, DESKTOP);
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
    await page.goto(base + "/game-feel/");
    await page.locator("#gf-canvas").waitFor();
    assert.equal(await page.locator("h1").count(), 1);
    assert.ok(await noOverflow(page), "no horizontal overflow at 1440");
    assert.equal(await page.locator("[data-gf-slider]").count(), 9, "nine live sliders");
    assert.equal(await page.locator("[data-gf-toggle]").count(), 6, "six layer switches");
    // the pinned demo card stays in view while the sliders are worked
    await page.locator('[data-gf-slider="knockback.knockDamp"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const card = await page.locator(".feel-demo-card").boundingBox();
    const stage = await page.locator("#gf-canvas").boundingBox();
    assert.ok(card && card.y >= 60 && card.y <= 120, `pinned card sits under the header (y=${card?.y})`);
    assert.ok(stage && stage.y >= 0 && stage.y + stage.height <= DESKTOP.height, "the stage is on screen at the bottom slider");
    await shot(page, "desktop-01-workbench-at-sliders.png");

    // page default is Crisp
    assert.equal(await page.locator('[data-gf-preset="crisp"]').getAttribute("aria-pressed"), "true");
    let c = await code(page);
    assert.ok(c.includes("hitstop_ms := 70") && c.includes("shake_amp := 6.0") && c.includes("knock_force := 240.0"), "Crisp numbers in GDScript");
    await shot(page, "desktop-02-top-default.png");

    // drag every slider to a traceable value and watch the code follow
    const set = async (path, value) => {
      await page.locator(`[data-gf-slider="${path}"]`).fill(String(value));
    };
    await set("hitStop.hitstopMs", 120);
    await set("shake.shakeAmp", 18);
    await set("shake.shakeDecay", 6.5);
    await set("shake.shakeFreq", 27);
    await set("flash.flashFrames", 3);
    await page.locator('[data-gf-select="flash.flashColor"]').selectOption("red");
    await set("knockback.knockForce", 450);
    await set("knockback.knockDamp", 5.5);
    await set("squash.squashAmount", 0.45);
    await set("sparks.sparkCount", 26);
    c = await code(page);
    for (const s of [
      "hitstop_ms := 120", "shake_amp := 18.0", "shake_decay := 6.5", "shake_freq := 27.0", "flash_frames := 3",
      "Color(1.0, 0.302, 0.427, 1.0)", "knock_force := 450.0", "knock_damp := 5.5", "squash_amount := 0.45", "spark_count := 26",
    ]) assert.ok(c.includes(s), `GDScript carries ${s}`);
    assert.equal(await page.locator(".feel-slider:has([data-gf-slider='hitStop.hitstopMs']) output").innerText(), "120 ms");
    assert.equal(await page.locator('[data-gf-slider="hitStop.hitstopMs"]').inputValue(), "120");
    assert.equal(await page.locator("[data-gf-preset].on").count(), 0, "a manual tweak clears the preset highlight");
    assert.equal(await page.locator("#gf-export-name").innerText(), "Custom tune");
    assert.ok((await page.locator("#gf-status").innerText()).includes("120 ms"), "the status line reads the live value");
    // releasing a slider replays the hit with the new numbers; a release while a hit
    // is still landing is queued, so the last values always get their replay
    await lastHit(page, { lastHitstopMs: "120", lastShakeAmp: "18", lastFlashFrames: "3", lastKnockForce: "450", lastSparkCount: "26" });
    // ?recipe= follows the sliders
    await page.waitForFunction(() => /recipe=1-/.test(location.search));
    note("sliders → code", "120 ms / 18 px / 6.5 /s / 27 Hz / 3 frames red / 450 px/s / 5.5 /s / 0.45 / 26 sparks in GDScript, status line, demo dataset and URL");

    // Unity tab: C# + the flash shader file
    await page.locator('[data-gf-engine="unity"]').click();
    c = await code(page);
    for (const s of ["int hitstopMs = 120;", "float shakeAmp = 18f;", "float shakeDecay = 6.5f;", "float shakeFreq = 27f;", "int flashFrames = 3;", "new Color(1f, 0.302f, 0.427f, 1f)", "float knockForce = 450f;", "float knockDamp = 5.5f;", "float squashAmount = 0.45f;", "int sparkCount = 26;", "WaitForSecondsRealtime"]) {
      assert.ok(c.includes(s), `C# carries ${s}`);
    }
    assert.equal(await page.locator("[data-gf-file]").count(), 2, "Unity has two files");
    await page.locator('[data-gf-file="cs-flash"]').click();
    c = await code(page);
    assert.ok(c.includes('Shader "PixelArtVFX/HitFlash"') && c.includes("(1.000, 0.302, 0.427, 1)"), "the shader default follows the flash color");
    await page.locator('[data-gf-engine="phaser"]').click();
    c = await code(page);
    for (const s of ["this.hitstopMs = 120;", "this.shakeAmp = 18;", "this.shakeDecay = 6.5;", "this.flashFrames = 3;", "this.flashColor = 0xff4d6d;", "this.knockForce = 450;", "this.knockDamp = 5.5;", "this.squashAmount = 0.45;", "this.sparkCount = 26;", "setTintFill"]) {
      assert.ok(c.includes(s), `Phaser carries ${s}`);
    }
    await page.locator("#gf-codebox").scrollIntoViewIfNeeded();
    await shot(page, "desktop-03-phaser-tab.png");
    await page.locator('[data-gf-engine="godot"]').click();
    assert.ok((await code(page)).includes("hitstop_ms := 120"), "back on Godot");
    note("engine tabs", "Godot 4 GDScript, Unity C# (+ HitFlash.shader) and Phaser 3 JS all rebuild with the live numbers");

    // copy — three paths
    const expected = await code(page);
    await page.locator("[data-gf-copy]").click();
    await page.waitForFunction(() => /Copied/.test(document.querySelector("#gf-codebox .gf-copy-status").textContent));
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected, "Clipboard API path copies the code");
    await shot(page, "desktop-04-copy-ok.png");
    await context.close();

    // legacy path: the async Clipboard API is missing (http previews, older browsers)
    {
      const legacy = await open(b, DESKTOP, () => {
        Object.defineProperty(navigator.clipboard, "writeText", { value: undefined, configurable: true });
      });
      await legacy.context.grantPermissions(["clipboard-read"], { origin: base });
      await legacy.page.goto(base + "/game-feel/");
      await legacy.page.locator("#gf-canvas").waitFor();
      await legacy.page.locator("[data-gf-copy]").click();
      await legacy.page.waitForFunction(() => /Copied/.test(document.querySelector("#gf-codebox .gf-copy-status").textContent));
      assert.equal(await legacy.page.evaluate(() => navigator.clipboard.readText()), await code(legacy.page), "legacy textarea copy puts the code on the clipboard");
      assert.deepEqual(legacy.errors, []);
      await legacy.context.close();
    }
    // manual path: both copy routes blocked → the code is selected and the user is told
    {
      const manual = await open(b, DESKTOP, () => {
        Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
        document.execCommand = () => false;
      });
      await manual.page.goto(base + "/game-feel/");
      await manual.page.locator("#gf-canvas").waitFor();
      await manual.page.locator("[data-gf-copy]").click();
      await manual.page.waitForFunction(() => /Clipboard blocked/.test(document.querySelector("#gf-codebox .gf-copy-status").textContent));
      const selected = await manual.page.evaluate(() => getSelection().toString().length);
      assert.ok(selected > 500, `the code is selected for a manual copy (${selected} chars)`);
      await shot(manual.page, "desktop-05-copy-manual-fallback.png");
      assert.deepEqual(manual.errors, []);
      await manual.context.close();
    }
    note("copy", "Clipboard API, legacy textarea fallback and manual selection all give clear feedback");

    assert.deepEqual(errors, []);
  } finally {
    await Promise.all(contexts.splice(0).map((c) => c.close().catch(() => {})));
  }
});

test("desktop: the sliders drive the canvas itself (flash color, flash frames, shake) — pixel read-back under a stepped clock", async () => {
  const b = browser;
  try {
    const { context, page, errors } = await open(b, DESKTOP);
    // the fake clock goes in before the page loads, so every frame of the demo
    // loop is driven by runFor() — no hand-over frame to wait for
    await page.clock.install();
    await page.goto(base + "/game-feel/");
    await page.locator("#gf-canvas").waitFor();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await page.clock.runFor(400);

    const hitsNow = () => page.evaluate(() => Number(document.querySelector("#gf-canvas").dataset.hits ?? 0));
    // under the paused clock Playwright's own actionability waits would never
    // settle, so the controls are driven through the DOM + their real events
    const setRange = (path, v) =>
      page.evaluate(({ path, v }) => {
        const i = document.querySelector(`[data-gf-slider="${path}"]`);
        i.value = String(v);
        i.dispatchEvent(new Event("input", { bubbles: true }));
        i.dispatchEvent(new Event("change", { bubbles: true }));
      }, { path, v });
    const setToggle = (layer, on) =>
      page.evaluate(({ layer, on }) => {
        const b = document.querySelector(`[data-gf-toggle="${layer}"]`);
        b.checked = on;
        b.dispatchEvent(new Event("change", { bubbles: true }));
      }, { layer, on });
    const setSelect = (path, v) =>
      page.evaluate(({ path, v }) => {
        const s = document.querySelector(`[data-gf-select="${path}"]`);
        s.value = v;
        s.dispatchEvent(new Event("change", { bubbles: true }));
      }, { path, v });
    /** Step one displayed frame at a time until the hit lands, then `frames` more. */
    const hit = async (frames) => {
      const before = await hitsNow();
      await page.evaluate(() => document.querySelector(".gf-trigger").click());
      for (let i = 0; i < 90 && (await hitsNow()) <= before; i++) await page.clock.runFor(16.667);
      assert.ok((await hitsNow()) > before, "the hit landed");
      await page.clock.runFor(frames * 16.667);
    };
    const settle = () => page.clock.runFor(2600);
    /** Count saturated pixels of a hue family inside a logical-pixel box of the stage. */
    const sample = (box, hue) =>
      page.evaluate(
        ({ box, hue }) => {
          const canvas = document.querySelector("#gf-canvas");
          const k = canvas.width / 160;
          const ctx = canvas.getContext("2d");
          const [x0, y0, x1, y1] = box.map((v) => Math.round(v * k));
          const data = ctx.getImageData(x0, y0, x1 - x0, y1 - y0).data;
          let n = 0;
          let sx = 0;
          let sy = 0;
          for (let i = 0; i < data.length; i += 4) {
            const [r, g, bl] = [data[i], data[i + 1], data[i + 2]];
            const yes = hue === "red" ? r > 190 && g < 120 && bl < 150 : hue === "hot" ? r > 200 && g > 170 && bl < 140 : r > 180 && g > 180 && bl > 180;
            if (yes) {
              n++;
              sx += (i / 4) % (x1 - x0);
              sy += Math.floor(i / 4 / (x1 - x0));
            }
          }
          return { n, cx: n ? sx / n / k : 0, cy: n ? sy / n / k : 0 };
        },
        { box, hue },
      );
    const SLIME = [91, 60, 110, 74]; // the victim's box, clear of the red knight

    // flash color: red flash paints the slime red; flash off leaves it green.
    // Sparks are switched off so the only red in the victim's box is the flash.
    await setToggle("sparks", false);
    await setRange("flash.flashFrames", 12);
    await setSelect("flash.flashColor", "red");
    await page.clock.runFor(3200); // let the slider's own replay finish
    await hit(2);
    const red = await sample(SLIME, "red");
    assert.ok(red.n > 40, `red flash on the slime (${red.n} px)`);
    await setSelect("flash.flashColor", "yellow");
    await page.clock.runFor(3200);
    await hit(2);
    const yellow = await sample(SLIME, "hot");
    assert.ok(yellow.n > 40, `yellow flash on the slime (${yellow.n} px)`);
    // flash frames: how long the silhouette stays is the slider's count. A stepped
    // clock fires one or two rAFs per runFor, so compare long against short
    // instead of counting exact frames (the unit tests count those). The box is
    // the slime's right flank — clear of the impact star, which is also yellow.
    const FLANK = [103, 61, 110, 74];
    const hotFrames = async (frames) => {
      await setRange("flash.flashFrames", frames);
      await settle();
      await hit(0);
      let hot = 0;
      for (let i = 0; i < 20 && (await sample(FLANK, "hot")).n > 20; i++) {
        hot++;
        await page.clock.runFor(16.667);
      }
      return hot;
    };
    const longFlash = await hotFrames(12);
    const shortFlash = await hotFrames(2);
    assert.ok(longFlash >= 10 && longFlash <= 14, `12 frames of flash lasted ${longFlash} stepped frames`);
    assert.ok(shortFlash <= 4, `2 frames of flash lasted ${shortFlash} stepped frames`);
    assert.ok(longFlash > shortFlash + 5, "the flash length slider sets the duration");
    await settle();
    await setToggle("flash", false);
    await hit(1);
    assert.ok((await sample(FLANK, "hot")).n < 10 && (await sample(FLANK, "red")).n < 10, "flash switched off: no silhouette at all");
    await setToggle("flash", true);
    note("flash", `flash color + frames reach the canvas: ${red.n} red px, ${yellow.n} yellow px on the slime; 12 frames → ${longFlash} stepped frames, 2 frames → ${shortFlash}; gone when the layer is off`);

    // shake amplitude: with the shake at 0 the impact star holds still; with it on the whole stage moves
    await setRange("flash.flashFrames", 0); // keep the slime green so the star is the only hot thing
    await setRange("shake.shakeAmp", 0);
    const STAR = [60, 45, 150, 74];
    const still = [];
    await settle();
    await hit(1);
    for (let i = 0; i < 4; i++) {
      still.push(await sample(STAR, "hot"));
      await page.clock.runFor(16.667);
    }
    const drift = still.every((s, i) => i === 0 || Math.hypot(s.cx - still[0].cx, s.cy - still[0].cy) < 0.6);
    await setRange("shake.shakeAmp", 20);
    await settle();
    await hit(1);
    const moved = [];
    for (let i = 0; i < 4; i++) {
      moved.push(await sample(STAR, "hot"));
      await page.clock.runFor(16.667);
    }
    const spread = Math.max(...moved.map((s) => Math.hypot(s.cx - moved[0].cx, s.cy - moved[0].cy)));
    assert.ok(drift, `shake amplitude 0: the star holds still (${still.map((s) => s.cx.toFixed(1)).join(", ")})`);
    assert.ok(spread > 2, `shake amplitude 20 px: the stage moves between frames (spread ${spread.toFixed(1)} logical px)`);
    note("shake", `amplitude 0 → impact star drifts < 0.6 px across 4 frames; amplitude 20 → ${spread.toFixed(1)} px of movement`);

    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await Promise.all(contexts.splice(0).map((c) => c.close().catch(() => {})));
  }
});

test("desktop: Trigger hit, the Space key, presets and reset", async () => {
  const b = browser;
  try {
    const { context, page, errors } = await open(b, DESKTOP);
    await page.goto(base + "/game-feel/");
    await page.locator("#gf-canvas").waitFor();
    const hits = () => page.evaluate(() => Number(document.querySelector("#gf-canvas").dataset.hits ?? 0));
    assert.equal(await hits(), 0);
    await page.locator(".gf-trigger").click();
    await waitHit(page, 1);
    await waitIdle(page); // the 70 ms freeze and the launch play out
    await page.keyboard.press("Space");
    await waitHit(page, 2);
    await waitIdle(page);
    // Space inside a slider is a range key, not a hit; a value change (arrow key) does replay
    const before = await hits();
    await page.locator('[data-gf-slider="hitStop.hitstopMs"]').focus();
    await page.keyboard.press("Space");
    await page.waitForTimeout(300);
    assert.equal(await hits(), before, "Space on a focused slider does not swing");
    await page.keyboard.press("ArrowRight");
    await waitHit(page, before + 1);
    assert.equal(await page.locator('[data-gf-slider="hitStop.hitstopMs"]').inputValue(), "75", "the arrow key moved the slider");
    await waitIdle(page);
    await page.locator("h1").click(); // focus back on the page body
    await page.keyboard.press("Space");
    await waitHit(page, before + 2);
    await waitIdle(page);

    // presets: one click, the numbers move, the hit replays with them
    for (const [id, ms, amp, force] of [["subtle", 40, 3, 110], ["heavy", 160, 14, 520], ["crisp", 70, 6, 240]]) {
      await page.locator(`[data-gf-preset="${id}"]`).click();
      assert.equal(await page.locator(`[data-gf-preset="${id}"]`).getAttribute("aria-pressed"), "true", `${id} is highlighted`);
      assert.equal(await page.locator("[data-gf-preset].on").count(), 1, "exactly one preset highlighted");
      assert.equal(await page.locator('[data-gf-slider="hitStop.hitstopMs"]').inputValue(), String(ms));
      assert.equal(await page.locator('[data-gf-slider="shake.shakeAmp"]').inputValue(), String(amp));
      assert.equal(await page.locator('[data-gf-slider="knockback.knockForce"]').inputValue(), String(force));
      assert.ok((await code(page)).includes(`hitstop_ms := ${ms}`));
      assert.equal(await page.locator("#gf-export-name").innerText(), id[0].toUpperCase() + id.slice(1));
      await lastHit(page, { lastHitstopMs: String(ms), lastShakeAmp: String(amp), lastKnockForce: String(force) });
      await waitIdle(page);
    }
    await page.locator('[data-gf-preset="heavy"]').click();
    await lastHit(page, { lastHitstopMs: "160" });
    await shot(page, "desktop-06-heavy-preset.png");
    await waitIdle(page);
    await page.locator('[data-gf-slider="squash.squashAmount"]').fill("0.5");
    assert.equal(await page.locator("[data-gf-preset].on").count(), 0);
    await page.locator(".gf-reset").click();
    assert.equal(await page.locator('[data-gf-preset="crisp"]').getAttribute("aria-pressed"), "true", "reset returns to Crisp");
    assert.equal(await page.locator('[data-gf-slider="squash.squashAmount"]').inputValue(), "0.3");
    await lastHit(page, { lastHitstopMs: "70" });
    await waitIdle(page);
    // reduced motion: the switch is honored by the demo and survives a reload
    await page.locator("#gf-reduce-motion").selectOption("on");
    await page.reload();
    await page.locator("#gf-canvas").waitFor();
    assert.equal(await page.locator("#gf-reduce-motion").inputValue(), "on");
    await page.locator("#gf-reduce-motion").selectOption("auto");
    note("trigger", "button + Space swing; Space on a control does not; Subtle / Heavy / Crisp presets and Reset all move the sliders and the code");

    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await Promise.all(contexts.splice(0).map((c) => c.close().catch(() => {})));
  }
});

test("desktop: Copy recipe link → a fresh page restores the tune (en and zh), presets have a shorthand", async () => {
  const b = browser;
  try {
    const { context, page, errors } = await open(b, DESKTOP);
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
    await page.goto(base + "/game-feel/");
    await page.locator("#gf-canvas").waitFor();
    await page.locator('[data-gf-preset="heavy"]').click();
    await page.locator('[data-gf-slider="squash.squashAmount"]').fill("0.45");
    await page.locator('[data-gf-slider="hitStop.hitstopMs"]').fill("145");
    await page.locator('[data-gf-toggle="sparks"]').uncheck();
    await page.locator(".gf-share").click();
    await page.waitForFunction(() => /copied/i.test(document.querySelector("#gf-share-status").textContent));
    const url = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(/\/game-feel\/\?recipe=1-/.test(url), `the clipboard holds a recipe link: ${url}`);
    assert.equal(url, page.url(), "the address bar carries the same recipe");
    assert.ok(url.length < 110, `short link (${url.length} chars)`);
    await shot(page, "desktop-07-recipe-link-copied.png");

    const fresh = await open(b, DESKTOP);
    await fresh.page.goto(url);
    await fresh.page.locator("#gf-canvas").waitFor();
    assert.equal(await fresh.page.locator('[data-gf-slider="hitStop.hitstopMs"]').inputValue(), "145");
    assert.equal(await fresh.page.locator('[data-gf-slider="squash.squashAmount"]').inputValue(), "0.45");
    assert.equal(await fresh.page.locator('[data-gf-slider="hitStop.hitstopMs"]').inputValue(), "145");
    assert.equal(await fresh.page.locator('[data-gf-slider="knockback.knockForce"]').inputValue(), "520", "the rest of Heavy came along");
    assert.equal(await fresh.page.locator('[data-gf-toggle="sparks"]').isChecked(), false);
    assert.equal(await fresh.page.locator("[data-gf-preset].on").count(), 0, "a custom tune: no preset owns it");
    assert.ok(await fresh.page.locator("#gf-shared-note").isVisible(), "the page says it opened from a link");
    assert.ok((await code(fresh.page)).includes("hitstop_ms := 145") && (await code(fresh.page)).includes("knock_force := 520.0"), "the code matches the restored sliders");
    assert.ok((await code(fresh.page)).includes("sparks_on := false"));
    await fresh.page.locator("#gf-codebox").scrollIntoViewIfNeeded();
    await shot(fresh.page, "desktop-08-restored-from-link.png");

    // the preset shorthand, in both URL shapes
    for (const [path, h1] of [["/game-feel/?recipe=heavy", "Game Feel Sandbox"], ["/zh/game-feel/?recipe=heavy", "手感沙盒"]]) {
      const p = await open(b, DESKTOP);
      await p.page.goto(base + path);
      await p.page.locator("#gf-canvas").waitFor();
      assert.equal(await p.page.locator('[data-gf-preset="heavy"]').getAttribute("aria-pressed"), "true", `${path}: Heavy is highlighted`);
      assert.equal(await p.page.locator('[data-gf-slider="hitStop.hitstopMs"]').inputValue(), "160");
      assert.ok((await p.page.locator("#hit-sandbox .tpl-hero h2").innerText()).includes(h1));
      assert.ok((await code(p.page)).includes("hitstop_ms := 160"));
      assert.deepEqual(p.errors, []);
      if (path.startsWith("/zh")) {
        await p.page.locator(".gf-trigger").click();
        await waitHit(p.page, 1);
        await p.page.waitForTimeout(500);
        await shot(p.page, "desktop-09-zh-heavy-hit.png");
      }
      await p.context.close();
    }
    // a garbage token falls back to the page default instead of breaking
    const bad = await open(b, DESKTOP);
    await bad.page.goto(base + "/game-feel/?recipe=1-zzz-nope");
    await bad.page.locator("#gf-canvas").waitFor();
    assert.equal(await bad.page.locator('[data-gf-preset="crisp"]').getAttribute("aria-pressed"), "true");
    assert.equal(await bad.page.locator("#gf-shared-note").isVisible(), false);
    assert.deepEqual(bad.errors, []);
    await bad.context.close();
    assert.deepEqual(errors, []);
    await context.close();
    note("share", `recipe link copied (${url.length} chars) and restored in a fresh page; preset shorthand and zh work; garbage falls back to Crisp`);
  } finally {
    await Promise.all(contexts.splice(0).map((c) => c.close().catch(() => {})));
  }
});

test("mobile 390×844: no overflow, stage and sliders usable, tabs and copy work, zh edition, zero errors", async () => {
  const b = browser;
  try {
    const { context, page, errors } = await open(b, MOBILE, null, true);
    await page.goto(base + "/game-feel/#hit-sandbox");
    await page.locator("#gf-canvas").waitFor();
    assert.ok(await noOverflow(page), "no horizontal overflow at 390 (en)");
    const canvas = await page.locator("#gf-canvas").boundingBox();
    assert.ok(canvas && canvas.width > 280 && canvas.width <= 390, `canvas spans the column (${canvas?.width}px)`);
    const trigger = await page.locator(".gf-trigger").boundingBox();
    assert.ok(trigger && trigger.y >= 0 && trigger.y < MOBILE.height, "Trigger hit is visible at the sandbox anchor");
    const stage = await page.locator(".feel-stage").boundingBox();
    assert.ok(stage && stage.height <= MOBILE.height * 0.6, `the pinned stage leaves room to scroll (${Math.round(stage?.height)}px)`);
    await page.locator(".gf-trigger").tap();
    await waitHit(page, 1);
    await shot(page, "mobile-01-top.png");

    // the sliders are reachable and drive the code on a phone
    await page.locator('[data-gf-slider="hitStop.hitstopMs"]').scrollIntoViewIfNeeded();
    await page.locator('[data-gf-slider="hitStop.hitstopMs"]').fill("95");
    await page.waitForFunction(() => document.querySelector("#gf-canvas").dataset.lastHitstopMs === "95");
    assert.ok((await code(page)).includes("hitstop_ms := 95"));
    await shot(page, "mobile-02-sliders.png");
    await page.locator("#gf-codebox").scrollIntoViewIfNeeded();
    assert.ok(await noOverflow(page), "no overflow with the code panel on screen");
    const box = await page.locator("#gf-codebox").boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= 390, "the code panel fits the column");
    await page.locator('[data-gf-engine="phaser"]').click();
    assert.ok((await code(page)).includes("this.hitstopMs = 95;"));
    await page.locator("[data-gf-copy]").click(); // no clipboard permission here: the legacy path
    await page.waitForFunction(() => /Copied|Clipboard blocked/.test(document.querySelector("#gf-codebox .gf-copy-status").textContent));
    const copied = await page.locator("#gf-codebox .gf-copy-status").innerText();
    await shot(page, "mobile-03-code-phaser.png");

    // the table scrolls inside its frame, never the page
    await page.locator("#gf-ranges").scrollIntoViewIfNeeded();
    assert.ok(await noOverflow(page), "no overflow at the ranges table");
    await shot(page, "mobile-04-ranges-table.png");
    await page.locator(".gf-share").click();
    await page.waitForFunction(() => document.querySelector("#gf-share-status").textContent.length > 0);
    await page.locator("#gf-related").scrollIntoViewIfNeeded();
    assert.ok(await noOverflow(page), "no overflow at the related cards");
    await shot(page, "mobile-05-related.png");
    // every static section is present and the FAQ is static markup
    for (const sel of ["#gf-guide", ".gf-table", ".tpl-faq details", "#gf-related"]) assert.ok((await page.locator(sel).count()) > 0, sel);
    if (out) await page.screenshot({ path: join(out, "mobile-06-full-page.png"), fullPage: true });

    // zh edition
    await page.goto(base + "/zh/game-feel/#hit-sandbox");
    await page.locator("#gf-canvas").waitFor();
    assert.ok(await noOverflow(page), "no horizontal overflow at 390 (zh)");
    assert.equal(await page.locator("html").getAttribute("lang"), "zh");
    assert.ok((await page.locator("#hit-sandbox .tpl-hero h2").innerText()).includes("手感沙盒"));
    await page.locator(".gf-trigger").tap();
    await waitHit(page, 1);
    await page.waitForTimeout(400);
    await shot(page, "mobile-07-zh-top.png");
    await page.locator("#gf-codebox").scrollIntoViewIfNeeded();
    await shot(page, "mobile-08-zh-code.png");
    assert.ok((await code(page)).includes("hitstop_ms := 70"));

    // the other three locales load clean as well
    for (const lang of ["ja", "ko", "es"]) {
      const p = await open(b, MOBILE, null, true);
      await p.page.goto(`${base}/${lang}/game-feel/`);
      await p.page.locator("#gf-canvas").waitFor();
      assert.ok(await noOverflow(p.page), `${lang}: no overflow`);
      assert.equal(await p.page.locator("html").getAttribute("lang"), lang);
      assert.equal(await p.page.locator("h1").count(), 1);
      assert.ok((await p.page.locator('link[rel="canonical"]').getAttribute("href")).endsWith(`/${lang}/game-feel/`));
      assert.equal(await p.page.locator("link[hreflang]").count(), 6);
      assert.deepEqual(p.errors, [], `${lang}: no console or page errors`);
      await p.context.close();
    }
    // en on mobile again for the summary assertion
    assert.deepEqual(errors, [], "no console or page errors on mobile");
    await context.close();
    note("mobile", `390×844: 0 horizontal overflow on en + zh (+ ja / ko / es), stage ${Math.round(stage?.height)}px, copy feedback "${copied}"`);
  } finally {
    await Promise.all(contexts.splice(0).map((c) => c.close().catch(() => {})));
  }
});

test("the catalog and the effect landing pages link the sandbox both ways", async () => {
  const b = browser;
  try {
    const { context, page, errors } = await open(b, DESKTOP);
    await page.goto(base + "/feel/");
    await page.locator('.recipe-card[href="/game-feel/"]').waitFor();
    const img = page.locator('.recipe-card[href="/game-feel/"] img');
    await img.evaluate(image => image.decode());
    assert.ok((await img.evaluate((i) => i.complete && i.naturalWidth > 0)), "the sandbox card has a real preview image");
    // the domain notes stay folded; the card row above them is what must be visible
    assert.equal(await page.locator("#amplification").count(), 1);
    await page.goto(base + "/zh/feel/");
    assert.equal(await page.locator('.recipe-card[href="/zh/game-feel/"]').count(), 1, "zh catalog links the zh sandbox");
    // the Game Feel nav item is current on the sandbox
    await page.goto(base + "/game-feel/");
    assert.equal(await page.locator('nav.nav a[href="/game-feel/"]').getAttribute("aria-current"), "page");
    // linked effect landing pages resolve (200) for every locale shape the page emits
    const hrefs = await page.evaluate(() => [...document.querySelectorAll("#gf-related a")].map((a) => a.getAttribute("href")));
    for (const href of hrefs) {
      const res = await context.request.get(base + href.replace(/^\/(zh|ja|ko|es)\//, (m, l) => `/${l}/`));
      assert.equal(res.status(), 200, `${href} resolves`);
    }
    assert.ok(hrefs.includes("/effects/crit-hit/") && hrefs.includes("/effects/blunt-hit/"));
    for (const lang of ["zh", "ja", "ko", "es"]) {
      const res = await context.request.get(`${base}/${lang}/game-feel/`);
      const html = await res.text();
      const links = [...html.matchAll(/<a class="recipe-card" href="([^"]+)"/g)].map((m) => m[1]);
      for (const href of links) {
        const r = await context.request.get(base + href);
        assert.equal(r.status(), 200, `${lang}: ${href} resolves`);
      }
    }
    assert.deepEqual(errors, []);
    await context.close();
    note("links", "the /feel/ catalog card (en + zh), the nav highlight and every related effect link resolve in all five locales");
  } finally {
    await Promise.all(contexts.splice(0).map((c) => c.close().catch(() => {})));
  }
});

test.after(async () => {
  await Promise.allSettled(contexts.map((c) => c.close()));
  await browser.close().catch(() => {});
  if (!out) return;
  const lines = [
    "# PixelArtVFX R4-C — Game Feel sandbox acceptance run",
    "",
    `- Date: ${new Date().toISOString()}`,
    `- Site under test: \`${base}\` (vite preview of the local build)`,
    `- Viewports: 1440×900 desktop, 390×844 mobile`,
    "- Script: `tests/game-feel.browser.mjs`",
    "",
    "## Results",
    "",
    ...results.map((r) => `- ✅ **${r.name}** — ${r.detail}`),
    "",
    "## Screenshots",
    "",
    "| File | What it shows |",
    "| --- | --- |",
    "| desktop-01-workbench-at-sliders.png | pinned demo card + sliders while tuning |",
    "| desktop-02-top-default.png | page top with the Crisp default |",
    "| desktop-03-phaser-tab.png | Phaser 3 tab with the tuned numbers |",
    "| desktop-04-copy-ok.png | copy feedback via the Clipboard API |",
    "| desktop-05-copy-manual-fallback.png | clipboard blocked → code selected + notice |",
    "| desktop-06-heavy-preset.png | Heavy preset replaying |",
    "| desktop-07-recipe-link-copied.png | Copy recipe link feedback |",
    "| desktop-08-restored-from-link.png | a fresh page opened on the shared recipe |",
    "| desktop-09-zh-heavy-hit.png | 简体中文 page, Heavy preset |",
    "| mobile-01-top.png … mobile-08-zh-code.png | 390 px: stage, sliders, code, table, related, zh |",
    "| mobile-06-full-page.png | full mobile page |",
    "",
  ];
  await writeFile(join(out, "REPORT.md"), lines.join("\n"));
});
