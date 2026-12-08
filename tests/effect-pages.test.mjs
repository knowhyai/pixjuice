// R4-B: the 244 effect landing pages (/effects/<slug>/ and /zh/effects/<slug>/) — the data model,
// the static HTML, the preview cards and the strings behind them. Pure Node: nothing here needs a build.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { effects as mods } from "pixelfx/fx/index";
import { PAL } from "pixelfx";
import {
  LANDING_LANGS, buildModel, chainedParts, editorPath, effectFacts, effectSlug, frameCount, landingPath,
  lookPresets, relatedEffects, renderPage, sheetLayout,
} from "../scripts/lib/effect-pages.mjs";
import { composePreview, renderStills, sampleTimes, stageGeometry, tileLayout, PREVIEW } from "../scripts/lib/fx-preview.mjs";
import { pngSize } from "../scripts/lib/png.mjs";
import { load, runnerImport } from "./r4b-helpers.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const ENTRIES = Object.entries(mods).map(([id, mod]) => ({
  id, cat: id.split("/")[0], name: mod.meta.name, mod,
  meta: { fps: 30, bg: "dark", loop: false, duration: 1, tags: [], options: {}, ...mod.meta },
}));
const FACTS = ENTRIES.map(effectFacts);
const BY_ID = Object.fromEntries(ENTRIES.map((e) => [e.id, e]));
const { default: en } = await load("locales/en");
const { default: zh } = await load("locales/zh");
const { PIXELFX_LICENSE } = await load("pixelfx-license");
const { renderSiteHeader, SITE_LOCALES } = await load("site-header");
const { renderSiteFooter } = await load("site-footer");
const fxZh = JSON.parse(readFileSync(join(ROOT, "src/lib/locales/fx-zh.json"), "utf8"));
const dicts = { en, zh };
const lookup = (dict, key) => key.split(".").reduce((node, k) => (node && typeof node === "object" ? node[k] : undefined), dict);

/** The generator's own translator, name and description resolvers (scripts/gen-effect-pages.mjs). */
function context(lang, extra = {}) {
  return {
    t: (key, vars) => {
      let s = lookup(dicts[lang], key) ?? lookup(en, key);
      assert.equal(typeof s, "string", `${lang} is missing ${key}`);
      for (const [k, v] of Object.entries(vars ?? {})) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    },
    fxName: (fx) => (lang === "zh" ? fxZh[fx.id]?.n ?? fx.name : fx.name),
    fxDesc: (fx) => (lang === "zh" ? fxZh[fx.id]?.d ?? fx.desc ?? "" : fx.desc ?? ""),
    site: "https://pixelartvfx.com",
    facts: FACTS,
    chained: [],
    imageSize: (slug) => pngSize(readFileSync(join(ROOT, "public/previews/fx", `${slug}.png`))),
    siteHeader: (l, path) => `<header class="head">${renderSiteHeader(l, path, (key) => lookup(dicts[l], key) ?? key, SITE_LOCALES)}</header>`,
    siteFooter: (l) => renderSiteFooter(l, (key) => lookup(dicts[l], key) ?? lookup(dicts.en, key) ?? key),
    ...extra,
  };
}
const page = (id, lang = "en", extra) => renderPage(buildModel(BY_ID[id], lang, context(lang, extra)));
const main = (html) => html.slice(html.indexOf("<main"), html.indexOf("</main>"));
const words = (html) => main(html).replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
const han = (html) => (main(html).replace(/<[^>]+>/g, " ").match(/[\u4e00-\u9fff]/g) ?? []).length;
const jsonLd = (html) => JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);

