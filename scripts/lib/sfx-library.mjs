import { studio, tuneLabel } from "./sfx-studio.mjs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { strToU8, zipSync } from "fflate";
import { sfxCopy, soundCategories, soundName } from "../../src/data/sfx-copy.mjs";
import { fileSize } from "./prop-cards.mjs";
import { escapeHtml as esc } from "./site-copy.mjs";
import { renderAssetGuideBody } from "./asset-guides.mjs";

export const sfxRoot = "/free-assets/sounds/";
export const sfxCategoryPaths = soundCategories.map(cat => `free-assets/sounds/${cat}/`);
export const sfxPath = "free-assets/sounds/";
export const readSfxLibrary = async () => JSON.parse(await readFile("public/sfx-library/manifest.json", "utf8"));
const licensePath = "/audio-scenes/licenses/CC0-1.0-legalcode.txt";
const formats = ["wav", "ogg", "m4a"];
const categoryName = (lang, cat) => sfxCopy[lang].categories[soundCategories.indexOf(cat)];
export const numberText = (lang, copy, count) => copy.replace("{count}", new Intl.NumberFormat(lang).format(count));

export function sfxCategoryGuide(lang, cat, guide) {
  const heading = categoryName(lang, cat);
  return {
    ...guide, heading,
    title: `${heading} · ${sfxCopy[lang].categoryTitle} | PixelArtVFX`,
    description: sfxCopy[lang].categoryIntro.replace("{category}", heading),
  };
}

export async function buildSfxDownloads(outDir, library) {
  await mkdir(join(outDir, "sfx-library/packs"), { recursive: true });
  const license = await readFile(join("public", licensePath));
  const downloads = new Map();
  for (const cat of ["all", ...soundCategories]) {
    const items = cat === "all" ? library.items : library.items.filter(item => item.cat === cat);
    const entries = {
      "LICENSE.txt": license,
      "README.txt": strToU8([
        "PixelArtVFX CC0 game sound effects",
        "https://pixelartvfx.com/free-assets/sounds/",
        "",
        `Pack: ${cat} · ${items.filter(item => item.id === item.theme).length} themes · ${items.length} clips`,
        "Original deterministic DSP synthesis. Dedicated to the public domain under CC0 1.0 Universal.",
        "PCM WAV masters are 44.1 kHz / 16-bit. OGG is Vorbis q5. M4A is AAC 128 kb/s.",
        "Use one delivery format per event, except when supplying browser format fallbacks.",
        "Files ending in _01, _02, and _03 are alternate takes for randomized playback.",
        "",
        "Godot 4: Import WAV. For loop WAVs, choose Import > Edit > Loop Mode > Forward.",
        "Use the WAV smpl points if the importer has not picked them up automatically. End points are inclusive here:",
        ...items.filter(item => item.loop).map(item => `  ${item.id}: frames ${item.loopPoints.join("–")}`),
        "Use AudioStreamPlayer2D / 3D for positional mono clips.",
        "",
        "Unity: Import WAV, choose Decompress On Load under Load Type for short cues, and trigger from an AudioSource.",
        "For continuous playback, use AudioSource.loop with a clip trimmed to the embedded WAV loop points if needed.",
        "",
        "Phaser 3: Serve both web formats. For an event, set the paths in preload():",
        ...items.slice(0, 1).map(item => `  this.load.audio('${item.id}', ['OGG/${item.id}.ogg', 'M4A/${item.id}.m4a']);`),
        "Play from create() or a user gesture with this.sound.play(key, { loop: true }) for loops.",
        "",
      ].join("\n")),
    };
    for (const clip of items) for (const format of formats) {
      const name = basename(clip.files[format].url);
      entries[`${format.toUpperCase()}/${name}`] = await readFile(join("public", clip.files[format].url));
    }
    const zip = zipSync(entries, { mtime: new Date(2026, 0, 1), level: 6 });
    if (zip.length >= 15_000_000) throw Error(`SFX archive exceeds 15 MB: ${cat}`);
    const href = `/sfx-library/packs/${cat}-sfx.zip`;
    await writeFile(join(outDir, href), zip);
    downloads.set(cat, { href, bytes: zip.length, items: items.length });
  }
  return downloads;
}

export function soundWave(peaks) {
  return `<span class="sfx-wave" data-sfx-wave aria-hidden="true">${peaks.map(peak =>
    `<i style="--peak:${peak}"></i>`).join("")}</span>`;
}

