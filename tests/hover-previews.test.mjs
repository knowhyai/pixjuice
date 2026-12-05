import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { feelCatalog, templateCatalog } from "../src/data/assets-catalog.mjs";
import { previewFor } from "../src/data/hover-previews.mjs";
import { readDictionary } from "../scripts/lib/site-copy.mjs";
import { scenes as feel } from "../src/hover/feel.mjs";
import { scenes as templates } from "../src/hover/templates.mjs";
import { scenes as tools } from "../src/hover/tools.mjs";
import { scenes as fx, EFFECTS } from "../src/hover/fx.mjs";
import { REST, effectScene } from "../src/hover/effect-scene.mjs";
import { sceneFor } from "../src/hover/effects.mjs";
import { FONT } from "../src/hover/draw.mjs";
import { wrap } from "../src/hover/text.mjs";
import * as sprites from "../src/hover/sprites.mjs";
import { Raster, changedFraction, colourCount, fakeCanvas } from "./hover-raster.mjs";

const registry = { feel, template: templates, tool: tools, fx, effect: { sceneFor } };
const { TOOL_GROUPS } = await readDictionary("src/lib/site-header.ts");
const built = existsSync("dist/index.html");
/** The effects the built effect pages' related cards play (empty before a build). */
const landings = built ? readdirSync("dist/effects", { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name) : [];
const read = file => readFileSync(file, "utf8");
const stage = { width: 373, height: 210, dpr: 2, lang: "zh", text: ["打字机对话", "调整逐字速度、标点停顿和跳读。等等，听见了吗？"], makeCanvas: fakeCanvas };

function render(scene, time, at = stage) {
  const raster = new Raster(scene.size[0], scene.size[1]);
  if (scene.ui) raster.setTransform(at.dpr, 0, 0, at.dpr, 0, 0);
  scene.draw(raster, time, at.width, at.height);
  return raster;
}

// A glance at a hovered card: two frames 350 ms apart. At 30 fps that is 10 or 11 frames, so both
// spacings have to differ — a blink or a to-and-fro that happens to return in between does not count.
const GLANCE = 10;
const MOVING = 0.0015;
/**
 * Render `seconds` of a scene frame by frame and report how still it gets: the smallest change
 * across any glance, the largest change between neighbours, and the sparsest frame it draws.
 */
function survey(scene, seconds, at = stage) {
  const frames = [];
  let colours = Infinity, calls = Infinity, liveliest = 0, inked = 0;
  for (let i = 0; i < seconds * scene.fps; i++) {
    const raster = render(scene, i / scene.fps, at);
    frames.push({ pixels: raster.snapshot(), words: raster.texts.map(entry => entry.text).join("|") });
    colours = Math.min(colours, colourCount(frames[i].pixels));
    calls = Math.min(calls, raster.calls);
    inked = Math.max(inked, scene.inked ?? 0);
    if (i) liveliest = Math.max(liveliest, changedFraction(frames[i - 1].pixels, frames[i].pixels, 8));
  }
  let stillest = 1;
  for (let i = 0; i + GLANCE + 1 < frames.length; i++) for (const gap of [GLANCE, GLANCE + 1]) {
    const a = frames[i], b = frames[i + gap];
    const pixels = changedFraction(a.pixels, b.pixels, 8);
    // words are recorded rather than rasterised, so a new word counts as a changed picture
    stillest = Math.min(stillest, a.words !== b.words ? Math.max(pixels, MOVING) : pixels);
  }
  return { stillest, liveliest, colours, calls, inked };
}
const isRegistered = id => {
  const [kind, slug] = id.split(":");
  assert.ok(kind in registry, `${id}: known kind`);
  assert.equal(typeof (registry[kind][slug] ?? registry[kind].sceneFor?.(slug)), "function", `${id}: a scene is registered`);
};

test("every game-feel, template and tool card maps to one registered hover preview", () => {
  const cards = {
    feel: feelCatalog.map(([href]) => previewFor(href)),
    template: templateCatalog.map(([slug]) => previewFor(`/templates/${slug}/`)),
    tool: TOOL_GROUPS.flatMap(group => group.tools.map(([path]) => previewFor(path))),
  };
  assert.deepEqual(cards.feel.map(id => id.split(":")[1]), [
    "hit-sandbox", "damage-numbers", "dash-ghost", "feel-hit", "boss-hp", "feel-jump", "camera-shake", "weapon-switch", "reload", "typewriter",
  ]);
  assert.deepEqual(cards.template, ["template:gacha", "template:save-load", "template:settlement", "template:upgrade-draft"]);
  assert.equal(cards.tool.length, 9);
  for (const [kind, ids] of Object.entries(cards)) {
    assert.ok(ids.every(Boolean), `${kind}: no card is left without a preview`);
    assert.equal(new Set(ids).size, ids.length, `${kind}: each card has its own preview`);
    for (const id of ids) {
      assert.ok(id.startsWith(`${kind}:`), `${id} belongs to ${kind}`);
      isRegistered(id);
    }
  }
  // and nothing is registered that no card plays
  for (const kind of ["feel", "template", "tool"]) assert.deepEqual(Object.keys(registry[kind]).sort(), [...cards[kind].map(id => id.split(":")[1]), ...kind === "feel" ? ["feel-move", "feel-camera", "feel-spring"] : []].sort());
  // link targets resolve with or without a query or hash, and unknown cards stay plain
  assert.equal(previewFor("#hit-sandbox"), "feel:hit-sandbox");
  assert.equal(previewFor("/editor/?fx=fire/fireball"), "tool:editor");
  assert.equal(previewFor("/game-feel/#hit-sandbox"), "feel:hit-sandbox");
  assert.equal(previewFor("/free-assets/"), null);
  assert.equal(previewFor(""), null);
});

test("every card marked in the page sources and in the built site plays a registered scene over a stage", async () => {
  const pages = [["", "index.html", 15], ["game-feel/", "index.html", 16], ["templates/", "index.html", 4], ["tools/", "index.html", 9], ["feel/", "index.html", 7]];
  for (const file of ["feel/index.html", "game-feel/index.html"]) {
    const html = read(file);
    const ids = [...html.matchAll(/data-hover-preview="([^"]+)"/g)].map(([, id]) => id);
    assert.equal(ids.length, file === "feel/index.html" ? 7 : 6, `${file}: every recipe card opts in`);
    assert.equal([...html.matchAll(/data-hover-stage/g)].length, ids.length, `${file}: each card names its stage`);
    for (const id of ids) isRegistered(id);
  }
  if (!built) return;
  const { guidePaths } = await import("../scripts/lib/r3-guides.mjs");
  for (const lang of ["", "zh/", "ja/", "ko/", "es/"]) {
    const routes = [...pages, ...guidePaths.map(path => [path, "index.html", 6])];
    for (const [route, file, expected] of routes) {
      const html = read(join("dist", lang, route, file));
      const ids = [...html.matchAll(/data-hover-preview="([^"]+)"/g)].map(([, id]) => id);
      assert.equal(ids.length, expected, `${lang}${route}: ${expected} hover cards`);
      assert.equal([...html.matchAll(/data-hover-stage/g)].length, ids.length, `${lang}${route}: each card has a stage`);
      for (const id of ids) isRegistered(id);
      // the entry script is on the page
    }
  }
  // a recipe card's own markup is untouched: its media box carries the mark, inside the link
  for (const file of ["feel/index.html", "game-feel/index.html"]) {
    const html = read(file);
    assert.equal([...html.matchAll(/<div class="stage" data-hover-preview="[^"]+" data-hover-stage>/g)].length, html.match(/data-hover-preview=/g).length, `${file}: every mark sits on a stage`);
    assert.ok(!/<a [^>]*data-hover-preview/.test(html), `${file}: no recipe link carries a mark`);
  }
});

test("the related-effect cards on every effect page play their own effect on hover", () => {
  if (!built) return;
  assert.ok(landings.length > 200, `effect pages are built (${landings.length})`);
  const played = new Set();
  for (const slug of landings) {
    const html = read(join("dist", "effects", slug, "index.html"));
    const ids = [...html.matchAll(/data-hover-preview="effect:([^"]+)"/g)].map(([, id]) => id);
    assert.ok(ids.length >= 6, `${slug}: its related cards opt in`);
    assert.equal([...html.matchAll(/data-hover-stage/g)].length, ids.length, `${slug}: each card has a stage`);
    assert.match(html, /data-hover-preview="effect:[^"]+"[^>]*>\s*<span class="fxp-media" data-hover-stage>/, `${slug}: the stage is the still's own box`);
    for (const id of ids) {
      played.add(id);
      assert.ok(existsSync(`node_modules/pixelfx/src/fx/${id}.js`), `${slug}: "${id}" is an effect in the library`);
    }
  }
  assert.ok(played.size > 150, `the related cards between them reach most of the library (${played.size})`);
});

test("the static entry cannot animate by itself: only the lazy engine touches frames and canvases", () => {
  if (!built) return;
  const home = read("dist/zh/index.html");
  const scripts = [...home.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map(([, path]) => path);
  assert.ok(scripts.some(path => /\/hover-preview-[^/]+\.js$/.test(path)), "the entry ships with the home page");
  assert.ok(!scripts.some(path => /\/(pixelfx|engine|actors|feel|tools|templates|text)-[^/]+\.js$/.test(path) || /\/fx-(?!categories)/.test(path)), "no engine or scene chunk loads up front");
  const entry = read(join("dist", scripts.find(path => /\/hover-preview-[^/]+\.js$/.test(path))));
  assert.doesNotMatch(entry, /requestAnimationFrame|getContext|createElement\("canvas"\)/);
  assert.match(entry, /data-hover-preview/);
  assert.match(entry, /prefers-reduced-motion/);
  assert.match(entry, /pointerenter|pointerleave/);
  for (const path of scripts) assert.doesNotMatch(read(join("dist", path)), /data-hover-stage|hover-preview-ui|requestAnimationFrame\(tick\)/, `${path} carries no preview engine`);
});

test("every drawn scene renders a real picture and is still moving a third of a second later, wherever you look", () => {
  for (const kind of ["feel", "template", "tool"]) for (const [slug, factory] of Object.entries(registry[kind])) {
    const id = `${kind}:${slug}`, scene = factory(stage);
    if (scene.ui) continue;
    assert.deepEqual(scene.size, [160, 90], `${id}: pixel stage`);
    assert.ok(scene.fps >= 24, `${id}: steps per second`);
    // 4.6 s holds the longest loop whole
    const result = survey(scene, 4.6);
    assert.ok(result.colours >= 10 && result.calls > 40, `${id}: not a blank frame (${result.colours} colours, ${result.calls} rects)`);
    assert.ok(result.liveliest > 0.01, `${id}: draws visibly different frames (${result.liveliest.toFixed(4)})`);
    assert.ok(result.stillest >= MOVING, `${id}: a glance always catches it moving (${result.stillest.toFixed(4)})`);
    // a scene is a pure function of time: the same instant always draws the same pixels
    assert.equal(changedFraction(render(scene, 1.15).snapshot(), render(scene, 1.15).snapshot()), 0, `${id}: deterministic`);
  }
});

test("the text scenes type and fit real copy at the card's own resolution", () => {
  const typed = registry.feel.typewriter(stage);
  assert.ok(typed.ui && typed.fps === 30);
  assert.deepEqual(typed.size, [746, 420]);
  const seen = new Set(), finished = new Set();
  let page = 0;
  for (let frame = 0; frame < 150; frame++) {
    const raster = render(typed, frame / 30);
    const text = raster.texts.map(entry => entry.text).join("");
    seen.add(text);
    // text only ever grows one character at a time; it clears only when the next page begins
    if (!stage.text[page].startsWith(text)) {
      if (stage.text[page + 1]?.startsWith(text)) page++;
      else {
        // the loop has started over, on the first character of the first page
        assert.equal(text.length, 1, `typewriter frame ${frame}: "${text}" clears mid-page`);
        page = 0;
        assert.ok(stage.text[0].startsWith(text));
      }
    }
    if (text === stage.text[page]) finished.add(page);
  }
  assert.deepEqual([...finished], stage.text.map((_, index) => index), "every page is typed out to its last character");
  assert.ok(seen.size > 20, "characters land one by one");
  assert.ok([...seen].some(text => text.endsWith("。") || text.endsWith("，")), "punctuation is typed too");

  const fitted = registry.tool["text-fit"](stage);
  assert.ok(fitted.ui);
  const boxTop = Math.round(stage.height * 0.2), boxHeight = Math.round(stage.height * 0.5), inset = Math.round(stage.height * 0.07);
  const frames = Array.from({ length: fitted.loop * fitted.fps }, (_, frame) => render(fitted, frame / fitted.fps));
  // the copy is what sits inside the box; the size readout under it is set in another face
  const copy = raster => raster.texts.filter(entry => entry.y < boxTop + boxHeight);
  const sizesOf = raster => [...new Set(copy(raster).map(entry => Number(/(\d+)px/.exec(entry.font)[1])))];
  const sizes = new Set(frames.flatMap(sizesOf));
  const first = frames[3], last = frames[frames.length - 2];
  assert.equal(sizesOf(first)[0], Math.max(...sizes), "it starts at the largest size");
  assert.equal(sizesOf(last).length, 1, "the settled copy is set in one size");
  // the settled copy sits inside its box: every line between the top and the bottom edge
  const lineHeight = Math.round(sizesOf(last)[0] * 1.45), lines = copy(last);
  assert.ok(lines.length >= 1 && lines.every(entry => entry.y >= boxTop && entry.y + lineHeight <= boxTop + boxHeight), "the fitted lines fit the box");
  assert.ok(Math.max(...sizes) - Math.min(...sizes) >= 4, `the fitter steps the size down (${[...sizes].join(", ")})`);
  assert.match(last.texts.at(-1).text, /^\d+px$/, "and reports the size it settled on");

  // typed and fitted alike, a glance always catches the picture changing
  const small = { ...stage, width: 300, height: 169, dpr: 1 };
  for (const [id, scene] of [["feel:typewriter", registry.feel.typewriter(small)], ["tool:text-fit", registry.tool["text-fit"](small)]]) {
    const result = survey(scene, scene.loop, small);
    assert.ok(result.stillest >= MOVING, `${id}: a glance always catches it moving (${result.stillest.toFixed(4)})`);
  }
});

test("the pixelfx scenes play their real effect frames, with no dead tail", async () => {
  for (const [id, factory] of Object.entries(fx)) {
    const scene = await factory(stage);
    assert.deepEqual(scene.size, [320, 180], `${id}: stage`);
    const result = survey(scene, scene.loop);
    assert.ok(result.inked > 50, `${id}: the effect paints pixels of its own (${result.inked})`);
    assert.ok(result.liveliest > MOVING, `${id}: the effect animates (${result.liveliest.toFixed(4)})`);
    assert.ok(result.stillest >= MOVING, `${id}: a glance always catches it moving (${result.stillest.toFixed(4)})`);
    // the clip is not held past its last moving frame for longer than its rest calls for
    assert.ok(Math.abs(scene.held - (REST[id] ?? REST.default)) < 1e-9, `${id}: rests ${scene.held}s after the picture stops`);
  }
  // every effect the guides feature and /game-feel/ pairs is available
  for (const id of ["impacts/crit-hit", "impacts/blunt-hit", "impacts/hit-spark", "impacts/impact-frame", "fire/fireball", "explosions/smoke-bomb"]) assert.ok(fx[id], id);
  // and so is the rest of the library, which the effect pages' related cards play: a spread of
  // the ones not listed above, each loaded the way a build's glob loads it
  const elsewhere = new Set();
  for (const slug of landings) for (const [, id] of read(join("dist", "effects", slug, "index.html")).matchAll(/data-hover-preview="effect:([^"]+)"/g)) if (!(id in EFFECTS)) elsewhere.add(id);
  assert.ok(elsewhere.size > 100, `the library beyond the list is played somewhere (${elsewhere.size})`);
  for (const [index, id] of [...elsewhere].sort().entries()) {
    if (index % 25) continue;
    const scene = effectScene(await import(`pixelfx/fx/${id}`), fakeCanvas, id);
    const result = survey(scene, Math.min(scene.loop, 3.2));
    assert.ok(result.inked > 50, `${id}: the effect paints pixels of its own (${result.inked})`);
    assert.ok(result.liveliest > MOVING, `${id}: the effect animates (${result.liveliest.toFixed(4)})`);
    assert.ok(result.stillest >= MOVING, `${id}: a glance always catches it moving (${result.stillest.toFixed(4)})`);
  }
});

/** Every array of strings inside a module's exports: the sprite maps, however they are nested. */
function spriteMaps(value, out = []) {
  if (Array.isArray(value)) {
    if (value.every(row => typeof row === "string")) out.push(value);
    else for (const inner of value) spriteMaps(inner, out);
  } else if (value && typeof value === "object") for (const inner of Object.values(value)) spriteMaps(inner, out);
  return out;
}

test("sprites are rectangles and every mark the scenes print is in the pixel font", () => {
  const maps = spriteMaps(sprites);
  assert.ok(maps.length >= 20, "the sprite maps are found");
  for (const rows of maps) {
    assert.ok(rows.length >= 4, "has rows");
    for (const row of rows) assert.equal(row.length, rows[0].length, `"${row}" is ${rows[0].length} wide, like "${rows[0]}"`);
  }
  const literals = new Set("0123456789×+-!.:");
  for (const file of ["feel-combat", "feel-motion", "feel-ui", "templates", "tools"]) {
    const source = read(`src/hover/${file}.mjs`);
    for (const [, literal] of source.matchAll(/text\(ctx, "([^"\\]*)"/g)) for (const ch of literal) literals.add(ch);
    for (const [, literal] of source.matchAll(/text\(ctx, "([^"\\]*)" \+/g)) for (const ch of literal) literals.add(ch);
  }
  for (const ch of literals) assert.ok(ch in FONT, `"${ch}" has a glyph`);
});

test("copy wraps at spaces for Latin scripts and anywhere for CJK", () => {
  const width = text => text.length;
  assert.deepEqual(wrap("aaa bbb ccc ddd", 7, width), ["aaa bbb", "ccc ddd"]);
  assert.deepEqual(wrap("averylongword", 4, width), ["aver", "ylon", "gwor", "d"]);
  assert.deepEqual(wrap("你好世界你好", 4, width), ["你好世界", "你好"]);
  assert.deepEqual(wrap("", 4, width), [""]);
  assert.deepEqual(wrap("one two", 100, width), ["one two"]);
});

// The engine, with the slice of the browser it touches replaced by a clock and an animation-frame
// queue that the test stamps by hand. A frame's timestamp is when the frame began, which can be
// earlier than the moment the engine started or resumed the loop inside that same frame.
test("the engine never shows a scene a negative or a repeated time, however a frame is stamped", async () => {
  const queue = new Map(), listeners = {}, canvases = [];
  let ticket = 0, clock = 1000;
  const makeCanvas = () => {
    let raster = new Raster(1, 1);
    const classes = new Set();
    const canvas = {
      get width() { return raster.width; }, set width(value) { raster = new Raster(value, raster.height); },
      get height() { return raster.height; }, set height(value) { raster = new Raster(raster.width, value); },
      get raster() { return raster; },
      getContext: () => raster, className: "", setAttribute() {}, appendChild() {},
      classList: {
        add: (...names) => names.forEach(name => classes.add(name)), remove: (...names) => names.forEach(name => classes.delete(name)),
        toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)), contains: name => classes.has(name),
      },
    };
    canvases.push(canvas);
    return canvas;
  };
  const globals = { document: globalThis.document, window: globalThis.window, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame };
  // the clock is put back exactly as it was found, whether `now` was the engine's own or inherited
  const realNow = Object.getOwnPropertyDescriptor(performance, "now");
  globalThis.document = { hidden: false, documentElement: { lang: "zh" }, addEventListener: (type, listener) => (listeners[type] = listener), createElement: makeCanvas };
  globalThis.window = { addEventListener() {}, devicePixelRatio: 1 };
  globalThis.requestAnimationFrame = callback => { queue.set(++ticket, callback); return ticket; };
  globalThis.cancelAnimationFrame = id => queue.delete(id);
  Object.defineProperty(performance, "now", { value: () => clock, configurable: true, writable: true });
  try {
    const { setActive, current } = await import("../src/hover/engine.mjs");
    const { scenes: feelScenes } = await import("../src/hover/feel.mjs");
    const { scenes: toolScenes } = await import("../src/hover/tools.mjs");
    const [width, height] = [373, 210], step = 1000 / 30;
    for (const [id, scene] of [["tool:editor", toolScenes.editor({})], ["feel:hit-sandbox", feelScenes["hit-sandbox"]({})]]) {
      const expected = Array.from({ length: 40 }, (_, index) => render(scene, (index * step) / 1000).snapshot());
      const stage = { clientWidth: width, clientHeight: height, appendChild() {} };
      const card = { dataset: { hoverPreview: id }, querySelector: selector => (selector === "[data-hover-stage]" ? stage : null) };
      setActive(card);
      for (let turns = 0; current() !== card && turns < 400; turns++) await new Promise(resolve => setTimeout(resolve, 5));
      assert.equal(current(), card, `${id}: the scene is loaded and running`);
      assert.equal(queue.size, 1, `${id}: one animation frame is scheduled`);
      const drawn = [Uint8ClampedArray.from(canvases.at(-1).raster.snapshot())];
      assert.deepEqual(drawn, [expected[0]], `${id}: the first frame is drawn at once, at time 0`);
      /** Run the scheduled frame with the stamp a browser would give it, and keep what was drawn. */
      const frame = stamp => {
        const [id, callback] = [...queue][0];
        queue.delete(id);
        const surface = canvases.at(-1).raster, before = surface.calls;
        callback(stamp);
        assert.equal(queue.size, 1, `${id}: the frame schedules the next one`);
        if (surface.calls > before) drawn.push(Uint8ClampedArray.from(surface.snapshot()));
      };
      // a frame stamped before the loop started, and one just after: time 0 is held, nothing rewinds
      frame(clock - 9);
      frame(clock + 25);
      assert.equal(drawn.length, 1, `${id}: no frame before time 0`);
      // then twenty frames at 60 Hz: the scene's frames arrive in order, none skipped, none repeated
      for (let i = 0; i < 20; i++) frame(clock + 41.7 + i * 16.7);
      assert.equal(drawn.length, 11, `${id}: ten scene frames in a third of a second`);
      assert.deepEqual(drawn, expected.slice(0, drawn.length), `${id}: exactly the scene's frames 0 to 10`);
      assert.ok(canvases.at(-1).classList.contains("is-on"), `${id}: the canvas is shown`);
      // a hidden tab stops the loop; a visible one resumes it without drawing the last frame twice
      clock += 400;
      globalThis.document.hidden = true;
      listeners.visibilitychange();
      assert.equal(queue.size, 0, `${id}: hidden, the loop is cancelled`);
      globalThis.document.hidden = false;
      listeners.visibilitychange();
      assert.equal(queue.size, 1, `${id}: visible, the loop is resumed`);
      frame(clock - 8);
      frame(clock + 9);
      assert.equal(drawn.length, 11, `${id}: nothing is drawn twice after a resume`);
      frame(clock + 42);
      assert.deepEqual(drawn.at(-1), expected[11], `${id}: the scene continues with its next frame`);
      setActive(null);
      assert.equal(queue.size, 0, `${id}: leaving the card cancels the loop`);
      assert.equal(current(), null);
    }
  } finally {
    for (const [name, value] of Object.entries(globals)) if (value === undefined) delete globalThis[name]; else globalThis[name] = value;
    if (realNow) Object.defineProperty(performance, "now", realNow); else delete performance.now;
    assert.equal(typeof performance.now, "function", "the real clock is back");
  }
});
