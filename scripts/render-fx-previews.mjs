#!/usr/bin/env node
// Renders the static preview card of every effect -> public/previews/fx/<slug>.png.
// The card shows four real moments of the effect on its own backdrop (the catalog tile's stage
// geometry), titled with its name and frame facts. It is the hero image of the effect's landing
// page (/effects/<slug>/) and its og:image, so the page has a real picture before any JavaScript.
//
//   node scripts/render-fx-previews.mjs            # render what is missing
//   node scripts/render-fx-previews.mjs --force    # re-render everything (after a pixelfx upgrade)
//   node scripts/render-fx-previews.mjs fire/fireball moves/earth-stomp   # just these
//
// Effects are seeded, so a given pixelfx version always renders the same bytes.

import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { effects as mods } from "pixelfx/fx/index";
import { renderStills, composePreview } from "./lib/fx-preview.mjs";
import { effectSlug } from "./lib/effect-pages.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public/previews/fx");
const args = process.argv.slice(2);
const force = args.includes("--force");
const only = new Set(args.filter((a) => !a.startsWith("--")));

const t0 = performance.now();
let done = 0, skipped = 0, bytes = 0;
for (const [id, mod] of Object.entries(mods)) {
  if (only.size && !only.has(id)) continue;
  const file = join(OUT, `${effectSlug(id)}.png`);
  if (!force) {
    try {
      const { size } = await stat(file);
      if (size > 0) { skipped++; bytes += size; continue; }
    } catch { /* not rendered yet */ }
  }
  const entry = { id, cat: id.split("/")[0], name: mod.meta.name, mod, meta: { fps: 30, bg: "dark", loop: false, duration: 1, tags: [], options: {}, ...mod.meta } };
  const card = composePreview(entry, renderStills(entry));
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, card.png);
  done++; bytes += card.png.length;
}
if (force && only.size === 0) {
  // drop cards for effects that no longer exist
  const keep = new Set(Object.keys(mods).map((id) => `${effectSlug(id)}.png`));
  for (const name of await readdir(OUT).catch(() => [])) {
    if (!name.endsWith(".png") || keep.has(name)) continue;
    await rm(join(OUT, name));
    console.log(`removed stale preview ${name}`);
  }
}
const secs = ((performance.now() - t0) / 1000).toFixed(1);
console.log(`render-fx-previews: ${done} rendered, ${skipped} kept, ${(bytes / 1024).toFixed(0)} KB total -> public/previews/fx (${secs}s)`);
if (!done && !skipped) {
  console.error("render-fx-previews: no effect matched");
  process.exit(1);
}