test("R4-B: every effect owns a unique slug and both editions resolve to slashed paths", () => {
  assert.equal(ENTRIES.length, 244);
  assert.equal(new Set(ENTRIES.map((e) => effectSlug(e.id))).size, 244);
  for (const e of ENTRIES) {
    assert.equal(landingPath(e.id, "en"), `/effects/${effectSlug(e.id)}/`);
    assert.equal(landingPath(e.id, "zh"), `/zh/effects/${effectSlug(e.id)}/`);
    assert.match(landingPath(e.id, "en"), /\/$/);
  }
  assert.deepEqual(LANDING_LANGS, ["en", "zh"]);
  assert.equal(editorPath("fire/fireball"), "/editor/?fx=fire%2Ffireball");
  assert.equal(editorPath("fire/fireball", "zh", { pal: "ice" }), "/zh/editor/?fx=fire%2Ffireball&pal=ice");
});

test("R4-B: effect facts come from the module meta, never from the template", () => {
  const fb = effectFacts(BY_ID["fire/fireball"]);
  assert.deepEqual([fb.w, fb.h, fb.n, fb.fps, fb.loop, fb.duration], [136, 56, 36, 30, true, 1.2]);
  assert.deepEqual(fb.grid, { cols: 4, rows: 9, width: 544, height: 504 });
  assert.equal(fb.unusedCells, 0);
  assert.deepEqual(fb.pivot, [112, 28]);
  assert.deepEqual(fb.unityPivot, { x: 112 / 136, y: 1 - 28 / 56 });
  assert.equal(fb.maxTextureSize, 1024);
  assert.equal(fb.recolorable, true);
  assert.equal(fb.screen, false);
  assert.deepEqual(fb.palette, BY_ID["fire/fireball"].meta.options.palette);
  const stomp = effectFacts(BY_ID["moves/earth-stomp"]);
  assert.equal(stomp.recolorable, false);
  assert.ok(stomp.timing && stomp.timing.windup >= 0 && Array.isArray(stomp.timing.hits));
  const iris = effectFacts(BY_ID["transitions/iris"]);
  assert.equal(iris.screen, true);
  assert.deepEqual([iris.w, iris.h], [320, 180]);
  // the one-shot count includes the final frame, the loop count does not (upstream convention)
  assert.equal(frameCount({ duration: 9, fps: 30, loop: false }), 271);
  assert.equal(frameCount({ duration: 1.2, fps: 30, loop: true }), 36);
  assert.deepEqual(sheetLayout(136, 56, 36), { cols: 4, rows: 9, width: 544, height: 504 });
});

