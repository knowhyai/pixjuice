export const propFormats = [
  ["views", asset => Boolean(asset.game_views && asset.sprites?.idle)],
  ["pixel", asset => Boolean(asset.sprites?.pixel)],
  ["glb", asset => Boolean(asset.glb?.lod0)],
];

export function matchesAssetFilters(asset, { category, format, kind }) {
  if (category !== "all" && category !== asset.category) return false;
  if (asset.category !== "props") return format === "all" && kind === "all";
  return (format === "all" || asset.formats.includes(format)) && (kind === "all" || asset.kind === kind);
}
