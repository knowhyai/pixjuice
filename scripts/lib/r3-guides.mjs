import { readFile } from "node:fs/promises";
import { codeCopy, renderCodePanel } from "./code-panel.mjs";
import { effectSlug, landingPath, LANDING_LANGS } from "./effect-pages.mjs";

export const guidePaths = [
  "unity-pixel-art-vfx/",
  "godot-pixel-art-vfx/",
  "phaser-pixel-art-vfx/",
  "pixel-art-explosion-sprites/",
];
export const tutorialPaths = [
  "effects/", "templates/upgrade-draft/", "audio-scenes/", "audio-envelope/", "tools/", "templates/",
];
const guideLabels = ["unity", "godot", "phaser", "explosions"];

export async function loadGuides(lang) {
  const source = await readFile(new URL(`../../src/data/r3-guides/${lang}.txt`, import.meta.url), "utf8");
  const pages = new Map();
  let page;
  for (const line of source.trim().split("\n")) {
    if (!line) continue;
    if (line.startsWith("# ")) {
      page = { sections: [], faq: [] };
      pages.set(line.slice(2), page);
    } else if (line.startsWith("## ")) {
      page.title = line.slice(3);
    } else if (line.startsWith("> ")) {
      page.description = line.slice(2);
    } else if (line.startsWith("### ")) {
      page.sections.push({ title: line.slice(4), paragraphs: [] });
    } else if (line.startsWith("? ")) {
      page.faq.push(line.slice(2).split(" | "));
    } else {
      page.sections.at(-1).paragraphs.push(line);
    }
  }

  for (const path of [...tutorialPaths, ...guidePaths]) {
    const guide = pages.get(path);
    if (!guide?.title || !guide.sections.length || guide.faq.length < 4 ||
      guide.faq.some(([question, answer]) => !question || !answer) ||
      (guidePaths.includes(path) && !guide.description)) {
      throw new Error(`Incomplete static guide: ${lang}/${path}`);
    }
  }
  return pages;
}

const examples = [
  `using UnityEngine;

public class ImpactPlayback : MonoBehaviour
{
    [SerializeField] Animator animator;
    [SerializeField] string stateName = "Impact";

    public void PlayImpact()
    {
        animator.Play(stateName, 0, 0f);
    }
}`,
  `# Attach to a one-shot AnimatedSprite2D node.
extends AnimatedSprite2D

func _ready() -> void:
    texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
    play(&"default")
    await animation_finished
    queue_free()`,
  `// Use pixelArt: true in the Phaser.Game configuration.
function preload() {
  this.load.atlas("impact", "vfx/impact.png", "vfx/impact.json");
}

// Call from create with the frame count and FPS of your export.
function registerImpact(scene, count, fps) {
  scene.anims.create({
    key: "impact-once",
    frames: scene.anims.generateFrameNames("impact", {
      prefix: "frame_", start: 0, end: count - 1, zeroPad: 4,
    }),
    frameRate: fps,
    repeat: 0,
  });
}

function spawnImpact(scene, x, y) {
  const sprite = scene.add.sprite(x, y, "impact", "frame_0000");
  sprite.once("animationcomplete", () => sprite.destroy());
  sprite.play("impact-once");
}`,
];
const featuredEffects = [
  ["fire/fireball", "melee/sword-slash", "explosions/barrel-explosion", "lightning/lightning-strike", "ice/frost-nova", "holy/heal"],
  ["fire/fireball", "explosions/small-explosion", "lightning/zap-hit", "shadow/dark-explosion", "water/splash", "ice/ice-shatter"],
  ["fire/fireball", "scifi/emp-blast", "explosions/firework-burst", "lightning/spark-arc", "melee/sword-slash", "water/rain-splash"],
  ["explosions/small-explosion", "explosions/barrel-explosion", "explosions/cartoon-pow", "explosions/plasma-explosion", "explosions/implosion", "explosions/smoke-bomb"],
];
const codeLanguages = [
  ["csharp", "gf.unityTab"],
  ["gdscript", "gf.godotTab"],
  ["javascript", "gf.phaserTab"],
];

export function guideEffectIds(path, effects) {
  const ids = featuredEffects[guidePaths.indexOf(path)];
  if (!ids || ids.some(id => !Object.hasOwn(effects, id))) throw new Error(`Invalid curated effects for ${path}`);
  return ids;
}