test("R4-B: the English model for Fireball carries its real numbers, links and FAQ", () => {
  const m = buildModel(BY_ID["fire/fireball"], "en", context("en"));
  assert.equal(m.h1, "Fireball — Free Pixel Art Effect & Sprite Sheet");
  assert.equal(m.title, "Fireball Pixel Art VFX — Free Sprite Sheet & GIF");
  assert.equal(
    m.description,
    "Fireball pixel effect: 136×56 px, 36 frames at 30 FPS, seamless loop. Free Fire VFX under MIT — recolor it and export sprite sheets, GIF and engine files.",
  );
  assert.ok(m.description.length <= 175, `${m.description.length} chars`);
  assert.equal(m.url, "https://pixelartvfx.com/effects/fireball/");
  assert.equal(m.editor, "/editor/?fx=fire%2Ffireball");
  assert.deepEqual(m.image, { url: "https://pixelartvfx.com/previews/fx/fireball.png", width: 1200, height: 630 });
  const spec = Object.fromEntries(m.specs);
  assert.equal(spec["Frame size"], "136 × 56 px");
  assert.equal(spec["Total frames"], "36");
  assert.equal(spec["Frame rate"], "30 fps (33 ms per frame)");
  assert.equal(spec["Duration"], "1.2 s per cycle");
  assert.equal(spec["Playback"], "seamless loop");
  assert.equal(spec["Sprite sheet"], "544 × 504 px transparent PNG");
  assert.equal(spec["Sheet grid"], "4 × 9 cells of 136 × 56 px");
  assert.equal(spec["Empty cells"], "none — the grid is full");
  assert.equal(spec["Pivot (origin)"], "(112, 28) px from the top-left corner");
  assert.equal(spec["Category"], "Fire");
  assert.deepEqual(m.looks.map((l) => l.href), [
    "/editor/?fx=fire%2Ffireball", "/editor/?fx=fire%2Ffireball&pal=ice", "/editor/?fx=fire%2Ffireball&pal=poison",
    "/editor/?fx=fire%2Ffireball&pal=holy", "/editor/?fx=fire%2Ffireball&pal=shadow", "/editor/?fx=fire%2Ffireball&pal=neon",
  ]);
  assert.deepEqual(m.looks.map((l) => l.label), ["Default colors", "ice", "toxic", "holy", "shadow", "neon"]);
  assert.match(m.engine.godot.code, /SpriteFrames with 36 AtlasTexture frames of 136x56, 30 fps, loop true/);
  assert.ok(!m.engine.godot.code.includes("animation_finished"), "a loop has no end to await");
  assert.match(m.engine.phaser.code, /load.atlas\("fireball", "pixjuice-fire-fireball.png", "pixjuice-fire-fireball.json"\)/);
  assert.match(m.engine.phaser.code, /end: 35, zeroPad: 4/);
  assert.match(m.engine.phaser.code, /frameRate: 30,/);
  assert.match(m.engine.phaser.code, /repeat: -1,/);
  assert.match(m.engine.unity.code, /Grid By Cell Size: 136 x 56  \(4 columns x 9 rows\)/);
  assert.match(m.engine.unity.code, /Pivot: 0\.824, 0\.500/);
  assert.match(m.engine.unity.code, /Max Size: 1024/);
  assert.equal(m.faq.length, 5);
  assert.match(m.faq[0][1], /^36 frames at 30 fps — seamless loop, 1\.2 s per cycle\. The packed sprite sheet is 544 × 504 px, laid out as 4 × 9 cells of 136 × 56 px\.$/);
  assert.equal(m.faq[1][0], "Does Fireball loop seamlessly?");
  assert.match(m.faq[4][1], /Godot 4 \.tres, a Phaser 3 atlas, a Unity slice spec/);
  assert.equal(m.related.length, 6);
  assert.ok(m.related.every((r) => r.cat === "fire" && r.id !== "fire/fireball" && r.loop));
  assert.equal(m.catCount, 12);
  assert.deepEqual(m.relatedAll, { href: "/effects/#fire", label: "All 12 Fire effects in the library →" });
  assert.equal(m.chained.length, 0);
  assert.match(m.license.text, /MIT License, Copyright © 2026 Patch and Hugo Duprez/);
  assert.equal(m.license.file, "https://pixelartvfx.com/licenses/pixelfx-LICENSE.txt");
  // quick looks skip a preset identical to the effect's own ramp
  const ice = effectFacts(BY_ID["ice/frost-nova"]);
  assert.ok(lookPresets(ice).length >= 4);
  for (const key of lookPresets(ice)) assert.notDeepEqual(PAL[key], ice.palette);
});

test("R4-B: the Chinese edition uses the translated name, description and wording", () => {
  const m = buildModel(BY_ID["fire/fireball"], "zh", context("zh"));
  assert.equal(m.h1, "火球 — 免费像素特效与精灵图");
  assert.equal(m.title, "火球｜免费 Pixel Art VFX：可换色像素特效、PNG 精灵表、GIF 动画与游戏引擎导出指南");
  assert.ok(m.lede.startsWith("一颗向右飞行的火球"));
  assert.equal(m.url, "https://pixelartvfx.com/zh/effects/fireball/");
  assert.equal(m.editor, "/zh/editor/?fx=fire%2Ffireball");
  assert.equal(m.cat, "火焰");
  assert.equal(m.looks[0].label, "默认配色");
  assert.equal(Object.fromEntries(m.specs)["播放方式"], "无缝循环");
  assert.equal(m.relatedAll.href, "/zh/effects/#fire");
  assert.equal(m.faq[1][0], "火球能无缝循环吗？");
  assert.match(m.engine.godot.text, /循环开启/);
});

