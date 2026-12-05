// Sprite maps for the hover previews, drawn as text rows ("." is transparent). A sprite is paired
// with a colour legend, so one shape can play several roles (the knight in red or in steel).

const ink = { o: "#0b0a10" };

export const KNIGHT = [
  "......pp....",
  ".....pp.....",
  "..ooorrro...",
  ".orrrrrrro..",
  ".orrrrrrro..",
  ".offffffro..",
  ".orrrrrrro..",
  "..oooddoo...",
  ".ooodddooo..",
  ".ocddddddo..",
  ".ocddddddo..",
  ".ocddddddo..",
  "..oddo.ddo..",
  "..oddo.ddo..",
  ".ooddo.ooddo",
];
export const KNIGHT_RED = { ...ink, p: "#fff4f6", r: "#ff4d6d", f: "#ffe9ee", d: "#c92d4e", c: "#8f1f3a" };
export const KNIGHT_STEEL = { ...ink, p: "#4cd7ff", r: "#d9d6ea", f: "#1b1a2d", d: "#8f89ad", c: "#3d6fd6" };
export const KNIGHT_SHADOW = { ...ink, p: "#b7aaf5", r: "#9a93c4", f: "#16151f", d: "#5d5688", c: "#7c6fd6" };
export const KNIGHT_TEAL = { ...ink, p: "#dcd8ec", r: "#4cd7ff", f: "#0d3542", d: "#22b8e6", c: "#1f8fb5" };

export const SLIME = [
  "....oooooo....",
  "..oogggggggo..",
  ".ogggwggggggo.",
  ".ogwwgggggego.",
  "oggkgggggkeggo",
  "oggkgggggkeggo",
  "oggggggggggggo",
  "ogggggkkkggggo",
  ".oegggggggggo.",
  "..oooooooooo..",
];
export const SLIME_GREEN = { o: "#0c2a1a", g: "#57e389", e: "#2fae66", k: "#0c2a1a", w: "#c8ffd9" };

// A small adventurer: the yellow block character the movement labs use.
export const HERO = [
  "..ooooo..",
  ".oyyyyyo.",
  ".oykkyko.",
  ".oyyyyyo.",
  ".oymmmyo.",
  "..ooooo..",
  ".oyyyyyo.",
  ".oyyyyyo.",
  "..oy.yo..",
  "..oy.yo..",
  ".ooyo.oy.",
];
export const HERO_YELLOW = { o: "#3a2a05", y: "#ffcc63", k: "#3a2a05", m: "#f59e0b" };
export const HERO_TEAL = { o: "#0d3542", y: "#4cd7ff", k: "#0d3542", m: "#22b8e6" };

// A gun for the reload preview, muzzle to the right.
export const PISTOL = [
  "oooooooo",
  "ossssss.",
  "osssssso",
  "oodooooo",
  ".odo....",
  ".odo....",
  ".ooo....",
];
export const GUN = { o: "#0b0a10", s: "#cfcbe2", d: "#8f6a3a" };

// A wooden chest (closed).
export const CHEST = [
  ".oooooooooooo.",
  "obbbbbbbbbbbbo",
  "obwwwwwwwwwwbo",
  "obbbbbbbbbbbbo",
  "oooooooooooooo",
  "obbbbbbobbobbo",
  "obgggggoggogbo",
  "obbbbbbobbobbo",
  "obbbbbbbbbbbbo",
  ".oooooooooooo.",
];
export const CHEST_WOOD = { o: "#1a1008", b: "#8a5a2b", w: "#a8703a", g: "#ffcc63" };

