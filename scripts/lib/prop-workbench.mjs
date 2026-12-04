import { gameViewCopy } from "../../src/data/game-view-copy.mjs";
import { defaultGameView, gameViews } from "../../src/lib/assets/game-views.mjs";
import { fileSize } from "./prop-cards.mjs";

export function renderPropWorkbench(asset, lang, esc, { chest = false } = {}) {
  if (!asset.game_views) return "";
  const { presets, zip } = asset.game_views;
  const copy = gameViewCopy[lang];
  const file = path => `/free-assets/${esc(path)}`;
  const angles = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const parameterText = (view, locale) => {
    const labels = gameViewCopy[locale];
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
    return [
      labels[view.projection],
      `${labels.azimuth} ${view.azimuth}°`,
      `${labels.elevation} ${number.format(view.elevation)}°`,
      ...(view.fov ? [`${labels.fov} ${view.fov}°`] : []),
    ].join(" · ");
  };
  const reference = (view, locale) => {
    const [name, , prompt] = gameViewCopy[locale].presets[view.id];
    return `${name} — ${parameterText(view, locale)}\n${prompt}`;
  };
  const cards = gameViews.map(view => {
    const [name, genre] = copy.presets[view.id];
    const paths = presets[view.id];
    return `<button type="button" class="game-view-tile" data-view="${view.id}" data-png-256="${file(paths[256])}" data-png-64="${file(paths[64])}" data-png-128="${file(paths[128])}" aria-pressed="${view === defaultGameView}">
      <img src="${file(paths[256])}" width="256" height="256" alt="" decoding="async">
      <span class="game-view-name">${esc(name)}</span>
      <span class="game-view-angle">${view.azimuth}° / ${angles.format(view.elevation)}°</span>
      <span class="game-view-genre">${esc(genre)}</span>
    </button>`;
  }).join("");
  const references = gameViews.map(view => `<template data-view-reference="${view.id}"><span data-prompt="local">${esc(reference(view, lang))}</span><span data-prompt="en" lang="en">${esc(reference(view, "en"))}</span><span data-prompt="zh" lang="zh">${esc(reference(view, "zh"))}</span></template>`).join("");
  const text = key => esc(copy[key]);
  const defaultPng = file(presets[defaultGameView.id][256]);
  const profile = asset.product_id ?? asset.id;
  return `<section class="game-workbench" id="workbench" data-workbench="${esc(profile)}" aria-label="${text("title")} / ${text("orbit")}">
    <div class="game-view-modes" role="group" aria-label="${text("title")} / ${text("orbit")}">
      <button type="button" class="btn" data-view-mode="preset" aria-pressed="true">${text("title")}</button>
      <button type="button" class="btn" data-view-mode="orbit" aria-pressed="false">${text("orbit")}</button>
    </div>
    <div class="game-view-tiles" role="group" aria-label="${text("title")}">${cards}</div>
    <div class="game-view-layout">
      <div class="prop-model" data-prop-model="${file(asset.glb.lod0)}" data-prop-profile="${esc(profile)}" aria-label="${text("drag")}">
        <img src="${defaultPng}" width="256" height="256" alt="${esc(copy.presets[defaultGameView.id][0])}" fetchpriority="high">
        <p class="game-view-hint" data-orbit-hint hidden>${text("drag")}</p>
      </div>
      <div class="game-view-controls">
        <div class="game-view-selects">
          <label>${text("style")}
            <select data-view-style>
              <option value="256">${text("semi")} · 256px</option><option value="512">${text("semi")} · 512px</option>
              <option value="64">${text("pixel")} · 64px</option><option value="128">${text("pixel")} · 128px</option>
            </select>
          </label>
          <label data-direction-wrap>${text("direction")}
            <select data-view-direction>${["front", "right", "back", "left"].map((direction, index) =>
              `<option value="${index * 90}">${text(direction)} · ${index * 90}°</option>`).join("")}</select>
          </label>
          <label data-projection-wrap hidden>${text("projection")}
            <select data-view-projection>
              <option value="orthographic">${text("orthographic")}</option><option value="perspective">${text("perspective")}</option>
            </select>
          </label>
        </div>
        <p class="game-view-readout">${text("azimuth")} <span data-view-azimuth>${defaultGameView.azimuth}°</span> · ${text("elevation")} <span data-view-elevation>${angles.format(defaultGameView.elevation)}°</span></p>
        <div class="game-view-downloads">
          <a class="tpl-btn tpl-btn-accent" href="${defaultPng}" download="${esc(profile)}-${defaultGameView.id}-256px.png" data-view-png>${text("png")}</a>
          <div class="game-view-sheet-buttons">
            <button type="button" class="btn" data-view-sheet="4" disabled>${text("sheet4")}</button>
            <button type="button" class="btn" data-view-sheet="8" disabled>${text("sheet8")}</button>
          </div>
          <a class="btn game-view-zip" href="${file(zip)}" download data-view-zip><span>${text("zip")}</span><span class="prop-bytes">${fileSize(asset.file_bytes[zip], lang)}</span></a>
${chest ? `          <a class="btn game-view-zip" href="${file(asset.glb.lod0)}" download><span>${text("model")}</span><span class="prop-bytes">${fileSize(asset.file_bytes[asset.glb.lod0], lang)}</span></a>` : ""}
        </div>
        <p class="game-view-status" role="status" data-view-status data-messages="${esc(JSON.stringify(Object.fromEntries(["loading", "error", "downloading", "ready", "copied", "copyError"].map(key => [key, copy[key]]))))}"></p>
      </div>
    </div>
    <details class="game-view-reference">
      <summary>${text("reference")}</summary>
      <p data-view-prompt>${esc(reference(defaultGameView, lang))}</p>
      <div class="game-view-copy-buttons">
        <button type="button" class="btn" data-copy-prompt="local">${text("copy")}</button>
${lang === "en" ? "" : `        <button type="button" class="btn" data-copy-prompt="en">${text("copyEn")}</button>`}
${lang === "zh" ? "" : `        <button type="button" class="btn" data-copy-prompt="zh">${text("copyZh")}</button>`}
      </div>
      <p class="game-view-copy-status" role="status" data-copy-status></p>
      ${references}
    </details>
  </section>`;
}
