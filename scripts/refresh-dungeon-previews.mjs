import { resolve, join } from "node:path";
import { readFile, copyFile } from "node:fs/promises";
import { renderDungeonProp } from "./lib/render-dungeon-prop.mjs";

const root = resolve(".");
const base = join(root, "public/free-assets");
const { assets } = JSON.parse(await readFile(join(base, "manifest.json"), "utf8"));
for (const asset of assets.filter(asset => asset.icon || asset.id === "chest-wood-realistic-wood-intact")) {
  const id = asset.product_id ?? asset.id;
  const chest = id === "chest-wood";
  const torch = id === "torch-wall";
  const output = join(base, id, "realistic");
  await renderDungeonProp({
    root, model: join(base, asset.glb.lod0), output, profile: id,
    thumbOnly: !chest && !torch, thumbName: chest ? "catalog-thumb.png" : "thumb.png",
    files: chest ? ["thumb.png", "icon.png", "sprites/pixel-sheet.png"] :
      torch ? ["thumb.png", "sprites/idle.png"] : ["thumb.png"],
  });
  if (chest) await copyFile(join(output, "catalog-thumb.png"), join(base, asset.thumb));
  console.log(`Rendered ${id}`);
}