export function renderGuideLinks(t, esc, current) {
  return `<nav class="vfx-guide-links" aria-label="${esc(t("r3.guides"))}">
    <h2>${esc(t("r3.guides"))}</h2>
    <ul>${guidePaths.map((path, i) => path === current ? "" :
      `<li><a href="/${path}">${esc(t("r3." + guideLabels[i]))}<span aria-hidden="true">→</span></a></li>`).join("")}</ul>
  </nav>`;
}

export function renderTutorial(guide, esc, { t, guideIndex } = {}) {
  const isGuide = guideIndex !== undefined;
  const sections = (items, steps = false) => items.map(({ title, paragraphs }, i) => `<section class="vfx-step">
    ${steps ? `<span class="vfx-step-number" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>` : ""}
    <h3>${esc(title)}</h3>
    ${paragraphs.map(paragraph => `<p>${esc(paragraph)}</p>`).join("")}
  </section>`).join("");
  const snippet = examples[guideIndex];
  const [language, label] = codeLanguages[guideIndex] ?? [];
  return `<article class="vfx-tutorial" data-r3-tutorial${isGuide ? ' id="vfx-setup"' : ""}>
    <h2>${esc(isGuide ? t("r3.setup") : guide.title)}</h2>
    ${isGuide ? `<div class="vfx-step-grid">${sections(guide.sections.slice(0, 3), true)}</div>
    ${snippet ? renderCodePanel({ code: snippet, lang: language, label: t(label) }, codeCopy(t)) : ""}
    <div class="vfx-tutorial-notes">${sections(guide.sections.slice(3))}</div>`
    : `<div class="vfx-tutorial-notes">${sections(guide.sections)}</div>`}
  </article>`;
}

export function renderGuide(path, guide, { lang, t, esc, effects, fxName }) {
  const cards = guideEffectIds(path, effects).map(id => {
    const name = esc(fxName(id));
    const href = esc(`/editor/?fx=${id}`);
    const details = LANDING_LANGS.includes(lang) ? landingPath(id, lang) : `../..${landingPath(id)}`;
    const [width, height] = effects[id].meta.size;
    return `<article class="catalog-card" data-guide-effect="${id}">
      <a class="vfx-guide-image" href="${href}" aria-label="${name}">
        <img src="/previews/fx/${effectSlug(id)}.png" alt="" width="1200" height="630" loading="lazy" decoding="async">
      </a>
      <div class="catalog-body"><h3>${name}</h3>
        <p class="vfx-card-meta">${width} × ${height} px</p>
        <div class="catalog-actions">
          <a class="site-action site-action-primary" href="${href}" aria-label="${esc(t("r3.export"))} · ${name}">${esc(t("r3.export"))}</a>
          <a class="site-action" href="${details}" aria-label="${esc(t("r3.effectGuide"))} · ${name}">${esc(t("r3.effectGuide"))} <span aria-hidden="true">→</span></a>
        </div>
      </div>
    </article>`;
  });
  return `<nav class="vfx-breadcrumb" aria-label="${esc(t("fxp.crumbsAria"))}"><ol>
    <li><a href="/">${esc(t("nav.home"))}</a></li><li><a href="/effects/">${esc(t("nav.effects"))}</a></li>
    <li aria-current="page">${esc(t("r3." + guideLabels[guidePaths.indexOf(path)]))}</li>
  </ol></nav>
  <h1>${esc(guide.title)}</h1><p class="catalog-intro">${esc(guide.description)}</p>
  <a class="site-action vfx-guide-start" href="#vfx-setup">${esc(t("r3.walkthrough"))}</a>
  <section class="catalog-section">
    <div class="vfx-section-heading">
      <h2>${esc(t("r3.featured"))}</h2>
      <a class="site-action" href="/effects/">${esc(t("r3.browseEffects").replace("{count}", new Intl.NumberFormat(lang).format(Object.keys(effects).length)))}</a>
    </div>
    <div class="catalog-grid">${cards.join("")}</div>
  </section>
  ${renderTutorial(guide, esc, { t, guideIndex: guidePaths.indexOf(path) })}
  <!-- vfx-guide-faq -->
  ${renderGuideLinks(t, esc, path)}`;
}