export function soundAudio(item, copy, statusClass = "sfx-audio-status") {
  return `<audio preload="none" data-ogg="${item.files.ogg.url}" data-m4a="${item.files.m4a.url}"></audio>
    <span class="${statusClass}" role="status" data-loading="${esc(copy.loading)}" data-error="${esc(copy.failed)}"></span>`;
}

export function soundPlay(name, copy) {
  return `<button type="button" class="sfx-play" data-sfx-play disabled aria-label="${esc(copy.play)} · ${esc(name)}" aria-pressed="false">
    <span aria-hidden="true"></span>
  </button>`;
}

const formatNumber = (lang, n, digits) => new Intl.NumberFormat(lang, {
  minimumFractionDigits: digits, maximumFractionDigits: digits,
}).format(n);
const duration = (lang, item) => `${formatNumber(lang, item.dur, 2)} s`;
const loudness = (lang, item) => `${formatNumber(lang, item.targetLufs, 0)} LUFS`;
const archiveLabel = (pack, lang) => `ZIP · ${fileSize(pack.bytes, lang)}`;
const downloads = (item, name) => ["ogg", "wav"].map(format => `
  <a data-sfx-format="${format}" href="${item.files[format].url}" aria-label="${esc(name)} · ${format.toUpperCase()}" download>${format.toUpperCase()} ↓</a>
`).join("");
const loopButton = (name, copy) => `<button type="button" data-sfx-loop aria-label="${esc(copy.loop)} · ${esc(name)}" aria-pressed="false" disabled>${esc(copy.loop)}</button>`;

export function renderSfxPair(item, lang) {
  const copy = sfxCopy[lang];
  const name = soundName(lang, item.theme);
  const prefix = lang === "en" ? "" : `/${lang}`;
  return `<article class="sfx-pair" data-sfx-player="${item.id}">
    ${soundPlay(name, copy)}
    <a class="sfx-pair-name" href="${prefix}${sfxRoot}${item.cat}/#${item.id}">${esc(name)}</a>
    <div class="sfx-actions">${item.loop ? loopButton(name, copy) : ""}${downloads(item, name)}</div>
    ${soundAudio(item, copy)}
  </article>`;
}

