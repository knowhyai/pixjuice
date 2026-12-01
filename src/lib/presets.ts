// The palette presets shared by the editor's Look menu and the library's batch export: upstream ramps,
// two renamed for the menu ("poison" → toxic, "stone" → mono). `value` is the ?pal= key of a look link.
export const PRESETS: { value: string; label: string }[] = (
  [
    ["fire", "fire"], ["ember", "ember"], ["lava", "lava"], ["ice", "ice"], ["water", "water"],
    ["electric", "electric"], ["volt", "volt"], ["poison", "toxic"], ["holy", "holy"], ["heal", "heal"],
    ["arcane", "arcane"], ["shadow", "shadow"], ["blood", "blood"], ["gold", "gold"], ["leaf", "leaf"],
    ["wood", "wood"], ["earth", "earth"], ["stone", "mono"], ["metal", "metal"], ["bone", "bone"],
    ["neon", "neon"], ["cyber", "cyber"], ["matrix", "matrix"], ["candy", "candy"], ["smoke", "smoke"],
    ["dust", "dust"], ["night", "night"],
  ] as [string, string][]
).map(([value, label]) => ({ value, label }));
