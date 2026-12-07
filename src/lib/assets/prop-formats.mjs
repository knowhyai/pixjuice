export const propFormats = [
  ["views", asset => Boolean(asset.game_views && asset.sprites?.idle)],
  ["pixel", asset => Boolean(asset.sprites?.pixel)],
  ["glb", asset => Boolean(asset.glb?.lod0)],
];

export const modelCategories = ["props", "buildings"];

export function getCatalogSelection(tabs, formats, kinds, query) {
  const selected = (buttons, key, value) =>
    buttons.find(button => button.dataset[key] === value)?.dataset[key] ?? "all";
  return {
    category: selected(tabs, "filter", query.get("type")),
    format: selected(formats, "formatFilter", query.get("format")),
    kind: selected(kinds, "kindFilter", query.get("kind")),
  };
}

export function matchesAssetFilters(asset, { category, format, kind }) {
  if (category !== "all" && category !== asset.category) return false;
  if (!modelCategories.includes(asset.category)) return format === "all" && kind === "all";
  return (format === "all" || asset.formats.includes(format)) && (kind === "all" || asset.kind === kind);
}
