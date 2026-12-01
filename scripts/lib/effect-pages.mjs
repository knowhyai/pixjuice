// Effect landing pages — /effects/<slug>/ (English) and /zh/effects/<slug>/ (简体中文), one per effect.
// A single static HTML file per effect and language, built from the effect's real metadata
// (scripts/gen-effect-pages.mjs). Everything a crawler needs is in the markup: one h1, the frame
// facts, the preview still, the editor CTA with quick looks, engine notes, license, FAQ, related
// links and JSON-LD. Pure data + string building, shared by the build script and the tests.
//
// Strings come from the site dictionaries (group "fxp", see src/lib/locales/en.ts / zh.ts) through
// the `t(key, vars)` the caller passes in, so the pages and the browser UI share one wording.

import { categories } from "pixelfx/fx/categories";
import { PAL, actTiming } from "pixelfx";

/** The two editions of every landing page. hreflang names exactly these (plus x-default → en). */
export const LANDING_LANGS = ["en", "zh"];
const DEFAULT_META = { fps: 30, bg: "dark", loop: false, duration: 1, tags: [], options: {} };

const esc = (s) => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const escAttr = (s) => esc(s).replaceAll('"', "&quot;");
/** 1.2 (not 1.20), 0.5 (not .5), 2 (not 2.00). */
const num = (v) => {
  const s = Number(v).toFixed(2);
  return s.replace(/\.?0+$/, "") || "0";
};

/** /effects/<slug>/ uses the effect's own name; slugs are unique across categories (checked at build). */
export function effectSlug(id) {
  return id.split("/")[1];
}

export const landingPath = (id, lang = "en") => `${lang === "en" ? "" : `/${lang}`}/effects/${effectSlug(id)}/`;

/** The editor's R3 look link: ?fx=<id> plus an optional preset ramp. */
export function editorPath(id, lang = "en", look = null) {
  const params = new URLSearchParams({ fx: id });
  if (look?.pal) params.set("pal", look.pal);
  return `${lang === "en" ? "" : `/${lang}`}/editor/?${params}`;
}

/** The shared, tightly packed row-major grid (same as src/lib/sheet-layout.ts). */
export function sheetLayout(w, h, n) {
  const cols = Math.min(n, Math.max(1, Math.ceil(Math.sqrt((n * h) / w))));
  const rows = Math.ceil(n / cols);
  return { cols, rows, width: cols * w, height: rows * h };
}

export const isScreen = (meta) => meta.size[0] >= 320 && Math.abs(meta.size[0] / meta.size[1] - 16 / 9) < 0.05;
export const frameCount = (meta) => Math.max(1, Math.round(meta.duration * meta.fps) + (meta.loop ? 0 : 1));

export const CATEGORY_IDS = new Set(categories.map((c) => c.id));

/** Everything the page states about an effect, derived from its module — no hand-written numbers. */
export function effectFacts(entry) {
  const meta = { ...DEFAULT_META, ...entry.meta };
  const [w, h] = meta.size, fps = meta.fps;
  const n = frameCount(meta);
  const grid = sheetLayout(w, h, n);
  const palette = Array.isArray(meta.options?.palette) && meta.options.palette.length ? [...meta.options.palette] : null;
  const act = !!entry.mod.act;
  return {
    id: entry.id,
    slug: effectSlug(entry.id),
    cat: entry.id.split("/")[0],
    name: meta.name,
    desc: meta.desc ?? "",
    tags: [...(meta.tags ?? [])],
    w, h, n, fps,
    duration: meta.duration,
    loop: !!meta.loop,
    screen: isScreen(meta),
    grid,
    unusedCells: grid.cols * grid.rows - n,
    pivot: meta.origin,
    backdrop: meta.bg ?? "dark",
    palette,
    // moves chain their own ramped effects, so the palette dial cannot recolor them (the batch export says so too);
    // every other effect — the 61 status-style acts included — recolors
    recolorable: entry.id.split("/")[0] !== "moves",
    maxTextureSize: 2 ** Math.ceil(Math.log2(Math.max(32, grid.width, grid.height))),
    unityPivot: { x: meta.origin[0] / w, y: 1 - meta.origin[1] / h },
    timing: act ? actTiming(entry.mod) : null,
  };
}

