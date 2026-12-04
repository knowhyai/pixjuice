import { gameViewCopy } from "../../src/data/game-view-copy.mjs";
import { gameViews } from "../../src/lib/assets/game-views.mjs";
import { treeCopy, treeLabels } from "../../src/tree-gen/copy.mjs";
import { treeGuides } from "../../src/tree-gen/guides.mjs";
import { backgrounds, defaults, presets, seasons, sizes, species, styles } from "../../src/tree-gen/settings.mjs";
import { renderFaqItems, renderGuideBento } from "./guide-cards.mjs";
import { escapeHtml as e } from "./site-copy.mjs";

const shareIcon = `<svg class="vfx-share-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
  <path class="vfx-icon-link" d="M6.67 8.67a3.33 3.33 0 0 0 5.03.36l2-2a3.33 3.33 0 0 0-4.71-4.71L7.84 3.46"/>
  <path class="vfx-icon-link" d="M9.33 7.33a3.33 3.33 0 0 0-5.03-.36l-2 2a3.33 3.33 0 0 0 4.71 4.71l1.15-1.14"/>
  <path class="vfx-icon-check" d="M3 8.5l3.2 3.2L13 5"/>
</svg>`;

export function renderTreePage(lang, t, faqTitle) {
  const c = treeCopy[lang], g = gameViewCopy[lang], names = treeLabels[lang], guide = treeGuides[lang];
  const select = (id, label, values, current) => `<label for="tree-${id}"><span>${e(label)}</span>
    <select id="tree-${id}">${values.map(([value, name]) => `<option value="${value}"${value === current ? " selected" : ""}>${e(name)}</option>`).join("")}</select></label>`;
  const button = (attrs, label, more = "") => `<button class="vfx-button${more ? " " + more : ""}" type="button" ${attrs}>${e(label)}</button>`;
  const slider = (id, label, min) => `<label class="tree-slider" for="tree-${id}"><span>${e(label)}</span>
    <output id="tree-${id}-value" for="tree-${id}">${defaults[id].toFixed(2)}</output>
    <input type="range" id="tree-${id}" min="${min}" max="1" step="0.01" value="${defaults[id]}"></label>`;
  const zone = (id, label, actions) => `<div class="vfx-zone vfx-zone-${id}" role="group" aria-labelledby="tree-zone-${id}">
    <span class="vfx-zone-label" id="tree-zone-${id}">${e(label)}</span><div class="vfx-zone-actions">${actions}</div>
  </div>`;
  const viewNames = [...gameViews.map(({ id }) => g.presets[id][0]), g.orbit];
  const spec = (size, view) => e(`${size} × ${size} px · ${view}`);
  return `<h1>${e(c.title)}</h1><p class="vfx-intro">${e(c.intro)}</p>
  <div class="vfx-studio tree-studio">
    <section class="vfx-panel" aria-labelledby="tree-preview-heading">
      <div class="vfx-pane-head"><h2 id="tree-preview-heading">${e(c.preview)}</h2></div>
      <div class="tree-mode" role="group" aria-label="${e(c.camera)}">
        ${button('data-tree-mode="2d" aria-pressed="true"', g.title)}
        ${button('data-tree-mode="3d" aria-pressed="false"', g.orbit)}
      </div>
      <div class="tree-stage" data-background="dark">
        <canvas id="tree-canvas" width="256" height="256" tabindex="-1" aria-label="${e(c.preview)}" aria-describedby="tree-orbit-help"></canvas>
        <p id="tree-loading" role="status">${e(c.loading)}</p>
        <p class="tree-orbit-help" id="tree-orbit-help" hidden>${e(g.drag)}</p>
      </div>
      <div class="tree-stage-controls">
        ${select("background", c.background, backgrounds.map(id => [id, c[id]]), "dark")}
        <label class="vfx-toggle"><input id="tree-wind" type="checkbox"> ${e(c.wind)}</label>
        ${button('id="tree-rotate"', c.rotate)}
      </div>
    </section>
    <section class="vfx-panel" aria-labelledby="tree-settings-heading">
      <div class="vfx-pane-head"><h2 id="tree-settings-heading">${e(c.settings)}</h2></div>
      <div class="tree-settings">
        <div class="tree-fields">
          ${select("species", c.species, species.map(id => [id, names[id]]), defaults.species)}
          ${select("style", c.style, styles.map(id => [id, names[id]]), defaults.style)}
        </div>
        <div class="tree-presets" role="group" aria-label="${e(c.preset)}">
          ${presets.map(id => button(`data-tree-preset="${id}" aria-pressed="${id === defaults.species}"`, id === "dead" ? c.dead : names[id])).join("")}
        </div>
        ${slider("growth", c.growth, 0.15)}
        ${slider("season", c.season, 0)}
        <div class="tree-seasons" role="group" aria-label="${e(c.season)}">
          ${seasons.map((value, index) => button(`data-tree-season="${value}" aria-pressed="false"`, c[["spring", "summer", "autumn", "winter"][index]])).join("")}
        </div>
        <div class="tree-fields">
          <div id="tree-game-view">${select("view", c.camera, gameViews.map(({ id }) => [id, g.presets[id][0]]), defaults.view)}</div>
          <div id="tree-orbit-view" hidden>${select("projection", g.projection, ["orthographic", "perspective"].map(id => [id, g[id]]), defaults.projection)}</div>
          ${select("pixel", g.style, sizes.map(size => [size, `${Number(size) >= 256 ? g.semi.replace(/ PNG$/, "") : g.pixel} · ${size} px`]), defaults.pixel)}
        </div>
        <div class="tree-seed"><label for="tree-seed"><span>${e(c.seed)}</span><input id="tree-seed" type="number" min="0" max="4294967295" step="1" value="${defaults.seed}"></label>
          ${button('id="tree-random"', c.random)}${button('id="tree-reset"', c.reset)}
        </div>
      </div>
    </section>
    <section class="vfx-panel vfx-export tree-export" aria-labelledby="tree-export-heading">
      <div class="vfx-pane-head"><h2 id="tree-export-heading">${e(t("vfx.export"))}</h2><span class="tree-spec">
        <span id="tree-output-spec">${spec(defaults.pixel, g.presets[defaults.view][0])}</span>
        ${viewNames.map(name => `<span class="tree-spec-space" aria-hidden="true">${spec("512", name)}</span>`).join("")}
      </span></div>
      <div class="vfx-export-body">
        ${zone("image", c.image, button('data-tree-export="png" disabled', c.png, "vfx-primary") + button('data-tree-export="strip" disabled', c.strip) + button('data-tree-export="zip" disabled', c.zip))}
        ${zone("engine", c.model, button('data-tree-export="glb" disabled', c.glb))}
        ${zone("share", t("vfx.zoneShare"), `<button class="vfx-button vfx-share" id="tree-share" type="button">${shareIcon}<span>${e(t("vfx.share"))}</span></button>`)}
        <div class="vfx-export-status"><span id="tree-status" role="status" aria-atomic="true"></span><span class="tree-license">${e(c.license)}</span></div>
      </div>
    </section>
  </div>
  <article class="vfx-guide">
    <h2>${e(c.guide)}</h2>
    <div class="guide-steps">${renderGuideBento(guide.cards.map(([title, point]) => ({ title: e(title), points: [e(point)] })))}</div>
    <section class="tpl-faq"><h2>${e(faqTitle)}</h2>${renderFaqItems(guide.faq)}</section>
  </article>`;
}
