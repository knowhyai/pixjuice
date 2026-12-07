// R7 polish: what the screenshot review caught after the guide cards shipped — mechanical bold
// leads and dangling dashes in guide cards, engine code squeezed into three narrow columns, and
// two footers stacked on every page. Pure Node: nothing here needs a build. The built site
// (one FAQ per tool page, one footer per page) is covered by scripts/check-site.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { effects as mods } from "pixelfx/fx/index";
import { guideChunks } from "../scripts/lib/guide-cards.mjs";
import { checkGuideLists } from "../scripts/lib/check-guide-cards.mjs";
import { buildModel, effectFacts, renderPage } from "../scripts/lib/effect-pages.mjs";
import { pngSize } from "../scripts/lib/png.mjs";
import { load } from "./r4b-helpers.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const plain = (markup) => markup.replace(/<[^>]+>/g, "").trim();
const pointsOf = (lang, paragraphs, options) => guideChunks(paragraphs, lang, options).points;
const lookup = (dictionary, key) => key.split(".").reduce((node, part) => node?.[part], dictionary);

// ---- guide cards -------------------------------------------------------------------------------

// Sentences that open with a function word, the way the published guides do.
const functionWordOpeners = [
  ["zh", "每次只改一个参数。把音效送到独立 UI 混音组。不会向任何服务器上传。"],
  ["ja", "最初に音量を決めます。インディーゲーム開発者のために。"],
  ["ko", "사용자가 직접 고르도록 합니다. 가져오기에서 선택합니다."],
  ["en", "In preload, load both files. With Forward+ the lighting barely changes."],
  ["es", "En preload, carga ambos archivos. Si eliges Unity, activa la detección."],
];

test("R7: a guide bullet never bolds the first word of a sentence", () => {
  for (const [lang, paragraph] of functionWordOpeners) {
    const points = pointsOf(lang, [paragraph]);
    assert.ok(points.length >= 2, `${lang}: the sentences still become bullets`);
    for (const point of points) assert.doesNotMatch(point, /<strong\b/, `${lang}: ${point}`);
  }
});

test("R7: a dash inside a sentence never leaves a dangling tail", () => {
  const cases = [
    ["zh", "一张 PNG 精灵表 — 拖放到页面上或浏览文件。不会向任何服务器上传。", { splitClauses: true }],
    ["zh", "带透明的 PNG：1× 给引擎和编辑器，2×–8× 适合社交与商店页 — 之后还可以继续放大。", { splitClauses: true }],
    ["zh", "绿通道方向要匹配引擎 — Unity/Godot 用 Y+，DirectX 用 Y−。", { splitClauses: true }],
    ["en", "Import the sheet — one row per frame — and play it back at 30 fps. It loops."],
    ["es", "Exporta la hoja — una fila por fotograma — y reprodúcela a 30 fps."],
  ];
  for (const [lang, paragraph, options] of cases) {
    const points = pointsOf(lang, [paragraph], options);
    assert.ok(points.length >= 1, lang);
    for (const point of points) assert.doesNotMatch(plain(point), /[—–-]$/, `${lang}: ${plain(point)}`);
    // the dash stays inside its bullet as part of the sentence
    assert.ok(points.some((point) => plain(point).includes(" — ")), lang);
  }
  // semicolons and full stops still split a long sentence into separate bullets; the bullet
  // marker replaces the semicolon, and a clause never becomes the card's lead sentence
  assert.deepEqual(pointsOf("zh", ["设置列 × 行；或按间距自动检测。点击单元格移出动画。"], { intro: "", splitClauses: true }),
    ["设置列 × 行", "或按间距自动检测。", "点击单元格移出动画。"]);
  const clauseList = guideChunks(["像素块大小决定成品的颗粒度；调色板可选自动缩减或加载 Lospec；渐变加抖动。"], "zh", { splitClauses: true });
  assert.equal(clauseList.intro, "");
  assert.deepEqual(clauseList.points, ["像素块大小决定成品的颗粒度", "调色板可选自动缩减或加载 Lospec", "渐变加抖动。"]);
  // a compact first sentence still stands on its own as the lead
  assert.equal(guideChunks(["先对比普通命中和暴击。再调上飘。再调回落。最后调淡出。"], "zh").intro, "先对比普通命中和暴击。");
});

test("R7: a bullet carries a bold lead only when the writer labelled it", () => {
  assert.deepEqual(pointsOf("en", ["<b>Loop</b>: the clip restarts."]),
    ['<strong>Loop</strong> <span class="guide-point">the clip restarts.</span>']);
  assert.deepEqual(pointsOf("zh", ["<b>短促爆发</b>：Dash Dust 在角色身后扬起尘土。"]),
    ['<strong>短促爆发</strong> <span class="guide-point">Dash Dust 在角色身后扬起尘土。</span>']);
  // emphasis inside a sentence is kept, but it is not a label
  assert.deepEqual(pointsOf("zh", ["或按<b>自动检测</b>让 PixelArtVFX 通过透明间隙找出帧。"]),
    ["或按<strong>自动检测</strong>让 PixelArtVFX 通过透明间隙找出帧。"]);
  // a label passed by the caller
  assert.deepEqual(pointsOf("en", ["SpriteFrames.tres holds the frames."], { labels: ["SpriteFrames setup"] }),
    ['<strong>SpriteFrames setup</strong> <span class="guide-point">SpriteFrames.tres holds the frames.</span>']);
});