/** The effects a move chains, read from its source: the `fx:` cues inside chain([…]) by import name. */
export function chainedParts(source, cat) {
  const imports = new Map();
  for (const [, name, c, file] of source.matchAll(/import \* as (\w+) from "\.\.\/([a-z-]+)\/([a-z0-9-]+)\.js"/g))
    imports.set(name, `${c}/${file}`);
  for (const [, name, file] of source.matchAll(/import \* as (\w+) from "\.\/([a-z0-9-]+)\.js"/g)) imports.set(name, `${cat}/${file}`);
  const cues = /chain\(\[([\s\S]*?)\]\)/.exec(source)?.[1] ?? "";
  const ids = [];
  for (const [, name] of cues.matchAll(/\bfx:\s*(\w+)/g)) {
    const id = imports.get(name);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

const LOOK_CANDIDATES = ["ice", "poison", "holy", "shadow", "neon", "lava", "electric", "arcane", "candy"];
const sameRamp = (a, b) =>
  Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((c, i) => c.toLowerCase() === b[i].toLowerCase());

/** Up to five preset ramps that visibly differ from the effect's own (the quick-look links). */
export function lookPresets(facts, limit = 5) {
  return LOOK_CANDIDATES.filter((key) => PAL[key] && !sameRamp(PAL[key], facts.palette)).slice(0, limit);
}

/** Related links: same category first, loops with loops, then the rest — in gallery order. All real pages. */
export function relatedEffects(facts, allFacts, limit = 6) {
  const order = new Map(allFacts.map((f, i) => [f.id, i]));
  const rank = (f) => (f.cat === facts.cat ? 0 : 2) + (f.loop === facts.loop ? 0 : 1);
  return allFacts
    .filter((f) => f.id !== facts.id)
    .sort((a, b) => rank(a) - rank(b) || order.get(a.id) - order.get(b.id))
    .slice(0, limit);
}

export const TOOL_LINKS = [
  ["/image-to-pixel-art/", "nav.pixel"],
  ["/normal-map/", "nav.normal"],
  ["/pixel-art-upscaler/", "nav.upscale"],
  ["/sprite-sheet/", "nav.sheet"],
  ["/editor/", "nav.editor"],
  ["/templates/", "nav.templates"],
  ["/free-assets/", "nav.assets"],
  ["/free-resources/", "fr.h1"],
];
const LANG_NAMES = { en: "English", zh: "简体中文", ja: "日本語", ko: "한국어", es: "Español" };

/**
 * The page as data, with every string resolved for `lang`.
 * ctx: { t(key, vars), fxName(fx), fxDesc(fx), site, facts (every effect), chained (ids), imageSize(slug), knowhyFooter }
 */
export function buildModel(entry, lang, ctx) {
  const f = effectFacts(entry);
  const tr = (key, vars) => String(ctx.t(key, vars)).trim();
  const site = ctx.site;
  const prefix = lang === "en" ? "" : `/${lang}`;
  const name = ctx.fxName(entry);
  const catName = tr(`cat.${f.cat}`);
  const catAdj = tr(`fxp.catAdj.${f.cat}`);
  const typeLoop = tr("fxp.typeLoop"), typeOnce = tr("fxp.typeOnce");
  const type = f.loop ? typeLoop : typeOnce;
  const size = ctx.imageSize(f.slug);
  const v = {
    name, cat: catName, catAdj, type,
    w: f.w, h: f.h, n: f.n, fps: f.fps, d: num(f.duration), stops: f.palette?.length ?? 0,
    cols: f.grid.cols, rows: f.grid.rows, sw: f.grid.width, sh: f.grid.height, unused: f.unusedCells,
    bg: tr(`bg.${f.backdrop}`),
  };
  const all = ctx.facts;
  const chainedFacts = (ctx.chained ?? []).map((id) => all.find((x) => x.id === id)).filter(Boolean);
  const related = relatedEffects(f, all);
  const catCount = all.filter((x) => x.cat === f.cat).length;
  const { timing } = f;
  const freeze = timing?.hits.find((h) => h.freeze > 0);

  const durationPhrase = f.loop ? tr("fxp.durationLoop", { d: v.d }) : tr("fxp.durationOnce", { d: v.d });
  const specs = [
    [tr("fxp.specFrame"), tr("fxp.frameValue", { w: f.w, h: f.h })],
    [tr("fxp.specFrames"), String(f.n)],
    [tr("fxp.specFps"), tr("fxp.fpsValue", { fps: f.fps, ms: Math.round(1000 / f.fps) })],
    [tr("fxp.specDuration"), durationPhrase],
    [tr("fxp.specType"), type],
    [tr("fxp.specSheet"), tr("fxp.sheetValue", { sw: v.sw, sh: v.sh })],
    [tr("fxp.specGrid"), tr("fxp.gridValue", { cols: v.cols, rows: v.rows, w: f.w, h: f.h })],
    [tr("fxp.specUnused"), f.unusedCells ? tr("fxp.unusedValue", { n: f.unusedCells }) : tr("fxp.unusedNone")],
    [tr("fxp.specPivot"), tr("fxp.pivotValue", { x: f.pivot[0], y: f.pivot[1] })],
    [tr("fxp.specCategory"), catName],
  ];
  if (timing) {
    const parts = [];
    if (timing.windup > 0) parts.push(tr("fxp.actWindup", { s: num(timing.windup) }));
    if (freeze) parts.push(tr("fxp.actFreeze", { ms: Math.round(freeze.freeze * 1000) }));
    else if (timing.hits.length) parts.push(tr("fxp.actFreezes", { n: timing.hits.length }));
    if (timing.recovery > 0.02) parts.push(tr("fxp.actRecovery", { s: num(timing.recovery) }));
    if (parts.length) specs.push([tr("fxp.specAct"), parts.join(" · ")]);
  }

  const base = `pixjuice-${f.id.split("/").join("-")}`;
  const last = String(f.n - 1).padStart(4, "0");
  const godotLoop = f.loop ? tr("fxp.godotLoop") : tr("fxp.godotOnce", { d: v.d });
  const gdscript = [
    `# ${base}.tres: SpriteFrames with ${f.n} AtlasTexture frames of ${f.w}x${f.h}, ${f.fps} fps, loop ${f.loop}`,
    "var anim := AnimatedSprite2D.new()",
    `anim.sprite_frames = preload("res://fx/${f.slug}/${base}.tres")`,
    "anim.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST",
    "add_child(anim)",
    'anim.play("default")',
    ...(f.loop ? [] : ["await anim.animation_finished"]),
  ].join("\n");
  const phaser = [
    "// preload(): keep both files together",
    `this.load.atlas("${f.slug}", "${base}.png", "${base}.phaser.json");`,
    "// create(): the atlas names its frames frame_0000 … frame_" + last,
    "this.anims.create({",
    `  key: "${f.slug}",`,
    `  frames: this.anims.generateFrameNames("${f.slug}", { prefix: "frame_", start: 0, end: ${f.n - 1}, zeroPad: 4 }),`,
    `  frameRate: ${f.fps},`,
    `  repeat: ${f.loop ? -1 : 0},`,
    "});",
    `this.add.sprite(x, y, "${f.slug}", 0).play("${f.slug}");`,
  ].join("\n");
  const unity = [
    `// Sprite Editor > Grid By Cell Size: ${f.w} x ${f.h}  (${v.cols} columns x ${v.rows} rows)`,
    `// Keep sprites frame_0000 ... frame_${last}${f.unusedCells ? `  (${f.unusedCells} empty cells at the end are padding)` : ""}`,
    `// Pivot: ${f.unityPivot.x.toFixed(3)}, ${f.unityPivot.y.toFixed(3)}  (normalized, bottom-left origin)`,
    `// Filter Mode: Point   Compression: None   Max Size: ${f.maxTextureSize}   Mesh: Full Rect`,
  ].join("\n");

  const faq = [
    [tr("fxp.faqFramesQ", v), tr("fxp.faqFramesA", { ...v, durationPhrase })],
    f.loop ? [tr("fxp.faqLoopQ", v), tr("fxp.faqLoopA", { ...v, cat: catAdj })] : [tr("fxp.faqOnceQ", v), tr("fxp.faqOnceA", v)],
    [tr("fxp.faqCommercialQ", v), tr("fxp.faqCommercialA", v)],
    [
      tr("fxp.faqRecolorQ", v),
      f.recolorable
        ? tr("fxp.faqRecolorA", v)
        : tr("fxp.faqRecolorMoveA", { ...v, n: chainedFacts.length, parts: chainedFacts.map((c) => ctx.fxName(c)).join(", ") }),
    ],
    [tr("fxp.faqExportQ", v), tr("fxp.faqExportA", v)],
  ];
  if (f.screen)
    faq.push([
      tr("fxp.faqScreenQ", v),
      tr("fxp.faqScreenA", { ...v, screenUse: tr(f.cat === "transitions" ? "fxp.screenUseTransition" : "fxp.screenUseOverlay") }),
    ]);

  return {
    lang, site, prefix, facts: f, specs, faq, related, chained: chainedFacts, catCount,
    cat: catName,
    url: `${site}${landingPath(f.id, lang)}`,
    editor: editorPath(f.id, lang),
    image: { url: `${site}/previews/fx/${f.slug}.png`, width: size.width, height: size.height },
    title: tr("fxp.title", { name, cat: catAdj }),
    description: tr("fxp.metaDesc", { name, w: f.w, h: f.h, n: f.n, fps: f.fps, type, cat: catAdj }),
    h1: tr("fxp.h1", { name }),
    lede: tr("fxp.lede", { desc: ctx.fxDesc(entry) || f.desc }),
    previewAlt: tr("fxp.previewAlt", { name, w: f.w, h: f.h, bg: v.bg }),
    previewCaption: tr("fxp.previewCaption", v),
    liveCaption: tr("fxp.liveCaption", v),
    stageAria: tr("fxp.stageAria", v),
    crumbsAria: tr("fxp.crumbsAria"),
    crumbs: [tr("nav.home"), tr("nav.effects")],
    cta: tr("fxp.cta"),
    ctaText: tr("fxp.ctaText"),
    // a move keeps its own colors, so it offers no quick looks (the FAQ and "built from" say why)
    looks: f.recolorable
      ? [
          { href: editorPath(f.id, lang), label: tr("fxp.lookDefault"), ramp: f.palette },
          ...lookPresets(f).map((key) => ({
            href: editorPath(f.id, lang, { pal: key }),
            label: tr(`pal.${key === "poison" ? "toxic" : key}`),
            ramp: PAL[key],
          })),
        ]
      : [],
    looksTitle: tr("fxp.looksTitle"),
    specTitle: tr("fxp.specTitle"),
    specPalette: tr("fxp.specPalette"),
    specNoPalette: tr("fxp.specNoPalette"),
    rampAria: tr("fxp.rampAria", v),
    tagsLabel: tr("fxp.tagsLabel"),
    engine: {
      title: tr("fxp.engineTitle", { name }),
      intro: tr("fxp.engineIntro", { ...v, fw: f.w, fh: f.h }),
      godot: { title: tr("fxp.godotTitle"), text: tr("fxp.godotText", { ...v, loop: tr(f.loop ? "fxp.loopOn" : "fxp.loopOff") }), note: godotLoop, code: gdscript, lang: "gdscript" },
      phaser: { title: tr("fxp.phaserTitle"), text: tr("fxp.phaserText", v), code: phaser, lang: "javascript" },
      unity: { title: tr("fxp.unityTitle"), text: tr("fxp.unityText", v), code: unity, lang: "csharp" },
    },
    license: { title: tr("fxp.licenseTitle"), text: tr("fxp.licenseText", { name }), file: `${site}/licenses/pixelfx-LICENSE.txt`, fileLabel: tr("fxp.licenseFile") },
    faqTitle: tr("fxp.faqTitle"),
    relatedTitle: tr("fxp.relatedTitle", { cat: catAdj }),
    relatedAll: { href: `${prefix}/effects/#${f.cat}`, label: tr("fxp.relatedAll", { count: catCount, cat: catAdj }) },
    chainedTitle: tr("fxp.chainedTitle"),
    chainedText: tr("fxp.chainedText", { name, n: chainedFacts.length }),
    batch: { href: `${prefix}/effects/#batch`, text: tr("fxp.batchText"), link: tr("fxp.batchLink") },
    backLibrary: tr("fxp.backLibrary"),
    typeLoop, typeOnce, frameWord: tr("fxp.frameWord"),
    entryName: (x) => ctx.fxName(x),
    header: renderHeader(lang, ctx.t),
    footer: renderFooter(lang, ctx.t, ctx.knowhyFooter?.(lang)),
  };
}

const MARK = `<svg class="mark" viewBox="0 0 16 16" shape-rendering="crispEdges" role="img" aria-hidden="true">
          <rect width="16" height="16" fill="#0b0a10"/>
          <rect x="7" y="1" width="2" height="2" fill="#ff4d6d"/>
          <rect x="6" y="3" width="4" height="2" fill="#ff4d6d"/>
          <rect x="5" y="5" width="6" height="1" fill="#ff4d6d"/>
          <rect x="4" y="6" width="8" height="3" fill="#ff4d6d"/>
          <rect x="5" y="9" width="6" height="1" fill="#d63a58"/>
          <rect x="6" y="10" width="4" height="1" fill="#d63a58"/>
          <rect x="7" y="11" width="2" height="1" fill="#d63a58"/>
          <rect x="6" y="5" width="2" height="2" fill="#ffd9e0"/>
          <rect x="12" y="2" width="2" height="2" fill="#4cd7ff"/>
          <rect x="11" y="1" width="1" height="1" fill="#4cd7ff"/>
          <rect x="14" y="4" width="1" height="1" fill="#4cd7ff"/>
        </svg>`;

/** The site header as static HTML (the same links as /effects/), so no-JS visitors can navigate. */
export function renderHeader(lang, t) {
  const p = lang === "en" ? "" : `/${lang}`;
  const tr = (key) => esc(String(t(key)).trim());
  return `  <header class="head">
    <div class="head-in">
      <a class="brand" href="${p}/" aria-label="PixJuice home">${MARK}
        <div>
          <span class="brand-name">Pix<em>Juice</em></span>
          <p class="sub">${tr("nav.tagline")}</p>
        </div>
      </a>
      <nav class="nav" aria-label="Main">
        <a href="${p}/">${tr("nav.home")}</a>
        <a href="${p}/effects/" class="cur" aria-current="page">${tr("nav.effects")}</a>
        <a href="${p}/feel/">${tr("nav.feel")}</a>
        <select id="lang" class="lang" aria-label="${tr("lang.aria")}">
${["en", "zh", "ja", "ko", "es"].map((l) => `          <option value="${l}"${l === lang ? " selected" : ""}>${LANG_NAMES[l]}</option>`).join("\n")}
        </select>
        <details class="tools">
          <summary>${tr("nav.tools")}</summary>
          <div class="tools-menu">
${TOOL_LINKS.map(([href, key]) => `            <a href="${p}${href}">${tr(key)}</a>`).join("\n")}
          </div>
        </details>
        <a href="${p}/credits/">${tr("nav.credits")}</a>
      </nav>
    </div>
  </header>`;
}

/** The site footer: the pixelfx credit, the credits link and the localized KNOWHY block. */
export function renderFooter(lang, t, knowhyFooter = "") {
  const p = lang === "en" ? "" : `/${lang}`;
  // the dictionary's rich strings hold root-relative links; prefix them for non-English pages
  const rich = (key) => String(t(key)).trim().replaceAll('href="/', `href="${p}/`);
  return `  <footer>
    <div class="foot-in">
      <span>${rich("foot.credit")}</span>
      <span>${rich("foot.home2")}</span>
    </div>
    ${knowhyFooter}
  </footer>`;
}

const card = (m, f) => `        <li><a class="fxp-card" href="${m.prefix}/effects/${f.slug}/">
          <img src="/previews/fx/${f.slug}.png" alt="" width="${m.image.width}" height="${m.image.height}" loading="lazy" decoding="async">
          <b>${esc(m.entryName(f))}</b>
          <small>${f.w} × ${f.h} · ${f.n} ${m.frameWord} · ${f.loop ? m.typeLoop : m.typeOnce}</small>
        </a></li>`;

/** The whole document. assetTags: the built <script>/<link> tags of the page module (progressive enhancement). */
export function renderPage(m, assetTags = "") {
  const f = m.facts;
  const alternate = (lang) =>
    `<link rel="alternate" hreflang="${lang}" href="${m.site}${landingPath(f.id, lang === "x-default" ? "en" : lang)}">`;
  const name = m.entryName(f);
  const jsonld = [
    {
      "@context": "https://schema.org",
      "@type": "CreativeWork",
      name,
      headline: m.h1,
      description: m.description,
      url: m.url,
      image: { "@type": "ImageObject", contentUrl: m.image.url, width: m.image.width, height: m.image.height },
      license: m.license.file,
      isAccessibleForFree: true,
      inLanguage: m.lang,
      keywords: f.tags.join(", "),
      genre: m.cat,
      contentType: "Pixel art game effect sprite sheet",
      width: { "@type": "QuantitativeValue", value: f.w, unitText: "px" },
      height: { "@type": "QuantitativeValue", value: f.h, unitText: "px" },
      author: [{ "@type": "Person", name: "Patch" }, { "@type": "Person", name: "Hugo Duprez" }],
      publisher: { "@type": "Organization", name: "KNOWHY", url: "https://knowhy.net" },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "PixJuice", item: `${m.site}${m.prefix}/` },
        { "@type": "ListItem", position: 2, name: m.crumbs[1], item: `${m.site}${m.prefix}/effects/` },
        { "@type": "ListItem", position: 3, name: m.cat, item: `${m.site}${m.prefix}/effects/#${f.cat}` },
        { "@type": "ListItem", position: 4, name, item: m.url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      inLanguage: m.lang,
      mainEntity: m.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
  ];
  const ld = JSON.stringify(jsonld).replaceAll("<", "\\u003c");

  return `<!doctype html>
<html lang="${m.lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(m.title)}</title>
  <meta name="description" content="${escAttr(m.description)}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="canonical" href="${m.url}">
${LANDING_LANGS.map(alternate).join("\n")}
${alternate("x-default")}
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="PixJuice">
  <meta property="og:locale" content="${m.lang === "zh" ? "zh_CN" : "en_US"}">
  <meta property="og:title" content="${escAttr(m.title)}">
  <meta property="og:description" content="${escAttr(m.description)}">
  <meta property="og:url" content="${m.url}">
  <meta property="og:image" content="${m.image.url}">
  <meta property="og:image:width" content="${m.image.width}">
  <meta property="og:image:height" content="${m.image.height}">
  <meta property="og:image:alt" content="${escAttr(m.previewAlt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escAttr(m.title)}">
  <meta name="twitter:description" content="${escAttr(m.description)}">
  <meta name="twitter:image" content="${m.image.url}">
  <meta name="twitter:image:alt" content="${escAttr(m.previewAlt)}">
  <meta name="theme-color" content="#0b0a10">
${assetTags}
  <script type="application/ld+json">${ld}</script>
</head>
<body class="fxp-page" data-fx="${escAttr(f.id)}">
${m.header}
  <main class="fxp">
    <nav class="fxp-crumbs" aria-label="${escAttr(m.crumbsAria)}">
      <ol>
        <li><a href="${m.prefix}/">${esc(m.crumbs[0])}</a></li>
        <li><a href="${m.prefix}/effects/">${esc(m.crumbs[1])}</a></li>
        <li><a href="${m.prefix}/effects/#${f.cat}">${esc(m.cat)}</a></li>
        <li aria-current="page">${esc(name)}</li>
      </ol>
    </nav>

    <header class="fxp-head">
      <h1>${esc(m.h1)}</h1>
      <p class="fxp-lede">${esc(m.lede)}</p>
    </header>

    <section class="fxp-hero" aria-label="${escAttr(m.stageAria)}">
      <figure class="fxp-stage">
        <img class="fxp-still" src="/previews/fx/${f.slug}.png" width="${m.image.width}" height="${m.image.height}" alt="${escAttr(m.previewAlt)}" decoding="async" fetchpriority="high">
        <figcaption class="fxp-caption">${esc(m.previewCaption)}</figcaption>
      </figure>
      <div class="fxp-side">
        <a class="btn primary fxp-cta" href="${m.editor}">${esc(m.cta)} →</a>
        <p class="fxp-cta-text">${esc(m.ctaText)}</p>
${m.looks.length ? `        <section class="fxp-looks" aria-label="${escAttr(m.looksTitle)}">
          <h2>${esc(m.looksTitle)}</h2>
          <p class="fxp-look-links">${m.looks.map((l) => `<a href="${escAttr(l.href)}">${esc(l.label)}</a>`).join(" · ")}</p>
        </section>
` : ""}        <section class="fxp-spec" aria-labelledby="fxp-spec-h">
          <h2 id="fxp-spec-h">${esc(m.specTitle)}</h2>
          <dl>
${m.specs.map(([k, val]) => `            <div><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`).join("\n")}
            <div class="fxp-wide"><dt>${esc(m.specPalette)}</dt><dd>${
              f.palette
                ? `<ul class="fxp-ramp" aria-label="${escAttr(m.rampAria)}">${f.palette.map((c) => `<li style="background:${escAttr(c)}"><span>${esc(c)}</span></li>`).join("")}</ul>`
                : esc(m.specNoPalette)
            }</dd></div>
          </dl>
          <p class="fxp-tags"><span class="fxp-tags-label">${esc(m.tagsLabel)}</span>${f.tags.map((tag) => `<span>${esc(tag)}</span>`).join("")}</p>
        </section>
      </div>
    </section>

    <section class="fxp-guide" id="engines">
      <h2>${esc(m.engine.title)}</h2>
      <p>${esc(m.engine.intro)}</p>
      <div class="fxp-engines">
${[m.engine.godot, m.engine.phaser, m.engine.unity]
  .map(
    (e) => `        <section class="fxp-engine">
          <h3>${esc(e.title)}</h3>
          <p>${e.text}</p>
          ${e.note ? `<p>${e.note}</p>` : ""}
          <pre><code class="language-${e.lang}">${esc(e.code)}</code></pre>
        </section>`,
  )
  .join("\n")}
      </div>
    </section>

    <section class="fxp-license">
      <h2>${esc(m.license.title)}</h2>
      <p>${m.license.text}</p>
      <p><a href="${m.license.file}">${esc(m.license.fileLabel)}</a></p>
    </section>

${
  m.chained.length
    ? `    <section class="fxp-related">
      <h2>${esc(m.chainedTitle)}</h2>
      <p>${esc(m.chainedText)}</p>
      <ul class="fxp-grid">
${m.chained.map((c) => card(m, c)).join("\n")}
      </ul>
    </section>
`
    : ""
}    <section class="fxp-related">
      <h2>${esc(m.relatedTitle)}</h2>
      <ul class="fxp-grid">
${m.related.map((r) => card(m, r)).join("\n")}
      </ul>
      <p class="fxp-more"><a href="${escAttr(m.relatedAll.href)}">${esc(m.relatedAll.label)}</a> · <a href="${escAttr(m.batch.href)}">${esc(m.batch.link)}</a></p>
    </section>

    <section class="home-faq fxp-faq" aria-labelledby="fxp-faq-h">
      <h2 id="fxp-faq-h">${esc(m.faqTitle)}</h2>
${m.faq.map(([q, a]) => `      <details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("\n")}
    </section>

    <p class="fxp-back"><a href="${m.prefix}/effects/#${f.cat}">${esc(m.backLibrary)}</a></p>
  </main>

${m.footer}
</body>
</html>
`;
}
