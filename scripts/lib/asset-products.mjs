import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { zipSync, strToU8 } from "fflate";
import sharp from "sharp";
import { audioCollections } from "../../src/data/assets-catalog.mjs";

export function dungeonProducts(assets, isPublicListing) {
  return assets.filter(asset => isPublicListing(asset) && (asset.icon || asset.id === "chest-wood-realistic-wood-intact"))
    .map(asset => {
      if (asset.icon) return asset;
      return {
        ...asset, id: asset.product_id, icon: "chest-wood/realistic/icon.png",
        sprites: { ...asset.sprites, pixel: "chest-wood/realistic/sprites/pixel-sheet.png" },
      };
    });
}

export async function buildAssetDownloads(outDir, products, audio) {
  const source = "public";
  const downloads = join(outDir, "free-assets/downloads");
  await mkdir(downloads, { recursive: true });

  const props = new Map();
  for (const asset of products) {
    const image = await readFile(join(source, "free-assets", asset.sprites.pixel));
    const frame = `/free-assets/downloads/${asset.id}-64px.png`;
    await sharp(image).extract({ left: 64, top: 0, width: 64, height: 64 }).png().toFile(join(outDir, frame));

    const poster = `/free-assets/downloads/${asset.id}-preview.webp`;
    await sharp(join(source, "free-assets", asset.catalog_thumb ?? asset.thumb))
      .resize(640).webp({ quality: 86 }).toFile(join(outDir, poster));

    const files = [asset.glb.lod0, ...Object.values(asset.sprites), asset.icon, asset.license.file];
    if (asset.game_views?.zip) files.push(asset.game_views.zip);
    const entries = Object.fromEntries(await Promise.all(files.map(async path => [
      path.split("/realistic/")[1], await readFile(join(source, "free-assets", path)),
    ])));
    entries["README.txt"] = strToU8("PixelArtVFX • https://pixelartvfx.com/free-assets/props/\n\n"
      + "Import the GLB in your 3D scene or slice the pixel-sheet.png into eight 64 × 64 cells. "
      + "The sheet starts at the front and turns in 45° steps. The transparent icon is for inventory UI.\n"
      + "See LICENSE.txt for CC0 1.0 Universal.\n");
    const zip = zipSync(entries, { level: 0 });
    await writeFile(join(downloads, `${asset.id}.zip`), zip);
    props.set(asset.id, { frame, poster, href: `/free-assets/downloads/${asset.id}.zip`, bytes: zip.length });
  }

  const sounds = new Map();
  for (const [category, , companion] of audioCollections) {
    const filters = [category, companion?.[0]];
    const clips = audio.items.filter(clip => filters.includes(clip.filter_id) && clip.commercial_use && clip.license_id === "CC0-1.0");
    const entries = {};
    const licensePaths = new Set();
    for (const clip of clips) {
      const ogg = basename(clip.download_path);
      const wav = ogg.replace(/\.ogg$/, ".wav");
      entries[`OGG/${ogg}`] = await readFile(join(source, clip.download_path));
      entries[`WAV/${wav}`] = await readFile(join(source, "audio-scenes/wav", wav));
      licensePaths.add(clip.license_page_path);
      licensePaths.add(clip.pack_license_path);
    }
    for (const path of licensePaths) entries[`licenses/${basename(path)}`] = await readFile(join(source, path));
    const sources = [...new Set(clips.map(clip => `${clip.author} — ${clip.original_pack_title}: ${clip.original_resource_url}`))];
    entries["README.txt"] = strToU8("CC0 1.0 sound effects • https://pixelartvfx.com/free-assets/sounds/\n\n"
      + "The OGG files are the originals. The WAV files are 16-bit PCM decodes of those same clips, "
      + "with their original sample rate and channel count. Both folders contain the same events.\n\n"
      + sources.join("\n") + "\n");
    const zip = zipSync(entries);
    const href = `/free-assets/downloads/${category}-sounds.zip`;
    await writeFile(join(outDir, href), zip);
    sounds.set(category, { clips, href, bytes: zip.length });
  }
  return { props, sounds };
}
