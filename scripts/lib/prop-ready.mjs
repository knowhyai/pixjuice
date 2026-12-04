import { readFile, stat } from "node:fs/promises";
import { gameViewCopy } from "../../src/data/game-view-copy.mjs";
import { fileSize } from "./prop-cards.mjs";

// Closing quick grabs for a prop: the 64px sheet, the inventory icon and the whole ZIP.
// The readout in the heading comes from the sheet's own PNG header (IHDR width and height),
// and the sizes from the files themselves: a product assembled from several listings, like
// the chest, has no byte counts of its own in the manifest.
export async function renderPixelReady(prop, lang, t, esc, archive) {
  const sheet = `/free-assets/${prop.sprites.pixel}`;
  const icon = `/free-assets/${prop.icon}`;
  const [png, sheetBytes, iconBytes] = await Promise.all([
    readFile(`public${sheet}`), stat(`public${sheet}`).then(file => file.size), stat(`public${icon}`).then(file => file.size),
  ]);
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const file = (href, ext, name, bytes) => `<a class="fa-file prop-ready-file" href="${esc(href)}" download>
      <span class="ext">${ext}</span><span class="name">${name}</span>
      <span class="prop-bytes">${fileSize(bytes, lang)}</span><span class="prop-ready-arrow" aria-hidden="true">↓</span>
    </a>`;
  return `<section class="prop-ready" data-prop-ready aria-labelledby="prop-ready-title">
    <div class="prop-ready-head">
      <h2 id="prop-ready-title">Pixel-ready · 64px</h2>
      <span class="prop-ready-spec">${width} × ${height} px · ${width / 64} × ${height / 64}</span>
    </div>
    <div class="prop-ready-files">${[
      file(sheet, "PNG", `${esc(gameViewCopy[lang].pixel)} · 64px`, sheetBytes),
      file(icon, "PNG", `${esc(t("r2.inventoryPng"))} · 128px`, iconBytes),
      file(archive.href, "ZIP", esc(t("fa.downloadAll")), archive.bytes),
    ].join("")}</div>
    <img class="prop-ready-sheet" src="${esc(sheet)}" width="${width}" height="${height}" alt="" loading="lazy" decoding="async">
    <p class="prop-ready-note">${esc(t("fa.licenseNotice"))}</p>
  </section>`;
}