function variantSelector(items, lang, copy) {
  if (items.length === 1) return "";
  return `<label class="sfx-variant">${esc(copy.variant)} <select data-sfx-variant disabled>
    ${items.map((item, index) => `<option value="${item.id}" data-clip="${esc(JSON.stringify({
      ogg: item.files.ogg.url, wav: item.files.wav.url, m4a: item.files.m4a.url,
      duration: duration(lang, item), peaks: item.peaks,
    }))}">${index ? String(index).padStart(2, "0") : esc(copy.original)}</option>`).join("")}
  </select></label>`;
}

function soundCard(item, variants, lang, pack) {
  const copy = sfxCopy[lang];
  const name = soundName(lang, item.theme);
  const category = categoryName(lang, item.cat);
  const style = copy.styles[item.style === "retro" ? 1 : 2];
  const tags = [name, soundName("en", item.theme), category, style, ...item.tags];
  return `<article class="sfx-card" id="${item.id}" data-sfx-card data-sfx-player="${item.id}"
      data-category="${item.cat}" data-style="${item.style}" data-search="${esc(tags.join(" "))}">
    <header class="sfx-card-head">
      <h3>${esc(name)}</h3>
      <div class="sfx-meta"><span>${esc(category)}</span> <span>${esc(style)}</span></div>
    </header>
    <div class="sfx-preview">
      ${soundPlay(name, copy)}${soundWave(item.peaks)}
      <button type="button" class="studio-open" data-tune disabled aria-haspopup="dialog">${tuneLabel(lang)}</button>
    </div>
    <div class="sfx-specs"><span data-sfx-duration>${duration(lang, item)}</span><span>${loudness(lang, item)}</span>
      ${variantSelector(variants, lang, copy)}${item.loop ? loopButton(name, copy) : ""}</div>
    <div class="sfx-actions">
      ${downloads(item, name)}
      <a class="sfx-card-pack" href="${pack.href}" aria-label="${esc(category)} · ${archiveLabel(pack, lang)}" download>${archiveLabel(pack, lang)} ↓</a>
    </div>
    ${soundAudio(item, copy)}
  </article>`;
}

export function renderSfxPackShelf(lang, packs) {
  return `<div class="sfx-pack-grid">${soundCategories.map(cat => {
    const pack = packs.get(cat);
    const name = esc(categoryName(lang, cat));
    return `<article class="sfx-pack" data-sfx-pack="${cat}">
      <a class="sfx-pack-name" href="${sfxRoot}${cat}/">${name}</a>
      <a href="${pack.href}" aria-label="${name} · ${archiveLabel(pack, lang)}" download>${archiveLabel(pack, lang)} ↓</a>
    </article>`;
  }).join("")}</div>`;
}

export function renderSfxLibrary({ lang, guide, library, packs, category, assetLabel, soundsLabel }) {
  const copy = sfxCopy[lang];
  const items = library.items.filter(item => !category || item.cat === category);
  const themes = items.filter(item => item.id === item.theme);
  const pack = packs.get(category || "all");
  const chips = (ids, labels, name) => `<div class="sfx-chips" role="group" aria-label="${esc(name)}">${ids.map((id, i) =>
    `<button type="button" data-sfx-filter="${id}" aria-pressed="${i === 0}" disabled>${esc(labels[i])}</button>`).join("")}</div>`;
  const categoryLinks = category ? `<a href="${sfxRoot}">${esc(soundsLabel)}</a><span aria-hidden="true">/</span>` : "";
  return `<nav class="asset-breadcrumb" aria-label="${esc(assetLabel)}">
    <a href="/free-assets/">${esc(assetLabel)}</a><span aria-hidden="true">/</span>${categoryLinks}
    <span aria-current="page">${esc(category ? guide.heading : soundsLabel)}</span>
  </nav>
  <section class="sfx-hero">
    <div><a class="sfx-trust" href="${licensePath}">${esc(copy.trust)}</a>
      <h1>${esc(category ? `${guide.heading} · ${copy.categoryTitle}` : guide.heading)}</h1>
      <p class="catalog-intro">${esc(copy.intro)}</p>
      <div class="studio-shortcuts">
        <button type="button" class="studio-open" data-demo aria-haspopup="dialog" disabled>▶ ${tuneLabel(lang)} · ${esc(soundName(lang, themes[0].id))}</button>
        <a href="#sfx-heading">${esc(copy.heading)} ↓</a>
      </div></div>
    <a class="sfx-bundle" href="${pack.href}" download>
      <strong>${esc(category ? guide.heading : numberText(lang, copy.bundle, library.themes))} <span aria-hidden="true">↓</span></strong>
      <span>${archiveLabel(pack, lang)} · ${esc(numberText(lang, copy.files, pack.items))}</span>
    </a>
  </section>
  ${studio(lang, themes[0].id)}
  <section class="sfx-pack-section" aria-labelledby="sfx-packs-heading">
    <h2 id="sfx-packs-heading">${esc(copy.packs)}</h2>${renderSfxPackShelf(lang, packs)}
  </section>
  <section class="sfx-library" data-sfx-library aria-labelledby="sfx-heading">
    <header class="sfx-browser-head"><h2 id="sfx-heading">${esc(copy.heading)}</h2>
      <p data-sfx-count data-template="${esc(copy.shown)}" role="status">${esc(numberText(lang, copy.shown, themes.length))}</p></header>
    <div class="sfx-filters">
      ${category ? "" : chips(["all", ...soundCategories], [copy.all, ...copy.categories], copy.packs)}
      <div class="sfx-style-search">${chips(["any-style", "retro", "hybrid"], copy.styles, copy.styles[0])}
        <label class="sfx-search"><span>${esc(copy.search)}</span>
          <input type="search" data-sfx-search placeholder="${esc(copy.example)}" disabled>
        </label></div>
    </div>
    <p class="sfx-empty" data-sfx-empty hidden>${esc(copy.empty)}</p>
    <div class="sfx-grid">${themes.map(item => soundCard(item, items.filter(variant => variant.theme === item.id), lang, packs.get(item.cat))).join("")}</div>
  </section>`;
}

export function renderSfxPage(html, { lang, guide, library, packs, category, t }) {
  return html.replace("data-sfx-content></div>", () => `data-sfx-content>${renderSfxLibrary({
    lang, guide, library, packs, category, assetLabel: t("nav.assets"), soundsLabel: t("nav.sounds"),
  })}</div>`)
    .replace("data-asset-guide></article>", () => renderAssetGuideBody(guide, esc, lang, sfxCopy[lang].tools))
    .replace("data-asset-intro></div>", () => `data-asset-intro>
      <a class="catalog-cta" href="/audio-scenes/">${esc(t("nav.audioScenes"))} →</a>
    </div>`);
}
