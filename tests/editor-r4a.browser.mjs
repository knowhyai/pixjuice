// Start vite preview first. PLAYWRIGHT_MODULE can point to a local Playwright install.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { unzipSync } from "fflate";
import { pngChunks } from "./png-chunks.mjs";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const site = process.env.TEST_URL || "http://127.0.0.1:4173";
const screenshots = process.env.SCREENSHOT_DIR;
const artifacts = process.env.ARTIFACT_DIR;
if (screenshots) await mkdir(screenshots, { recursive: true });
if (artifacts) await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
const fire = "/editor/?fx=fire/fireball";
const hammer = "/editor/?fx=melee/hammer-smash";
const fireBase = "pixjuice-fire-fireball";

try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const mobile = viewport.width < 500;
    const context = await browser.newContext({
      viewport, isMobile: mobile, hasTouch: mobile, acceptDownloads: true,
      locale: "en-US", reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"],
    });
    const errors = { console: [], page: [] };
    context.on("page", (p) => {
      p.on("console", (m) => { if (m.type() === "error") errors.console.push(m.text()); });
      p.on("pageerror", (err) => errors.page.push(err.message));
    });
    const page = await context.newPage();
    const label = `${viewport.width}x${viewport.height}`;
    let assertions = 0;
    function check(name, body) {
      body();
      assertions++;
      console.log(`PASS ${label} ${name}`);
    }
    const press = (selector, target = page) => mobile ? target.locator(selector).tap() : target.locator(selector).click();
    const attr = (selector, name) => page.locator(selector).getAttribute(name);
    const text = (selector) => page.locator(selector).innerText();
    const value = (selector) => page.locator(selector).inputValue();
    const frame = async () => Number((await text("#frame-lbl")).match(/\d+/)?.[0]);
    const watch = (selector, phrase, target = page) => target.waitForFunction(
      ([selector, phrase]) => document.querySelector(selector)?.textContent.includes(phrase), [selector, phrase]);
    async function open(path, selector = "#exp-spec span") {
      const response = await page.goto(site + path);
      assert.equal(response.status(), 200, path);
      await page.locator(selector).first().waitFor();
    }
    async function layout(name) {
      const [width, inner, headings] = await page.evaluate(() => [
        document.documentElement.scrollWidth, innerWidth, document.querySelectorAll("h1").length,
      ]);
      check(`${name} viewport and unique H1`, () => { assert.ok(width <= inner, `${width}px > ${inner}px`); assert.equal(headings, 1); });
    }
    async function shot(name, selector) {
      if (!screenshots) return;
      const path = join(screenshots, `${label}-${name}.png`);
      if (selector) await page.locator(selector).scrollIntoViewIfNeeded();
      await page.screenshot({ path });
    }
    async function download(button, name) {
      const pending = page.waitForEvent("download");
      await press(button);
      const dl = await pending;
      assert.equal(dl.suggestedFilename(), name);
      const bytes = await readFile(await dl.path());
      if (artifacts && !mobile) await writeFile(join(artifacts, name), bytes);
      return bytes;
    }
    const toText = (bytes) => Buffer.from(bytes).toString("utf8");
    const toJson = (bytes) => JSON.parse(toText(bytes));
    const dimensions = (bytes) => {
      const header = pngChunks(Buffer.from(bytes))[0].data;
      return [header.readUInt32BE(0), header.readUInt32BE(4)];
    };
    const canvasSize = (selector) => page.locator(selector).evaluate((cv) => [cv.width, cv.height]);

    await open(fire);
    await layout("editor");
    const before = await frame();
    await press("#step-next");
    const next = await frame();
    await press("#step-prev");
    const prev = await frame();
    const paused = await attr("#play", "aria-pressed");
    check("R3 step forward/back and pause", () => {
      assert.equal(next, before + 1); assert.equal(prev, before); assert.equal(paused, "false");
    });
    if (!mobile) {
      await page.keyboard.press("Shift+ArrowRight");
      const skipped = await frame();
      await page.keyboard.press("?");
      const keysOpen = await page.locator("#keys").evaluate((e) => e.open);
      check("R3 frame shortcut and shortcut help", () => {
        assert.equal(skipped, before + 10); assert.equal(keysOpen, true);
      });
    }
    if (!mobile) {
      await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.press("r");
      const replay = await attr("#play", "aria-pressed");
      await page.keyboard.press("Space");
      const pausedByKey = await attr("#play", "aria-pressed");
      await page.keyboard.press("z");
      const zoom = await attr('[data-zoom="1"]', "aria-pressed");
      await page.keyboard.press("f");
      const starred = await attr("#fav", "aria-pressed");
      await page.keyboard.press("f");
      await press('[data-zoom="fit"]');
      check("R3 replay, Space, Zoom and Favorite keyboard shortcuts", () => {
        assert.deepEqual([replay, pausedByKey, zoom, starred], ["true", "false", "true", "true"]);
      });
    }
    await press('[data-speed="2"]');
    const speed = await value("#speed");
    const speedPressed = await attr('[data-speed="2"]', "aria-pressed");
    await page.locator("#speed").fill("0.5");
    const slower = await attr('[data-speed="0.5"]', "aria-pressed");
    check("R3 speed presets and slider stay in sync", () => {
      assert.equal(speed, "2"); assert.equal(speedPressed, "true"); assert.equal(slower, "true");
    });
    await press("#bgs button:first-child");
    await press('[data-zoom="4"]');
    const checker = await page.locator(".stagewrap").evaluate((e) => e.classList.contains("checker"));
    const zoomed = await attr('[data-zoom="4"]', "aria-pressed");
    const rendering = await page.locator("#stage").evaluate((e) => getComputedStyle(e).imageRendering);
    check("R3 transparent checkerboard and crisp 4× zoom", () => {
      assert.equal(checker, true); assert.equal(zoomed, "true"); assert.equal(rendering, "pixelated");
    });
    await layout("4× zoom");
    await press('[data-zoom="fit"]');
    await press("#fav");
    const favored = await attr("#fav", "aria-pressed");
    check("R3 favorite from editor", () => assert.equal(favored, "true"));

    const other = await context.newPage();
    await other.goto(site + fire);
    await press("#palette-library summary", other);
    await press("#palette-library summary");
    const custom = ["#181029", "#a05072", "#fff3d8"];
    for (let i = 0; i < custom.length; i++) await page.locator(`#c${i}`).fill(custom[i]);
    await page.locator("#palette-name").fill("Aurora");
    await press("#palette-save");
    await watch("#palette-note", "Saved Aurora.");
    await watch("#palette-saved", "Aurora", other);
    const selected = await other.locator("#palette-saved").inputValue();
    check("custom 3-color palette saved and observed in a second tab", () => assert.equal(selected, "Aurora"));
    await press("#pal-reset", other);
    await press("#palette-apply", other);
    const applied = await Promise.all(custom.map((_, i) => other.locator(`#c${i}`).inputValue()));
    check("apply a saved custom palette", () => assert.deepEqual(applied, custom));
    await page.bringToFront();

    await page.locator("#palette-input").fill("#fff, #f00\n#000000\n#51b8b8");
    await press("#palette-import");
    await watch("#palette-note", "4 stops");
    const swatches = await page.locator("#swatches input").evaluateAll((inputs) => inputs.map((input) => input.value));
    const expected = ["#000000", "#ff0000", "#51b8b8", "#ffffff"];
    check("pasted Hex preview is ordered by luminance", () => assert.deepEqual(swatches, expected));
    await page.locator("#palette-name").fill("Ember Lagoon");
    await press("#palette-save");
    await watch("#palette-note", "Saved Ember Lagoon.");
    await shot("palette-library", "#palette-library");
    await press("#look-link");
    await watch("#look-note", "copied");
    const shared = await page.evaluate(() => navigator.clipboard.readText());
    await other.goto(shared);
    await other.locator("#exp-spec span").first().waitFor();
    const restored = await other.locator("#swatches input").evaluateAll((inputs) => inputs.map((input) => input.value));
    check("R3 copied appearance link reopens the exact ramp and backdrop", () => {
      const url = new URL(shared);
      assert.equal(url.searchParams.get("ramp"), "000000-ff0000-51b8b8-ffffff");
      assert.equal(url.searchParams.get("bg"), "none");
      assert.equal(url.searchParams.get("spd"), "0.5");
      assert.deepEqual(restored, expected);
    });
    await press("#palette-library summary", other);
    await other.locator("#palette-saved").selectOption("Ember Lagoon");
    const retained = await other.locator("#palette-saved").inputValue();
    check("reopened tab retains the imported palette", () => assert.equal(retained, "Ember Lagoon"));
    await page.bringToFront();
    await page.locator("#palette-saved").selectOption("Aurora");
    await press("#palette-delete");
    await watch("#palette-note", "Deleted Aurora.");
    await other.waitForFunction(() => ![...document.querySelectorAll("#palette-saved option")].some((o) => o.value === "Aurora"));
    const storedNames = await other.locator("#palette-saved option").allTextContents();
    check("deleted palette disappears across tabs", () => assert.deepEqual(storedNames, ["Ember Lagoon"]));
    await other.close();
    await page.locator("#palette-input").fill("pico-8");
    await press("#palette-import");
    await watch("#palette-note", "PICO-8");
    const lospecCount = await page.locator("#swatches input").count();
    check("live Lospec JSON imports PICO-8 via CORS", () => assert.equal(lospecCount, 16));
    await press("#palette-library summary");
    await press("#look-reset");
    await page.waitForFunction(() => !new URL(location.href).searchParams.has("ramp"));
    const reset = await value("#pal");
    check("R3 reset look drops palette and link overrides", () => assert.equal(reset, ""));

    await page.locator("#gif-scale").selectOption("3");
    const spec = await text("#exp-spec");
    check("GIF/APNG scale updates the export preview", () => {
      assert.match(spec, /544×504 px/); assert.match(spec, /36 frames/);
      assert.match(spec, /GIF 3× · 408×168/); assert.match(spec, /APNG 3× · 408×168.*8-bit alpha/);
    });
    await shot("export-panel", "#export-panel");
    const ordinary = unzipSync(await download("#exp-zip", `${fireBase}.zip`));
    const png = Buffer.from(ordinary[`${fireBase}.png`]);
    const ase = toJson(ordinary[`${fireBase}.json`]);
    check("R3 ZIP still exports a PNG and Aseprite sidecar", () => {
      assert.deepEqual(dimensions(png), [544, 504]); assert.equal(ase.frames.length, 36);
      assert.deepEqual(ase.meta.frameTags.map(({ from, to }) => [from, to]), [[0, 35]]);
    });
    const gif = await download("#exp-gif", `${fireBase}.gif`);
    check("R3 GIF honors scale", () => {
      assert.equal(gif.toString("ascii", 0, 6), "GIF89a");
      assert.deepEqual([gif.readUInt16LE(6), gif.readUInt16LE(8)], [408, 168]);
    });

    const godot = unzipSync(await download("#exp-godot", `${fireBase}-godot.zip`));
    const tres = toText(godot[`${fireBase}.tres`]);
    check("Godot ZIP has the reference PNG, SpriteFrames and import instructions", () => {
      assert.deepEqual(Buffer.from(godot[`${fireBase}.png`]), png);
      assert.match(tres, /type="SpriteFrames" load_steps=38 format=3/);
      assert.ok(tres.includes(`path="${fireBase}.png"`));
      assert.match(tres, /"speed": 30/); assert.match(tres, /"loop": true/);
      assert.deepEqual([...tres.matchAll(/region = Rect2\(([^)]+)\)/g)].map((m) => m[1]),
        ase.frames.map(({ frame: { x, y, w, h } }) => `${x}, ${y}, ${w}, ${h}`));
      assert.match(toText(godot["README.txt"]), /AnimatedSprite2D\.sprite_frames/);
    });
    const phaser = unzipSync(await download("#exp-phaser", `${fireBase}-phaser.zip`));
    const json = toJson(phaser[`${fireBase}.json`]);
    check("Phaser ZIP contains the PNG and all atlas array entries", () => {
      assert.deepEqual(Buffer.from(phaser[`${fireBase}.png`]), png);
      assert.deepEqual(json.meta, { image: `${fireBase}.png`, format: "RGBA8888", size: { w: 544, h: 504 }, scale: "1" });
      assert.deepEqual(json.frames.map((f) => f.frame), ase.frames.map((f) => f.frame));
      assert.deepEqual(json.frames.at(-1).sourceSize, { w: 136, h: 56 });
      assert.deepEqual(json.frames.at(-1).spriteSourceSize, { x: 0, y: 0, w: 136, h: 56 });
      assert.match(toText(phaser["README.txt"]), /this\.load\.atlas/);
    });
    const unity = unzipSync(await download("#exp-unity", `${fireBase}-unity.zip`));
    const unitySpec = toJson(unity["slice-spec.json"]);
    check("Unity ZIP has exact bottom-left slices, pivot and its import guide", () => {
      assert.deepEqual(Object.keys(unity).sort(), ["README.txt", `${fireBase}.png`, "slice-spec.json"].sort());
      assert.deepEqual(Buffer.from(unity[`${fireBase}.png`]), png);
      assert.equal(unitySpec.rectOrigin, "bottom-left");
      assert.equal(unitySpec.textureImporter.maxTextureSize, 1024);
      assert.deepEqual([unitySpec.columns, unitySpec.rows, unitySpec.frameCount, unitySpec.fps], [4, 9, 36, 30]);
      const [px, py] = ase.meta.pixelfx.pivot;
      assert.deepEqual(unitySpec.pivot, { x: px / 136, y: 1 - py / 56 });
      assert.deepEqual(unitySpec.frames.map(({ rect }) => rect), ase.frames.map(({ frame: { x, y, w, h } }) =>
        ({ x, y: 504 - y - h, width: w, height: h })));
      assert.match(toText(unity["README.txt"]), /ISpriteEditorDataProvider\.SetSpriteRects/);
    });

    const apng = await download("#exp-apng", `${fireBase}.apng`);
    const chunks = pngChunks(apng);
    const count = (type) => chunks.filter((chunk) => chunk.type === type).length;
    check("downloaded APNG has valid signature, CRC, acTL, frame controls and RGBA dimensions", () => {
      assert.deepEqual(dimensions(apng), [408, 168]);
      assert.deepEqual([...chunks[0].data.subarray(8, 10)], [8, 6]);
      assert.deepEqual([...chunks[1].data], [0, 0, 0, 36, 0, 0, 0, 0]); assert.equal(chunks[1].type, "acTL");
      assert.equal(count("fcTL"), 36); assert.equal(count("IDAT"), 1); assert.equal(count("fdAT"), 35);
      let sequence = 0;
      for (const { type, data } of chunks) {
        if (type === "fcTL" || type === "fdAT") assert.equal(data.readUInt32BE(0), sequence++);
        if (type === "fcTL") assert.deepEqual([data.readUInt16BE(20), data.readUInt16BE(22)], [1, 30]);
      }
    });
    check("downloaded APNG preserves partial alpha on actual Glow pixels", () => {
      const scanline = 408 * 4 + 1;
      let alphaFound = false;
      for (const { type, data } of chunks) {
        if (type !== "IDAT" && type !== "fdAT") continue;
        const raw = inflateSync(type === "fdAT" ? data.subarray(4) : data);
        assert.equal(raw.length, scanline * 168);
        for (let y = 0; y < 168 && !alphaFound; y++) {
          for (let a = y * scanline + 4; a < (y + 1) * scanline; a += 4) {
            if (raw[a] > 0 && raw[a] < 255) { alphaFound = true; break; }
          }
        }
      }
      assert.ok(alphaFound, "partial alpha expected in the fireball glow");
    });

    await press("#send-upscaler");
    await page.waitForURL("**/pixel-art-upscaler/**");
    await watch("#up-handoff", "Fireball");
    const upNotice = await text("#up-handoff");
    const upInput = await canvasSize("#up-src");
    const upOutput = await canvasSize("#up-out");
    check("editor → upscaler loads the original sheet and displays the source metadata", () => {
      assert.match(upNotice, /Fireball.*4×9 grid.*136×56 px per cell.*36 frames/);
      assert.deepEqual(upInput, [544, 504]); assert.deepEqual(upOutput, [1088, 1008]);
      assert.equal(new URL(page.url()).searchParams.has("handoff"), false);
    });
    await layout("loaded upscaler");
    await shot("upscaler-handoff");
    await page.locator("#up-scale").selectOption("3");
    const enlarged = await download("#up-exp", `${fireBase}-3x.png`);
    check("upscaler exports the handed-off PNG at 3×", () => assert.deepEqual(dimensions(enlarged), [1632, 1512]));

    await open(hammer + "&bg=none");
    await page.locator("#scrub").fill("140");
    const time = await text("#time");
    const displayed = await page.locator("#stage").evaluate((canvas) => canvas.toDataURL("image/png").split(",")[1]);
    const exact = await download("#exp-frame", "pixjuice-melee-hammer-smash-frame.png");
    check("paused act PNG is byte-identical to the visible wind-up frame", () => {
      assert.match(time, /^-/); assert.deepEqual(exact, Buffer.from(displayed, "base64"));
    });
    await shot("act-frame", "#stage");
    await press("#send-sheet");
    await page.waitForURL("**/sprite-sheet/**");
    await watch("#sh-handoff", "Hammer smash");
    const from = await text("#sh-handoff");
    const slice = await Promise.all(["#sh-cw", "#sh-ch", "#sh-cols", "#sh-rows", "#sh-fps"].map(value));
    const thumbs = await page.locator("#sh-thumbs .thumb").count();
    const sheetSize = await canvasSize("#sh-img");
    const sheetLoop = await attr("#sh-loop", "aria-pressed");
    check("editor → sprite tool restores exact slices, FPS, loop and omits padded cells", () => {
      assert.match(from, /Hammer smash.*6×11 grid.*208×112 px per cell.*61 frames/);
      assert.deepEqual(slice, ["208", "112", "6", "11", "30"]); assert.equal(thumbs, 61);
      assert.deepEqual(sheetSize, [1248, 1232]); assert.equal(sheetLoop, "false");
    });
    await layout("loaded sprite sheet");
    await shot("sprite-sheet-handoff");

    await open("/effects/#fav", ".tile:visible");
    const favorites = await page.locator(".tile:visible").count();
    const star = await attr(".tile:visible .tile-fav", "aria-pressed");
    check("R3 library favorite filter retains the starred effect", () => { assert.equal(favorites, 1); assert.equal(star, "true"); });
    await layout("favorites list");
    if (!mobile) {
      await open(fire + "#fav");
      await page.keyboard.press("Escape");
      await page.waitForURL("**/effects/#fav");
      await page.locator(".tile:visible").waitFor();
      const hash = new URL(page.url()).hash;
      check("R3 Escape from editor restores the favorites filter", () => assert.equal(hash, "#fav"));
    }

    if (mobile) {
      await open("/es" + fire);
      await press("#palette-library summary");
      const title = await text("#palette-library summary");
      const language = await page.locator("html").getAttribute("lang");
      check("localized editor renders Spanish workflow labels", () => { assert.equal(title, "Paletas personales"); assert.equal(language, "es"); });
      await layout("Spanish editor");
      await press("#send-sheet");
      await page.waitForURL("**/sprite-sheet/**");
      await watch("#sh-handoff", "Del editor de PixelArtVFX");
      const destinationLang = await page.locator("html").getAttribute("lang");
      check("handoff carries translation to the tool", () => assert.equal(destinationLang, "es"));
      await layout("Spanish sheet tool");
    }

    const degraded = await context.newPage();
    await degraded.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", { get() { throw new DOMException("Disabled", "SecurityError"); } });
      const request = window.fetch;
      window.fetch = (url, options) => String(url).startsWith("https://lospec.com/")
        ? Promise.reject(new TypeError("Offline"))
        : request(url, options);
    });
    await degraded.goto(site + fire);
    await degraded.locator("#exp-spec span").first().waitFor();
    await press("#palette-library summary", degraded);
    await degraded.locator("#palette-input").fill("apollo");
    await press("#palette-import", degraded);
    await watch("#palette-note", "paste hex codes", degraded);
    await degraded.locator("#palette-input").fill("#112233 #aabbcc");
    await press("#palette-import", degraded);
    await watch("#palette-note", "2 stops", degraded);
    const recovered = await degraded.locator("#swatches input").count();
    check("offline Lospec falls back to local Hex import", () => assert.equal(recovered, 2));
    await press("#send-sheet", degraded);
    await watch("#exp-note", "Download the PNG sheet", degraded);
    const samePage = new URL(degraded.url()).pathname;
    const downloadAvailable = await degraded.locator("#exp-sheet").isEnabled();
    check("unavailable IndexedDB retains the editor and PNG download option", () => {
      assert.equal(samePage, "/editor/"); assert.equal(downloadAvailable, true);
    });
    await degraded.close();

    if (!mobile) {
      await open("/editor/?fx=shadow/dark-explosion");
      await press("#send-upscaler");
      await page.waitForURL("**/pixel-art-upscaler/**");
      await watch("#up-handoff", "Dark explosion");
      await watch("#up-note", "exceeds the browser’s output limit");
      const originalSize = await canvasSize("#up-src");
      const outputUnavailable = await page.locator("#up-exp").isDisabled();
      check("oversized handoff loads the original without allocating an oversized upscale", () => {
        assert.deepEqual(originalSize, [3080, 2728]); assert.equal(outputUnavailable, true);
      });
      await layout("oversized upscaler");
    }

    check("zero console errors and zero page errors", () => assert.deepEqual(errors, { console: [], page: [] }));
    console.log(`SUMMARY ${label}: ${assertions} named checks`);
    await context.close();
  }
} finally {
  await browser.close();
}