test("R7: the built-site check catches the markup the review caught and passes real cards", () => {
  const caught = [
    '<ul class="guide-list"><li>一张 PNG 精灵表 —</li></ul>',
    '<ul class="guide-list"><li>像素块大小决定成品的颗粒度；</li></ul>',
    '<ul class="guide-list"><li><strong>在</strong>光照预览上移动鼠标。</li></ul>',
    '<ul class="guide-list"><li><strong>不会</strong>向任何服务器上传。</li></ul>',
    '<ul class="guide-list"><li><strong>拖</strong>放到页面上或浏览文件。</li></ul>',
    '<ul class="guide-list"><li><strong>设置</strong>列 × 行或单元格尺寸。</li></ul>',
    '<ul class="guide-list"><li><strong>In the WAV</strong> import settings.</li></ul>',
    '<ul class="guide-list"><li><strong>Si eliges</strong> Unity, activa la detección.</li></ul>',
    '<ul class="guide-list"><li><strong>最初</strong>に音量を決めます。</li></ul>',
  ];
  const fine = [
    '<ul class="guide-list"><li>一张 PNG 精灵表 — 拖放到页面上或浏览文件。</li><li>不会向任何服务器上传。</li></ul>',
    '<ul class="guide-list"><li><strong>图集区域</strong> <span class="guide-point">编辑器的 Godot ZIP 包含 PNG。</span></li></ul>',
    '<ul class="guide-list"><li>或按<strong>自动检测</strong>让 PixelArtVFX 找出帧。</li></ul>',
    '<ul class="guide-list"><li><strong>The 8-bit sound effects</strong> come from jsfxr.</li></ul>',
    '<ul class="guide-list"><li><strong>Unity</strong>で読み込みます。</li></ul>',
  ];
  for (const markup of caught) assert.throws(() => checkGuideLists(markup, "sample"), /a bullet/, markup);
  for (const markup of fine) assert.doesNotThrow(() => checkGuideLists(markup, "sample"), markup);
});

// ---- the site footer ----------------------------------------------------------------------------

const locales = ["en", "zh", "ja", "ko", "es"];
const dictionaries = Object.fromEntries(await Promise.all(locales.map(async (locale) => [locale, (await load(`locales/${locale}`)).default])));
const { renderSiteFooter } = await load("site-footer");
const { renderSiteHeader, SITE_LOCALES } = await load("site-header");

test("R7: the site footer is one block in every locale and ends with the pixelfx credit", () => {
  for (const locale of locales) {
    const dictionary = dictionaries[locale];
    const root = locale === "en" ? "/" : `/${locale}/`;
    const footer = renderSiteFooter(locale, (key) => lookup(dictionary, key) ?? lookup(dictionaries.en, key) ?? key);
    assert.equal((footer.match(/data-site-footer="true"/g) ?? []).length, 1, locale);
    assert.equal((footer.match(/class="foot-credit"/g) ?? []).length, 1, locale);
    assert.ok(footer.includes(`<p class="foot-credit">${dictionary.foot.credit}</p>`), locale);
    assert.ok(footer.includes(`<a class="foot-wordmark" href="${root}">`), locale);
    for (const path of ["effects/", "free-assets/", "templates/", "game-feel/", "credits/", "privacy/", "unity-pixel-art-vfx/"]) {
      assert.ok(footer.includes(`href="${root}${path}"`), `${locale}: ${path}`);
    }
    for (const [, href] of footer.matchAll(/href="([^"]+)"/g)) assert.ok(href.startsWith(root) || href === "mailto:support@pixelartvfx.com", `${locale}: ${href}`);
    // the retired second bar left no unused strings behind
    assert.deepEqual(Object.keys(dictionary.foot), ["credit"], locale);
  }
});

// ---- effect landing pages: the engine code and the footer ----------------------------------------