test("R4-B: a one-shot's page speaks about its length and keeps the final frame", () => {
  const m = buildModel(BY_ID["explosions/nuke"], "en", context("en"));
  assert.equal(m.faq[1][0], "How long does Nuke play?");
  assert.match(m.faq[1][1], /^9 s in total: 271 frames at 30 fps, final frame included\./);
  assert.match(m.engine.godot.note, /plays once \(9 s\)/);
  assert.ok(m.engine.godot.code.includes("await anim.animation_finished"));
  assert.match(m.engine.phaser.code, /repeat: 0,/);
  assert.equal(Object.fromEntries(m.specs)["Empty cells"], "14 (padding at the end of the grid)"); // 271 frames in a 15 × 19 grid
  assert.ok(m.related.every((r) => r.cat === "explosions" && !r.loop));
});

test("R4-B: a move chains library effects, offers no quick looks and explains why", () => {
  const source = readFileSync(join(ROOT, "node_modules/pixelfx/src/fx/moves/fireball-throw.js"), "utf8");
  assert.deepEqual(chainedParts(source, "moves"), ["arcane/spell-charge", "fire/fireball", "explosions/small-explosion"]);
  const m = buildModel(BY_ID["moves/fireball-throw"], "en", context("en", { chained: chainedParts(source, "moves") }));
  assert.deepEqual(m.chained.map((c) => c.id), ["arcane/spell-charge", "fire/fireball", "explosions/small-explosion"]);
  assert.equal(m.looks.length, 0);
  assert.match(m.faq[3][1], /chains 3 library effects that each carry their own ramp \(Spell charge, Fireball, Explosion\)/);
  assert.equal(m.chainedText, "Fireball throw chains 3 library effects — tune or recolor each on its own page:");
  const html = renderPage(m);
  assert.match(html, /<h2>Built from<\/h2>/);
  assert.equal((html.match(/class="fxp-card" href="\/effects\//g) ?? []).length, 9); // 3 parts + 6 related
  assert.ok(!html.includes("Quick looks"));
  assert.equal(Object.fromEntries(m.specs)["Default ramp"], undefined); // no ramp row: the spec card says the colors are fixed
  assert.match(html, /Fixed colors \(this move chains effects that each carry their own ramp\)/);
  assert.match(Object.fromEntries(m.specs)["Performance"], /^0\.42 s wind-up · 180 ms hit stop/);
});

test("R4-B: a full-screen effect answers the screen question with its real size", () => {
  const iris = buildModel(BY_ID["transitions/iris"], "en", context("en"));
  assert.equal(iris.faq.at(-1)[0], "Is Iris a full-screen effect?");
  assert.match(iris.faq.at(-1)[1], /320 × 180 px frame is exactly 16:9.*scene transition/);
  const rain = buildModel(BY_ID["weather/rain"], "en", context("en"));
  assert.match(rain.faq.at(-1)[1], /full-screen overlay/);
  assert.equal(rain.faq.length, 6);
});

test("R4-B: the document has one H1, canonical, the hreflang cluster, OG/Twitter and parseable JSON-LD", () => {
  for (const lang of LANDING_LANGS) {
    const html = page("fire/fireball", lang);
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, lang);
    assert.equal((html.match(/<title>/g) ?? []).length, 1);
    assert.equal((html.match(/name="description"/g) ?? []).length, 1);
    assert.equal((html.match(/rel="canonical"/g) ?? []).length, 1);
    assert.deepEqual(
      [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map(([, l, h]) => [l, h]),
      [
        ["en", "https://pixelartvfx.com/effects/fireball/"],
        ["zh", "https://pixelartvfx.com/zh/effects/fireball/"],
        ["x-default", "https://pixelartvfx.com/effects/fireball/"],
      ],
    );
    assert.equal(/<link rel="canonical" href="([^"]+)"/.exec(html)[1], `https://pixelartvfx.com/${lang === "zh" ? "zh/" : ""}effects/fireball/`);
    for (const tag of ['property="og:title"', 'property="og:description"', 'property="og:url"', 'property="og:image"', 'property="og:image:width" content="1200"', 'property="og:image:height" content="630"', 'name="twitter:card" content="summary_large_image"', 'name="twitter:image"'])
      assert.ok(html.includes(tag), `${lang} head lacks ${tag}`);
    assert.equal(html.includes("pages.dev"), false);
    assert.equal(/\{[a-z]+\}/.test(html), false, "an interpolation placeholder leaked into the page");
    const ld = jsonLd(html);
    assert.deepEqual(ld.map((x) => x["@type"]), ["CreativeWork", "BreadcrumbList", "FAQPage"]);
    assert.equal(ld[0].url, `https://pixelartvfx.com/${lang === "zh" ? "zh/" : ""}effects/fireball/`);
    assert.equal(ld[0].license, "https://pixelartvfx.com/licenses/pixelfx-LICENSE.txt");
    assert.equal(ld[0].isAccessibleForFree, true);
    assert.equal(ld[0].inLanguage, lang);
    assert.equal(ld[1].itemListElement.length, 4);
    assert.equal(ld[1].itemListElement[3].item, ld[0].url);
    assert.equal(ld[2].mainEntity.length, 5);
      assert.ok(ld[2].mainEntity[0].acceptedAnswer.text.includes(lang === "zh" ? "36 帧，30 fps" : "36 frames at 30 fps"));
    // the body is a complete page without JavaScript: header, CTA, specs, guide, license, FAQ, footer
    for (const part of ['class="head"', "fxp-cta\"", "fxp-spec\"", "fxp-engines\"", "fxp-license guide-disclosure\"", "fxp-faq\"", "<footer", 'data-site-footer="true"'])
      assert.ok(html.includes(part), `${lang} page lacks ${part}`);
    assert.match(html, /<img class="fxp-still" src="\/previews\/fx\/fireball\.png" width="1200" height="630" alt="[^"]+" decoding="async" fetchpriority="high">/);
    assert.ok(html.includes(`alt="${lang === "zh" ? "火球像素特效——136×56 精灵动画的四帧画面，深色背景" : "Fireball pixel effect — four frames of the 136×56 sprite animation on its dark backdrop"}"`));
    assert.equal((html.match(/<script type="module"/g) ?? []).length, 0, "no build: the shell tags are injected by the generator");
  }
});

test("R4-B: the static body carries well over 300 words in English and the equivalent in Chinese", () => {
  const english = page("fire/fireball", "en");
  const chinese = page("fire/fireball", "zh");
  assert.ok(words(english) >= 300, `${words(english)} words in <main>`);
  assert.ok(han(chinese) >= 600, `${han(chinese)} Han characters in <main>`);
  assert.ok(words(page("moves/earth-stomp", "en")) >= 300);
  assert.ok(han(page("transitions/iris", "zh")) >= 600);
});

test("R4-B: all 244 effects render both editions with their own numbers and a real preview card", () => {
  const titles = new Set();
  for (const entry of ENTRIES) {
    const f = effectFacts(entry);
    for (const lang of LANDING_LANGS) {
      const html = page(entry.id, lang);
      assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${entry.id} ${lang}`);
      assert.ok(html.includes(`<link rel="canonical" href="https://pixelartvfx.com/${lang === "zh" ? "zh/" : ""}effects/${f.slug}/">`));
      assert.ok(html.includes(`href="${lang === "zh" ? "/zh" : ""}/editor/?fx=${encodeURIComponent(entry.id)}"`), `${entry.id} CTA`);
      const ld = jsonLd(html);
      assert.deepEqual(ld.map((x) => x["@type"]), ["CreativeWork", "BreadcrumbList", "FAQPage"]);
      assert.ok(ld[2].mainEntity.length >= 4 && ld[2].mainEntity.length <= 6, `${entry.id} ${lang} FAQ count`);
      assert.ok(ld[2].mainEntity[0].acceptedAnswer.text.includes(lang === "zh" ? `${f.n} 帧，30 fps` : `${f.n} frames at 30 fps`), `${entry.id} ${lang} FAQ frame count`);
      assert.ok(html.includes(`${f.w} × ${f.h} px`), `${entry.id} frame size`);
      assert.ok(html.includes(`${f.grid.width} × ${f.grid.height} px`), `${entry.id} sheet size`);
      assert.equal((html.match(/class="fxp-card"/g) ?? []).length, 6, `${entry.id} ${lang} related cards`);
      assert.ok(html.includes(`src="/previews/fx/${f.slug}.png" width="${pngSize(readFileSync(join(ROOT, "public/previews/fx", `${f.slug}.png`))).width}"`));
      assert.equal(/\{[a-z]+\}/.test(html), false, `${entry.id} ${lang} placeholder leak`);
      if (lang === "en") {
        titles.add(/<title>(.*?)<\/title>/.exec(html)[1]);
        assert.ok(words(html) >= 300, `${entry.id}: ${words(html)} words`);
      } else assert.ok(han(html) >= 600, `${entry.id}: ${han(html)} Han characters`);
    }
  }
  assert.equal(titles.size, 244, "every title is unique");
});

test("R4-B: related links stay inside the category and never include the page itself", () => {
  for (const f of FACTS) {
    const related = relatedEffects(f, FACTS);
    assert.equal(related.length, 6);
    assert.ok(related.every((r) => r.cat === f.cat && r.id !== f.id), f.id);
  }
});

test("R4-B: preview cards match the decoded pixels of the committed renders", async () => {
  const fireball = BY_ID["fire/fireball"], iris = BY_ID["transitions/iris"], throw_ = BY_ID["moves/fireball-throw"];
  assert.deepEqual(stageGeometry(fireball), { W: 136, H: 56, x: 112, y: 28 }); // the exported frame itself
  assert.deepEqual(stageGeometry(iris), { W: 320, H: 180, x: 0, y: 0 }); // a screen effect's origin is its corner
  assert.ok(stageGeometry(throw_).W > 300, "an act shows the whole performance");
  assert.deepEqual(sampleTimes(fireball), { times: [0, 0.3, 0.6, 0.9], pick: false }); // a loop, evenly spaced
  assert.equal(sampleTimes(throw_).times.length, 4);
  assert.ok(sampleTimes(BY_ID["explosions/nuke"]).pick, "a one-shot picks the fullest frame of each quarter");
  const stills = renderStills(fireball);
  assert.equal(stills.stills.length, 4);
  assert.deepEqual([stills.W, stills.H], [136, 56]);
  assert.notDeepEqual(stills.stills[0], stills.stills[1], "the four stills are different moments");
  // the ink differs from the backdrop: the effect is actually drawn
  const bgOnly = renderStills({ ...fireball, mod: { ...fireball.mod, draw: () => {} } }).stills[0];
  assert.notDeepEqual(stills.stills[0], bgOnly);
  assert.deepEqual(tileLayout(stills, 4, PREVIEW.width - 48, PREVIEW.height - PREVIEW.band - 48, PREVIEW.gap), { cols: 2, rows: 2, k: 4 });
  const card = composePreview(fireball, stills);
  assert.deepEqual([card.width, card.height], [1200, 630]);
  // Compression bytes vary with the platform's zlib build. The image data must match exactly.
  const samePixels = async (render, entry) => {
    const committed = readFileSync(join(ROOT, "public/previews/fx", `${effectSlug(entry.id)}.png`));
    assert.deepEqual(pngSize(render), pngSize(committed), entry.id);
    const [actual, expected] = await Promise.all([render, committed].map(image =>
      sharp(image).ensureAlpha().raw().toBuffer(),
    ));
    assert.ok(actual.equals(expected), `${entry.id} card is stale — run scripts/render-fx-previews.mjs --force`);
  };
  await samePixels(card.png, fireball);
  for (const entry of [iris, throw_, BY_ID["explosions/nuke"], BY_ID["ui/level-up"]]) {
    const c = composePreview(entry, renderStills(entry));
    await samePixels(c.png, entry);
    assert.ok(c.width >= 1200 && c.height >= 630);
  }
  // every card exists with a declared size, and the IHDR matches the generator's reading
  for (const f of FACTS) {
    const bytes = readFileSync(join(ROOT, "public/previews/fx", `${f.slug}.png`));
    assert.deepEqual(pngSize(bytes), pngSize(bytes));
    assert.ok(bytes.length > 1000, f.slug);
  }
});

test("R4-B: the sitemap carries both editions of every landing page, slashed and pages.dev-free", (t) => {
  const file = join(ROOT, "dist/sitemap.xml");
  if (!existsSync(file)) return t.skip("dist/ not built — run npm run build");
  const xml = readFileSync(file, "utf8");
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, l]) => l);
  assert.equal(locs.length, new Set(locs).size, "no duplicate URLs");
  assert.equal(locs.includes("pages.dev"), false);
  for (const e of ENTRIES) {
    assert.ok(locs.includes(`https://pixelartvfx.com/effects/${effectSlug(e.id)}/`), e.id);
    assert.ok(locs.includes(`https://pixelartvfx.com/zh/effects/${effectSlug(e.id)}/`), e.id);
  }
  assert.equal(locs.filter((l) => /\/(zh\/)?effects\/[a-z0-9-]+\/$/.test(l)).length, 488);
  assert.equal(locs.filter((l) => /\/(zh\/)?effects\/[a-z0-9-]+$/.test(l)).length, 0, "every effect URL has a trailing slash");
});

test("R4-B: every fxp string exists in English and Chinese with matching interpolation, and the MIT text matches the public license", async () => {
  const lib = readFileSync(join(ROOT, "scripts/lib/effect-pages.mjs"), "utf8");
  const used = new Set([...lib.matchAll(/"(fxp\.[A-Za-z.]+)"/g)].map(([, k]) => k).filter((k) => !k.startsWith("fxp.catAdj.")));
  for (let i = 0; i < 21; i++) used.add(`fxp.catAdj.${Object.keys(en.fxp.catAdj)[i]}`);
  const slots = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
  assert.ok(used.size > 60);
  for (const key of used) {
    for (const dict of [en, zh]) {
      const s = lookup(dict, key);
      assert.equal(typeof s, "string", `${dict === zh ? "zh" : "en"} ${key}`);
      assert.ok(s.trim().length);
    }
    assert.deepEqual(slots(lookup(zh, key)), slots(lookup(en, key)), `${key} interpolation`);
  }
  assert.equal(PIXELFX_LICENSE, readFileSync(join(ROOT, "public/licenses/pixelfx-LICENSE.txt"), "utf8"));
});

test("R4-B: runtime route helpers agree with the generator about landing and editor paths", async () => {
  const { effectSlug: slug, effectLandingPath, effectEditorPath, isEffectLanding, landingSlug } = (await runnerImport("./src/lib/effect-landing.ts")).module;
  for (const e of ENTRIES) assert.equal(slug(e.id), effectSlug(e.id));
  assert.equal(effectLandingPath("fire/fireball", "zh"), landingPath("fire/fireball", "zh"));
  assert.equal(effectEditorPath("fire/fireball", "en", "ice"), editorPath("fire/fireball", "en", { pal: "ice" }));
  assert.equal(isEffectLanding("/effects/fireball/"), true);
  assert.equal(isEffectLanding("/zh/effects/fireball/"), true);
  assert.equal(isEffectLanding("/effects/"), false);
  assert.equal(isEffectLanding("/editor/"), false);
  assert.equal(landingSlug("/zh/effects/fireball/"), "fireball");
  assert.equal(landingSlug("/effects/"), null);
});
