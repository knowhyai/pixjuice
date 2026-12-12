// Shared deterministic Dark Fantasy Pixel UI palette definitions.
// Used both by scripts/generate-ui-kit.mjs (master Obsidian Ember PNGs)
// and the browser Canvas nearest-neighbor live recolor workshop.

export const UI_KIT_CATEGORIES = [
  "bars",
  "panels",
  "slots",
  "buttons",
  "badges",
  "overlays",
];

// Master palette color slots (Obsidian Ember).
// Every opaque pixel in every generated PNG uses strictly one of these 33 exact RGB values
// so client-side palette remapping is 100% lossless with zero anti-aliasing haloing.
export const PALETTE_KEYS = [
  "ink",
  "stone0", "stone1", "stone2", "stone3", "stone4",
  "metal0", "metal1", "metal2", "metal3",
  "gold0", "gold1", "gold2", "gold3",
  "accent0", "accent1", "accent2", "accent3",
  "mana0", "mana1", "mana2", "mana3",
  "ok0", "ok1", "ok2", "ok3",
  "scroll0", "scroll1", "scroll2", "scroll3",
  "xp0", "xp1", "xp2",
];

export const UI_KIT_PALETTES = [
  {
    id: "obsidian-ember",
    swatches: ["#1b1826", "#cfa044", "#e33b56", "#3a8be0"],
    names: {
      en: "Obsidian Ember",
      zh: "黑曜余烬",
      ja: "黒曜エンバー",
      ko: "흑요 엠버",
      es: "Obsidiana Brasa",
    },
    colors: {
      ink: "#09080e",
      stone0: "#12101a", stone1: "#1b1826", stone2: "#272336", stone3: "#3a354e", stone4: "#575070",
      metal0: "#231f2e", metal1: "#3e384f", metal2: "#625b78", metal3: "#958eb0",
      gold0: "#5a3b14", gold1: "#946522", gold2: "#cfa044", gold3: "#f5d87e",
      accent0: "#6e1124", accent1: "#b31e3b", accent2: "#e33b56", accent3: "#ff8fa0",
      mana0: "#132d63", mana1: "#2255a8", mana2: "#3a8be0", mana3: "#8fd4ff",
      ok0: "#134d2e", ok1: "#23854d", ok2: "#3ec273", ok3: "#96f2b5",
      scroll0: "#6b563a", scroll1: "#9e835c", scroll2: "#ccb389", scroll3: "#ebe0c4",
      xp0: "#8c4b0e", xp1: "#d6881c", xp2: "#ffd15c",
    },
  },
  {
    id: "arcane-violet",
    swatches: ["#1a142d", "#b58cff", "#df48c6", "#58c9ff"],
    names: {
      en: "Arcane Violet",
      zh: "秘法紫晶",
      ja: "アーケイン紫",
      ko: "비전 바이올렛",
      es: "Violeta Arcano",
    },
    colors: {
      ink: "#090612",
      stone0: "#120d21", stone1: "#1c1530", stone2: "#2a2045", stone3: "#3f3263", stone4: "#5f4d8c",
      metal0: "#251d3d", metal1: "#443766", metal2: "#6c5b99", metal3: "#a596cf",
      gold0: "#4c2c7a", gold1: "#7b4cb8", gold2: "#b58cff", gold3: "#e5d4ff",
      accent0: "#6b155f", accent1: "#ad2696", accent2: "#df48c6", accent3: "#ff9eef",
      mana0: "#16386b", mana1: "#2769b3", mana2: "#58c9ff", mana3: "#b5eaff",
      ok0: "#1a5254", ok1: "#2c8c89", ok2: "#4cd1c4", ok3: "#a6fff3",
      scroll0: "#5a4d70", scroll1: "#8574a3", scroll2: "#b6a7d1", scroll3: "#e3daf2",
      xp0: "#7a308c", xp1: "#ba52d1", xp2: "#f39eff",
    },
  },
  {
    id: "frost-cyan",
    swatches: ["#121d2b", "#7cd4f0", "#38b2e8", "#7cf2d8"],
    names: {
      en: "Frost Cyan",
      zh: "冰霜苍青",
      ja: "フロスト青",
      ko: "프로스트 시안",
      es: "Escarcha Cian",
    },
    colors: {
      ink: "#060c14",
      stone0: "#0d1621", stone1: "#142130", stone2: "#1f3247", stone3: "#314b66", stone4: "#4d6f91",
      metal0: "#1c2c3d", metal1: "#364f69", metal2: "#5b7d9e", metal3: "#98bad9",
      gold0: "#2b5873", gold1: "#4a8cb0", gold2: "#7cd4f0", gold3: "#ccf4ff",
      accent0: "#164c78", accent1: "#237db8", accent2: "#38b2e8", accent3: "#9be4ff",
      mana0: "#153d6e", mana1: "#2969ad", mana2: "#5ba4f5", mana3: "#b8dcff",
      ok0: "#13524d", ok1: "#208c81", ok2: "#47d4c0", ok3: "#a8fff0",
      scroll0: "#4b5e70", scroll1: "#758ea6", scroll2: "#a8c1d6", scroll3: "#dcebf7",
      xp0: "#2e6d99", xp1: "#58b0de", xp2: "#b0edff",
    },
  },
  {
    id: "venom-emerald",
    swatches: ["#132119", "#94b856", "#3cd16e", "#a8e645"],
    names: {
      en: "Venom Emerald",
      zh: "剧毒翡翠",
      ja: "ヴェノム翠",
      ko: "베놈 에메랄드",
      es: "Esmeralda Veneno",
    },
    colors: {
      ink: "#060d09",
      stone0: "#0d1712", stone1: "#15241c", stone2: "#20362a", stone3: "#31523f", stone4: "#4b755d",
      metal0: "#1e2e24", metal1: "#375242", metal2: "#5b7d68", metal3: "#8fb59d",
      gold0: "#4a591e", gold1: "#758c30", gold2: "#a4bf49", gold3: "#ddf28d",
      accent0: "#15592f", accent1: "#24964e", accent2: "#3cd16e", accent3: "#9effbd",
      mana0: "#174a4d", mana1: "#277d80", mana2: "#47bcc0", mana3: "#a3f5f7",
      ok0: "#2c5e17", ok1: "#4d9c25", ok2: "#7ee038", ok3: "#c9ff99",
      scroll0: "#545e47", scroll1: "#7d8c6b", scroll2: "#b0bf9b", scroll3: "#dfe8d1",
      xp0: "#636e15", xp1: "#a2b524", xp2: "#e8fa61",
    },
  },
  {
    id: "gilded-sun",
    swatches: ["#241a14", "#f0b842", "#e85d2a", "#ffd966"],
    names: {
      en: "Gilded Sun",
      zh: "圣金曜阳",
      ja: "ギルドサン",
      ko: "길디드 선",
      es: "Sol Dorado",
    },
    colors: {
      ink: "#120b07",
      stone0: "#1c130e", stone1: "#291c15", stone2: "#3d2a20", stone3: "#593e30", stone4: "#7d5b48",
      metal0: "#33251d", metal1: "#574133", metal2: "#856752", metal3: "#bd9c82",
      gold0: "#78490c", gold1: "#bd7c1a", gold2: "#f0b842", gold3: "#fff0a6",
      accent0: "#85250e", accent1: "#c74018", accent2: "#f06529", accent3: "#ffad7a",
      mana0: "#1c4a73", mana1: "#2f7ab3", mana2: "#55b5ed", mana3: "#b0e6ff",
      ok0: "#2e5e22", ok1: "#4c9436", ok2: "#74cc54", ok3: "#beffa3",
      scroll0: "#7a5e3c", scroll1: "#b08e5f", scroll2: "#dec08e", scroll3: "#faecd2",
      xp0: "#99530c", xp1: "#e3911e", xp2: "#ffe169",
    },
  },
];

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function buildPaletteLut(targetPaletteId) {
  const master = UI_KIT_PALETTES[0];
  const target = UI_KIT_PALETTES.find(p => p.id === targetPaletteId) ?? master;
  const map = new Map();
  for (const key of PALETTE_KEYS) {
    const [mr, mg, mb] = hexToRgb(master.colors[key]);
    const [tr, tg, tb] = hexToRgb(target.colors[key]);
    map.set((mr << 16) | (mg << 8) | mb, [tr, tg, tb]);
  }
  return map;
}