const entries = Object.entries(mods).map(([id, mod]) => ({
  id, cat: id.split("/")[0], name: mod.meta.name, mod,
  meta: { fps: 30, bg: "dark", loop: false, duration: 1, tags: [], options: {}, ...mod.meta },
}));
const facts = entries.map(effectFacts);
// English names and descriptions come from the effect modules; Chinese has its own table
const fxZh = JSON.parse(readFileSync(join(ROOT, "src/lib/locales/fx-zh.json"), "utf8"));
const landing = (id, lang) => {
  const text = (dictionary, key, vars) => {
    let value = lookup(dictionary, key) ?? lookup(dictionaries.en, key);
    assert.equal(typeof value, "string", `${lang} is missing ${key}`);
    for (const [slot, replacement] of Object.entries(vars ?? {})) value = value.replaceAll(`{${slot}}`, String(replacement));
    return value;
  };
  const entry = entries.find((item) => item.id === id);
  const model = buildModel(entry, lang, {
    t: (key, vars) => text(dictionaries[lang], key, vars),
    fxName: (effect) => (lang === "zh" ? fxZh[effect.id]?.n ?? effect.name : effect.name),
    fxDesc: (effect) => (lang === "zh" ? fxZh[effect.id]?.d ?? effect.desc ?? "" : effect.desc ?? ""),
    site: "https://pixelartvfx.com",
    facts,
    chained: [],
    imageSize: (slug) => pngSize(readFileSync(join(ROOT, "public/previews/fx", `${slug}.png`))),
    // the shell's own translator (the header also reads the r2.* copy table, not needed here)
    siteHeader: (l, path) => `<header class="head">${renderSiteHeader(l, path, (key) => lookup(dictionaries[l], key) ?? key, SITE_LOCALES)}</header>`,
    siteFooter: (l) => renderSiteFooter(l, (key) => lookup(dictionaries[l], key) ?? key),
  });
  return renderPage(model, "");
};

test("R7: an effect page shows its engine code in one full-width tabbed panel above a single footer", () => {
  for (const lang of ["en", "zh"]) {
    const html = landing("fire/fireball", lang);
    // one footer, and it is the site's own
    assert.equal((html.match(/<footer\b/g) ?? []).length, 1, lang);
    assert.equal((html.match(/<\/footer>/g) ?? []).length, 1, lang);
    assert.match(html, /<footer>\s+<div class="brand-footer" data-site-footer="true">/, lang);
    assert.match(html, /<p class="foot-credit">/, lang);
    assert.doesNotMatch(html, /foot-in|foot\.home2|foot\.credit"/, lang);

    // the three numbered cards carry the notes only — no code inside a narrow column
    const cards = [...html.matchAll(/<section class="guide-card">([\s\S]*?)<\/section>/g)].map(([, card]) => card);
    assert.equal(cards.length, 3, lang);
    for (const card of cards) assert.doesNotMatch(card, /<pre\b|code-panel|data-copy-code/, lang);

    // one full-width panel under the cards: three tabs, three sheets, one copy button
    const panel = html.match(/<div class="fxp-engines">([\s\S]*?)<\/div>\s+<\/section>/)?.[1];
    assert.ok(panel, lang);
    assert.ok(panel.indexOf('class="code-panel engine-tabs"') > panel.lastIndexOf("</section>"), `${lang}: the panel follows the cards`);
    assert.equal((html.match(/class="code-panel engine-tabs" data-engine-tabs/g) ?? []).length, 1, lang);
    assert.equal((html.match(/data-copy-code/g) ?? []).length, 1, lang);
    const tabs = [...html.matchAll(/<button class="engine-tab" type="button" role="tab" id="fxp-tab-(\w+)" aria-controls="fxp-code-\w+" aria-selected="(true|false)" tabindex="(-?\d)">([^<]+)<\/button>/g)]
      .map(([, id, selected, tabIndex, label]) => ({ id, selected: selected === "true", tabIndex: Number(tabIndex), label }));
    assert.deepEqual(tabs, [
      { id: "godot", selected: true, tabIndex: 0, label: dictionaries[lang]["gf"].godotTab },
      { id: "phaser", selected: false, tabIndex: -1, label: dictionaries[lang]["gf"].phaserTab },
      { id: "unity", selected: false, tabIndex: -1, label: dictionaries[lang]["gf"].unityTab },
    ]);
    const sheets = [...html.matchAll(/<pre tabindex="0" role="tabpanel" id="fxp-code-(\w+)" aria-labelledby="fxp-tab-\w+" data-engine="[^"]+"( data-off)?>/g)]
      .map(([, id, off]) => ({ id, off: Boolean(off) }));
    assert.deepEqual(sheets, [{ id: "godot", off: false }, { id: "phaser", off: true }, { id: "unity", off: true }]);
    // Godot opens by default; every sheet still holds its full snippet
    assert.match(html, /<code class="language-gdscript"># pixjuice-fire-fireball\.tres: SpriteFrames with 36 AtlasTexture frames of 136x56, 30 fps, loop true\nvar anim := AnimatedSprite2D\.new\(\)/, lang);
    assert.match(html, /<code class="language-javascript">\/\/ preload\(\): keep both files together/, lang);
    assert.match(html, /<code class="language-csharp">\/\/ Sprite Editor &gt; Grid By Cell Size: 136 x 56/, lang);
    // without JavaScript every sheet stays readable under the tabs
    assert.match(html, /<noscript><style>\.engine-panels\{display:block\}\.engine-panels>pre\[data-off\]\{visibility:visible\}/, lang);
  }
});