// Item icons for upgrade cards and loot reels (12×12 frames).
export const ICON_SWORD = [
  ".........ww..",
  "........www..",
  ".......www...",
  "......www....",
  ".w...www.....",
  ".ww.www......",
  "..wwww.......",
  "..gww........",
  ".gggg........",
  "gg..gg.......",
  ".....gg......",
];
export const ICON_SWORD_C = { w: "#e8e6f2", g: "#ffcc63" };
export const ICON_POTION = [
  "....oooo....",
  "....orro....",
  "....orro....",
  "...orrrro...",
  "..orrrrrro..",
  ".orrwwrrrro.",
  ".orrwrrrrro.",
  ".orrrrrrrro.",
  ".orrrrrrrro.",
  "..orrrrrro..",
  "...oooooo...",
];
export const ICON_POTION_C = { o: "#2a0c16", r: "#ff4d6d", w: "#ffd9e0" };
export const ICON_BOW = [
  "..wwww......",
  ".w....w.....",
  "w......w....",
  "w.......w...",
  "w........w..",
  "w..........w",
  "w..........w",
  "w........w..",
  "w.......w...",
  "w......w....",
  ".w....w.....",
  "..wwww......",
];
export const ICON_BOW_C = { w: "#c9a26a" };
export const ICON_SHIELD = [
  ".oooooooooo.",
  "occcccccccco",
  "occwwcccccco",
  "occwwcccccco",
  "occwwcccccco",
  "occcccccccco",
  ".occcccccco.",
  "..occcccco..",
  "..occcccco..",
  "...occco....",
  "....ooo.....",
  ".....o......",
];
export const ICON_SHIELD_C = { o: "#0d3542", c: "#4cd7ff", w: "#dcd8ec" };
export const ICON_GEM = [
  "............",
  "...cccccc...",
  "..cwcccccc..",
  ".cwwcccccccc",
  ".ccccccccccc",
  "..ccccccccc.",
  "...ccccccc..",
  "....ccccc...",
  ".....ccc....",
  "......c.....",
];
export const ICON_GEM_C = { c: "#b7aaf5", w: "#ffffff" };
export const ICON_FIRE = [
  "......r.....",
  ".....rr.....",
  "....rrrr....",
  "...rryrr....",
  "...ryyyrr...",
  "..rryyyyr...",
  "..ryywwyr...",
  ".rryywwyyr..",
  ".ryyywwyyr..",
  ".rryyyyyrr..",
  "..rrrryrr...",
];
export const ICON_FIRE_C = { r: "#ff4d6d", y: "#ffcc63", w: "#fff7d6" };
export const ICON_SKULL = [
  ".wwwwwwwwww.",
  "wwwwwwwwwwww",
  "wwwwwwwwwwww",
  "ww..wwww..ww",
  "wkkkwwwwkkkw",
  "wkkkwwwwkkkw",
  "ww..wwww..ww",
  "wwwwwwwwwwww",
  ".wwwwwwwwww.",
  "..ww.www.ww.",
  "..wwwwwwww..",
];
export const ICON_SKULL_C = { w: "#e8e6f2", k: "#1b1a2d" };
export const ICON_HEART = [
  "............",
  ".rr....rr...",
  "rrrr..rrrr..",
  "rrwrrrrrrrr.",
  "rrwrrrrrrrr.",
  "rrrrrrrrrrr.",
  ".rrrrrrrrr..",
  "..rrrrrrr...",
  "...rrrrr....",
  "....rrr.....",
  ".....r......",
];
export const ICON_HEART_C = { r: "#ff4d6d", w: "#ffd9e0" };
export const ICON_STAR = [
  ".....gg.....",
  ".....gg.....",
  "....gggg....",
  "gggggggggggg",
  ".gggggggggg.",
  "..gggggggg..",
  "...gggggg...",
  "..ggg..ggg..",
  ".gg......gg.",
];
export const ICON_STAR_C = { g: "#ffcc63" };
export const ICON_BOOTS = [
  "............",
  ".cc....cc...",
  ".cc....cc...",
  ".cc....cc...",
  ".cc....cc...",
  ".cc....cc...",
  ".ccc...ccc..",
  ".cccc..cccc.",
  "............",
];
export const ICON_BOOTS_C = { c: "#57e389" };
export const ICON_PISTOL = [
  "............",
  "............",
  ".oooooooooo.",
  ".ossssssssso",
  ".ossssssssso",
  "..oooooooo..",
  "...oso......",
  "...oso......",
  "...oso......",
  "..oooo......",
];
export const ICON_PISTOL_C = { o: "#0b0a10", s: "#cfcbe2" };

export const TROPHY = [
  "....gggg....",
  "....gwwg....",
  "....gggg....",
  ".....gg.....",
  ".....gg.....",
  "....gggg....",
  "...gggggg...",
];
export const TROPHY_C = { g: "#ffcc63", w: "#fff7d6" };

/** Everything an icon needs: rows plus its legend. */
export const ICONS = {
  sword: [ICON_SWORD, ICON_SWORD_C], potion: [ICON_POTION, ICON_POTION_C], bow: [ICON_BOW, ICON_BOW_C],
  shield: [ICON_SHIELD, ICON_SHIELD_C], gem: [ICON_GEM, ICON_GEM_C], fire: [ICON_FIRE, ICON_FIRE_C],
  skull: [ICON_SKULL, ICON_SKULL_C], heart: [ICON_HEART, ICON_HEART_C], star: [ICON_STAR, ICON_STAR_C],
  boots: [ICON_BOOTS, ICON_BOOTS_C], pistol: [ICON_PISTOL, ICON_PISTOL_C],
};
