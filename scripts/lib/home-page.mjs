import { commercialStrip } from "./commercial.mjs";
import { guideChunks, renderGuideBento, renderFaqItems } from "./guide-cards.mjs";
import { renderPropShelf } from "./prop-cards.mjs";
import { shelfEffects } from "./home-media.mjs";
import { templateCatalog } from "../../src/data/assets-catalog.mjs";
import { numberText, soundAudio } from "./sfx-library.mjs";
import { sfxCopy } from "../../src/data/sfx-copy.mjs";
import { previewFor } from "../../src/data/hover-previews.mjs";
import { defaultEffect, heroEffects, heroPalettes, heroPoster, stageHeight, stageWidth } from "../../src/home-stage.mjs";

const guidePaths = {
  explosions: "/pixel-art-explosion-sprites/",
  godot: "/godot-pixel-art-vfx/",
  unity: "/unity-pixel-art-vfx/",
  phaser: "/phaser-pixel-art-vfx/",
};
const toolIcons = ["lucide/sparkles", "lucide/palette", "lucide/feather", "lucide/layers", "lucide/compass", "pixelarticons/shield", "pixelarticons/zap", "pixelarticons/gamepad"];

const homeSounds = ["punch", "confirm", "coin", "barrel-break"];

export function renderHome({ lang, copy, esc, translate, products, downloads, sfx, tools, faqHeading }) {
  const t = key => esc(translate(lang, key));
  const c = key => esc(copy[key]);
  const section = (id, title, intro, body, action = "") => `<section class="home-section" id="${id}" aria-labelledby="${id}-title">
    <div class="home-section-head"><div><h2 id="${id}-title">${title}</h2>${intro ? `<p>${intro}</p>` : ""}</div>${action}</div>
    ${body}
  </section>`;
  const link = (href, label, className = "home-section-link") => `<a class="${className}" href="${href}">${label}</a>`;
  const tileImage = (src, width = 640, height = 360) => `<img src="${src}" width="${width}" height="${height}" alt="" loading="lazy" decoding="async">`;
  // a tile with a hover preview marks its media box as the stage the canvas overlays (src/hover/)
  const tile = (href, title, desc, image, attrs = "", preview = null) => `<a class="home-tile" href="${href}"${attrs}${preview ? ` data-hover-preview="${preview}"` : ""}>
    <div class="home-tile-media"${preview ? " data-hover-stage" : ""}>${image}</div>
    <div class="home-tile-copy"><b>${title}</b>${desc ? `<p>${desc}</p>` : ""}<span aria-hidden="true">↗</span></div>
  </a>`;
  const paletteButtons = heroPalettes.map(([id, label, swatch]) => `<button type="button" disabled data-hero-pal="${id}" aria-pressed="${!id}">
    <span class="hero-swatch" aria-hidden="true" style="--swatch:${swatch}"></span>${t("r3." + label)}</button>`).join("");
  const effectButtons = Object.entries(heroEffects).map(([id, effect]) => `<button type="button" disabled data-hero-fx="${id}"
    aria-pressed="${id === defaultEffect}">${t("r3." + effect.label)}</button>`).join("");
  const initialEditor = `/editor/?fx=${defaultEffect}`;
  const hero = `<section class="home-hero">
    <div class="home-hero-copy">
      <h1>${c("heading")}</h1>
      <p class="home-hero-intro">${c("intro")}</p>
      <div class="home-hero-actions">
        <a class="home-action home-action-primary" href="${initialEditor}" data-hero-download>${c("download")}</a>
        ${link("/effects/", t("home.heroCtaFx"), "home-action")}
        <a class="home-section-link" href="${initialEditor}" data-hero-editor>${t("r3.editor")}</a>
      </div>
      <p class="home-facts">${c("facts").replace("{sounds}", esc(numberText(lang, sfxCopy[lang].homeCount, sfx.themes)))}</p>
    </div>
    <div class="home-stage" data-hero-preview>
      <div class="home-stage-controls home-stage-effects" role="group" aria-label="${t("r3.effectsLabel")}">${effectButtons}</div>
      <div class="hero-art" role="img" aria-label="${c("stageLabel")}">
        <img src="${heroPoster}" width="960" height="540" alt="" fetchpriority="high">
        <canvas width="${stageWidth}" height="${stageHeight}" hidden></canvas>
      </div>
      <div class="home-stage-controls home-stage-palettes" role="group" aria-label="${t("r3.palettesLabel")}">${paletteButtons}</div>
    </div>
  </section>`;

  const effectTiles = shelfEffects.map(([id, slug], i) => {
    const href = slug === "explosion" ? guidePaths.explosions : `/effects/?cat=${id.split("/")[0]}`;
    return tile(href, esc(copy.categories[i]), "",
      tileImage(`/previews/home/${slug}.webp`, 480, 270) +
      `<img class="home-motion-preview" data-motion="/previews/home/${slug}-motion.webp" width="480" height="270" alt="" decoding="async">`,
      ' data-shelf-preview');
  });
  const generator = tile("/vfx-generator/", c("generator"), c("generatorInfo"),
    tileImage("/previews/home/generator.webp", 480, 270), ' data-generator-card');
  const library = section("libraries", c("library"), "",
    `<div class="home-fx-grid">${effectTiles.join("")}${generator}</div>`, link("/effects/", c("libraryBrowse")));

  const soundTiles = homeSounds.map((id, i) => {
    const sound = sfx.items.find(item => item.id === id);
    const label = esc(copy.clips[i]);
    const wave = sound.peaks.map((peak, index) => {
      const height = Math.max(2, Math.round(22 * Math.sqrt(peak)));
      return `<rect x="${index * 3}" y="${(24 - height) / 2}" width="2" height="${height}" rx="1"/>`;
    }).join("");
    return `<article class="home-sound" data-home-sound data-sfx-player="${id}">
      <b>${label}</b><div class="home-sound-controls">
        <button type="button" data-sfx-play disabled aria-label="${c("play")} · ${label}" aria-pressed="false">
          <svg class="home-play-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3l8 5-8 5z"/></svg>
          <svg class="home-pause-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3h3v10H4zm5 0h3v10H9z"/></svg>
        </button>
        <svg class="home-waveform" viewBox="0 0 120 24" aria-hidden="true">${wave}</svg>
        <a href="${sound.files.ogg.url}" download aria-label="${c("audioDownload")} · ${label}">OGG ↓</a>
      </div>
      ${soundAudio(sound, sfxCopy[lang], "home-audio-status")}
    </article>`;
  }).join("");
  const icons = products.map(asset => tileImage(`/free-assets/${asset.icon}`, 128, 128)).join("");
  const assets = section("assets", c("assets"), c("assetsIntro"), `
    ${renderPropShelf(products, { lang, t, esc, downloads: downloads.props, workbenchCta: false })}
    <h3 class="home-sound-heading"><a href="/free-assets/sounds/">${c("sounds")}</a></h3>
    <div class="home-sounds">${soundTiles}</div>
    <a class="home-icon-strip" href="/free-assets/icons/"><span aria-hidden="true">${icons}</span><b>${c("icons")}</b></a>
    ${link("/free-assets/", c("assetBrowse"), "home-action home-asset-cta")}
  `);

  const labTiles = [
    ["/game-feel/#hit-sandbox", "gf.card", "/previews/home/hit.webp"],
    ["/damage-numbers/", "r2.damageD", "/previews/r2/damage-numbers.webp"],
    ["/feel/boss-hp/", "feel.recipe.boss.solves", `/previews/home/boss-${lang}.webp`],
  ].map(([href, desc, picture], i) => tile(href, esc(copy.labNames[i]), t(desc), tileImage(picture, 800, 450), "", previewFor(href)));
  const labs = section("live", c("lab"), c("labIntro"), `<div class="home-labs" id="recipes">${labTiles.join("")}</div>`,
    link("/game-feel/", c("labBrowse")));
  const templates = section("templates", c("templates"), "", `<div class="home-templates">${templateCatalog.map(([slug, title, description]) =>
    tile(`/templates/${slug}/`, t(title), t(description), tileImage(`/previews/r2/${slug}.webp`), "", previewFor(`/templates/${slug}/`))).join("")}</div>`,
    link("/templates/", t("home.heroCtaTemplates") + " →"));
  // every tool card carries its still and plays its hover preview over it
  const toolCards = tools.flatMap(group => group.tools).filter(([href]) => href !== "/tree-generator/").map(([href, title, desc, picture, query], i) => {
    const preview = previewFor(href);
    return `<a class="home-tool" href="${href + (query ?? "")}" data-hover-preview="${preview}">
    <div class="home-tile-media" data-hover-stage>${tileImage(`/previews/r2/${picture}.webp`)}</div>
    <div class="home-tool-body"><span aria-hidden="true" style="--tool-icon:url('/free-icons/samples/${toolIcons[i]}.svg')"></span>
      <div><b>${t(title)}</b><p>${t(desc)}</p></div></div>
  </a>`;
  }).join("");
  const toolShelf = section("tools", c("tools"), c("toolsIntro"), `<div class="home-tools-grid">${toolCards}</div>`,
    link("/tools/", c("toolBrowse")));

  const [[heading, overview], ...guideSections] = copy.guide;
  const inlineLinks = p => esc(p).replace(/\{\{(\w+)\}\}/g, (_, key) =>
    `<a href="${guidePaths[key]}">${esc(copy.links[key])}</a>`);
  const cards = (sections, offset = 0) => sections.map(([title, paragraphs], i) => ({
    title: esc(title), ...guideChunks(paragraphs.map(inlineLinks), lang, { labels: copy.guideLabels[offset + i] }),
  }));
  const guide = `<article class="home-guide" id="coverage" aria-labelledby="home-guide-heading">
    <h2 id="home-guide-heading">${esc(heading)}</h2>
    ${renderGuideBento(cards([[copy.feedbackGuideTitle, overview], guideSections[0]]))}
    ${renderGuideBento(cards(guideSections.slice(1), 2), { offset: 2 })}
  </article>`;
  const faq = `<section class="home-faq-list" aria-labelledby="home-faq-heading">
    <h2 id="home-faq-heading">${esc(faqHeading)}</h2>
    ${renderFaqItems(copy.faq)}
  </section>`;
  return hero + library + assets + labs + templates + toolShelf + guide + faq + commercialStrip(lang);
}
