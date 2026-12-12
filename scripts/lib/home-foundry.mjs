import { foundryCopy } from "../../src/data/home/foundry.mjs";
import { barrelFrame, defaultEffect, heroEffects, heroPalettes, heroPoster, stageHeight, stageWidth } from "../../src/home-stage.mjs";
import { numberText, soundAudio } from "./sfx-library.mjs";
import { sfxCopy } from "../../src/data/sfx-copy.mjs";

const panelKeys = ["vfx", "assets", "feel"];
const spotlight = ["dungeon-iron-sword", "stone-watchtower", "potion-mana"];
const crosshair = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="8" cy="8" r="4.5"/><path d="M8 1v4m0 6v4M1 8h4m6 0h4"/></svg>';

export function renderFoundry({ lang, copy, esc, t, products, downloads, sfx }) {
  const data = foundryCopy[lang];
  const local = key => esc(data[key]);
  const editor = `/editor/?fx=${defaultEffect}`;
  const sounds = numberText(lang, sfxCopy[lang].homeCount, sfx.items.length);
  const facts = data.facts.map(fact => `<li>${esc(fact.replace("{sounds}", sounds))}</li>`).join("");
  const toggle = (name, value, checked = false) => `<label class="foundry-toggle"><input type="checkbox" data-${name}${checked ? ' checked' : ''}> ${local(value)}</label>`;
  const range = (key, label, max, value, step, units) => `<label class="foundry-range" for="foundry-${key}"><span>${local(label)}</span>
    <output data-feel-value for="foundry-${key}" data-unit="${units}">${value} ${units}</output>
    <input id="foundry-${key}" type="range" min="0" max="${max}" value="${value}" step="${step}"></label>`;
  const button = (type, label) => `<button class="foundry-trigger" type="button" data-${type} disabled><span>${crosshair}${local(label)}</span></button>`;
  const tabs = panelKeys.map((key, index) => `<button class="foundry-tab" id="foundry-tab-${key}" type="button" role="tab" aria-controls="foundry-${key}" aria-selected="${index === 0}" tabindex="${index === 0 ? 0 : -1}"${index ? " disabled" : ""}>${esc(data.tabs[index])}</button>`).join("");
  const panel = (key, content) => `<div class="foundry-panel" id="foundry-${key}" role="tabpanel" aria-labelledby="foundry-tab-${key}"${key === "vfx" ? "" : " inert"}>${content}</div>`;
  const palettes = heroPalettes.map(([id, label]) => `<button type="button" disabled data-hero-pal="${id}" aria-pressed="${!id}"><span class="hero-swatch" aria-hidden="true"></span>${t("r3." + label)}</button>`).join("");
  const effects = Object.entries(heroEffects).map(([id, effect]) => `<button type="button" disabled data-hero-fx="${id}" aria-pressed="${id === defaultEffect}">${t("r3." + effect.label)}</button>`).join("");
  const vfx = panel("vfx", `<div class="hero-art foundry-viewport">
    <img class="hero-poster" src="${heroPoster}" width="960" height="540" alt="${esc(copy.stageLabel)}" fetchpriority="high">
    <canvas width="${stageWidth}" height="${stageHeight}" hidden aria-hidden="true"></canvas>
    ${button("hero-cast", "cast")}
  </div>
  <div class="foundry-controls">
    <div class="home-stage-controls" role="group" aria-label="${t("r3.effectsLabel")}">${effects}</div>
    <div class="home-stage-controls" role="group" aria-label="${t("r3.palettesLabel")}">${palettes}</div>
    <div class="foundry-toggles">${toggle("hero-shake", "shake")}${toggle("hero-stop", "stop")}</div>
  </div>
  <div class="foundry-status"><span data-hero-telemetry data-frames="${local("frames")}">${heroEffects[defaultEffect].module.meta.duration * heroEffects[defaultEffect].module.meta.fps} ${local("frames")} · ${heroEffects[defaultEffect].module.meta.fps} fps</span>
    <span>${local("sheet")} · MIT</span><a href="/vfx-generator/">${local("generator")}</a></div>`);

  const cards = spotlight.map((id, index) => {
    const asset = products.find(item => item.id === id);
    const archive = downloads.props.get(id);
    const source = [archive.frame, archive.poster, `/free-assets/${asset.icon}`][index];
    const [width, height] = [[64, 64], [640, 360], [128, 128]][index];
    return `<a class="foundry-asset-card" href="/free-assets/${id}/">
      <img src="${esc(source)}" width="${width}" height="${height}" alt="" loading="lazy">
      <span><b>${esc(asset.name[lang])}</b><small>${esc(data.formats[index])}</small></span>
    </a>`;
  }).join("");
  const sound = sfx.items.find(item => item.id === "barrel-break");
  const assets = panel("assets", `<div class="foundry-assets foundry-viewport">
    <h2>${local("assetHeading")}</h2><div class="foundry-assets-grid">${cards}</div>
  </div><div class="foundry-controls foundry-assets-controls">
    <div class="foundry-audio" data-sfx-player="${sound.id}">
      <button class="home-action" type="button" data-sfx-play disabled aria-pressed="false">${local("sound")}</button>
      ${soundAudio(sound, sfxCopy[lang], "foundry-audio-status")}
    </div>
  </div><div class="foundry-status">${t("nav.assets")} · CC0 <a href="/free-assets/">${esc(copy.assetBrowse)}</a></div>`);
  const feel = panel("feel", `<div class="foundry-viewport foundry-feel">
    <img class="foundry-dummy" src="${barrelFrame}" alt="" width="64" height="64" loading="lazy">
    ${button("feel-hit", "hit")}
  </div><div class="foundry-controls foundry-feel-controls">
    ${range("stop", "stop", 160, 60, 10, "ms")}
    ${range("shake", "intensity", 12, 4, 1, "px")}
    ${toggle("feel-flash", "flash", true)}
  </div><div class="foundry-status">${esc(copy.lab)} <a href="/game-feel/">${esc(copy.labBrowse)}</a></div>`);

  return `<section class="home-hero">
    <div class="home-hero-copy">
      <h1>${esc(copy.heading)}</h1>
      <p class="home-hero-intro">${local("intro")}</p>
      <div class="home-hero-actions">
        <a class="home-action home-action-primary" href="${editor}" data-hero-download>${local("download")}</a>
        <a class="home-action" href="${editor}" data-hero-editor>${local("editor")}</a>
        <a class="home-action home-action-link" href="/effects/">${t("home.heroCtaFx")} <span aria-hidden="true">→</span></a>
      </div>
      <ul class="home-facts">${facts}</ul>
    </div>
    <div class="home-stage" data-hero-preview>
      <div class="foundry-tabs" role="tablist" aria-label="${local("stages")}">${tabs}</div>
      <div class="foundry-panels">${vfx}${assets}${feel}</div>
    </div>
  </section>`;
}
