import { gameViews } from "./assets/game-views.mjs";
import { SITE_URL } from "./site-origin.mjs";
import { CRAFTS, type Engine, type HUD_ELEMENTS, type SPRITE_CATEGORIES } from "./mcp-contract.ts";

type Craft = typeof CRAFTS[number];
const crafts: Record<Craft, { title: string; parameters: Record<string, unknown>; code: string; guard: string }> = {
  "palette-ramp-hue-shift": {
    title: "Palette ramp hue shift",
    parameters: { colorSpace: "sRGB HSL", hueDegrees: [224, 218, 25, 35, 43], saturationPercent: [24, 20, 25, 34, 42],
      lightnessPercent: [13, 25, 42, 63, 84], highlightCoverageMax: .12 },
    code: "const ramp = ['hsl(224 24% 13%)', 'hsl(218 20% 25%)', 'hsl(25 25% 42%)', 'hsl(35 34% 63%)', 'hsl(43 42% 84%)'];",
    guard: "Quantize to five values, keep the cool shadows distinct on a grayscale preview, and reserve warm highlights for top-left planes.",
  },
  "pixel-perfect-scaling": {
    title: "Pixel-perfect scaling",
    parameters: { logicalSizePx: [320, 180], smallestScale: 1, minViewportPx: [320, 180], smoothing: false, atlasGutterPx: 2 },
    code: `// Measure the available backing-store size. Letterbox the integer-scaled logical canvas.
const scale = Math.max(1, Math.floor(Math.min(width / 320, height / 180)));
ctx.imageSmoothingEnabled = false;
ctx.drawImage(logicalCanvas, Math.floor((width - 320 * scale) / 2), Math.floor((height - 180 * scale) / 2), 320 * scale, 180 * scale);`,
    guard: "Use a smaller logical viewport if scale 1 cannot fit. Match the backing store to device pixels and reapply smoothing=false after resize.",
  },
  "additive-glow-discipline": {
    title: "Additive glow discipline",
    parameters: { coreRadiusPx: 2, ringWidthPx: 1, ringAlpha: .16, maxAdditiveLayers: 1, bloom: false },
    code: `ctx.save();
ctx.globalCompositeOperation = "lighter";
ctx.globalAlpha = 0.16;
ctx.drawImage(onePixelGlowRing, Math.round(x), Math.round(y));
ctx.restore();`,
    guard: "Keep the opaque core on its normal-alpha pass. Cap overlapping rings at one per pixel and check a white background for clipped or invisible silhouettes.",
  },
  "sprite-outline-contrast": {
    title: "Sprite outline contrast",
    parameters: { outlineWidthPx: 1, shadowHsl: [228, 26, 15], litEdgeHsl: [37, 24, 46], litEdgeCoverageMax: .25 },
    code: `// GLSL: source PNG, point sampler, aligned to texel centers.
float neighbor = max(max(texture(s, uv + vec2(texel.x, 0)).a, texture(s, uv - vec2(texel.x, 0)).a),
                     max(texture(s, uv + vec2(0, texel.y)).a, texture(s, uv - vec2(0, texel.y)).a));
vec4 outlined = pixel.a > 0.0 ? pixel : vec4(ink, step(0.5, neighbor));`,
    guard: "Pad each atlas frame by two empty texels for shader outlines. At 1× remove isolated jaggies and dark seams along lit top-left edges.",
  },
  "looping-frame-cadence": {
    title: "Looping frame cadence",
    parameters: { fps: 12, frameCount: 8, durationMs: 2000 / 3, duplicateEndFrame: false, cellPx: 64, atlasWidthPx: 512 },
    code: `/* Apply to a fixed 64×64 logical-pixel viewport with an eight-cell horizontal sheet. */
.sprite-loop { image-rendering: pixelated; animation: sprite-loop 666.667ms steps(8, end) infinite; }
@keyframes sprite-loop { to { background-position: -512px 0; } }`,
    guard: "Compare the frame 7-to-0 change against the other changes. Preserve the pivot and avoid repeated frames at the seam. Show a static frame for reduced motion.",
  },
  "audio-hitstop-sync": {
    title: "Audio and hitstop sync",
    parameters: { onsetOffsetMs: 0, scheduleLeadMs: 3, leadingSilenceMaxMs: 5, attackMs: 2, releaseMs: 65, highpassHz: 65,
      voiceCap: 3, hitstopClock: "unscaled", targetLufs: { ui: -24, movementPickup: -20, combatMagic: -16 } },
    code: `// Confirm damage first. Use a running AudioContext and a decoded buffer.
const at = audioContext.currentTime + 0.003;
const voice = audioContext.createBufferSource();
const env = audioContext.createGain();
voice.buffer = clip;
voice.connect(env).connect(bus);
env.gain.setValueAtTime(0, at);
env.gain.linearRampToValueAtTime(0.8, at + 0.002);
env.gain.exponentialRampToValueAtTime(0.001, at + 0.067);
voice.start(at);
voice.stop(at + 0.067);`,
    guard: "Use a trimmed short impact clip for this envelope. Keep device output latency in mind when auditioning, dedupe contact IDs, and retain input buffering through hitstop.",
  },
};
export const pixelCraft = (slug: Craft) => ({ slug, ...crafts[slug] });

type HudElement = typeof HUD_ELEMENTS[number];
type Keyframe = { atMs: number; values: Record<string, number>; easingToNext?: string };
type Hud = { tracks: Record<string, Keyframe[]>; implementation: string; reducedMotion: string };
const key = (atMs: number, values: Record<string, number>, easingToNext?: string): Keyframe => ({ atMs, values, easingToNext });
const out = "cubic-bezier(0.16, 1, 0.3, 1)";
const linear = "linear";
const hud: Record<HudElement, Hud> = {
  "boss-hp-bar": {
    tracks: {
      hpFill: [key(0, { hpRatio: 1 }, "step-start"), key(1, { hpRatio: 0 })],
      damageTrail: [key(0, { hpRatio: 1 }), key(110, { hpRatio: 1 }, out), key(360, { hpRatio: 0 })],
      highlight: [key(0, { opacity: .6 }, linear), key(70, { opacity: 0 })],
    },
    implementation: "Map each hpRatio from oldHP (1) to newHP (0). Set the solid fill in the damage callback. Snap filled width in logical pixels and retarget the trail from its current width during a combo.",
    reducedMotion: "Set both widths immediately and retain the numeric HP update.",
  },
  "damage-numbers": {
    tracks: { glyph: [key(0, { yPx: 0, opacity: 1 }, out), key(135, { yPx: -16, opacity: 1 }, linear),
      key(280, { yPx: -23, opacity: .9 }, linear), key(480, { yPx: -30, opacity: 0 })] },
    implementation: "Rasterize the bitmap glyphs at 1× and snap the y offset each render. Use a tinted shadow 1 px below the baseline and stack overlapping numbers 10 logical px apart.",
    reducedMotion: "Hold the number in place for 400 ms, then remove it.",
  },
  "loot-pickup": {
    tracks: { icon: [key(0, { yPx: 4, opacity: 0 }, out), key(90, { yPx: -2, opacity: 1 }, out),
      key(175, { yPx: 0, opacity: 1 }), key(620, { yPx: 0, opacity: 1 }, linear), key(790, { yPx: 0, opacity: 0 })] },
    implementation: "Keep the icon path in HUD space. Increment the count at confirmed pickup and display a plus prefix. Retain a dedicated 4 px inset around the icon.",
    reducedMotion: "Show the count and a static icon for 790 ms.",
  },
  "level-up-banner": {
    tracks: { banner: [key(0, { yPx: -12, opacity: 0 }, out), key(180, { yPx: 0, opacity: 1 }),
      key(1380, { yPx: 0, opacity: 1 }, linear), key(1580, { yPx: 0, opacity: 0 })] },
    implementation: "Bind the banner to a HUD safe area. Hold the title long enough to read and keep it outside the reticle and interaction targets.",
    reducedMotion: "Present the banner in place for 1580 ms and remove it.",
  },
  "inventory-slot": {
    tracks: { icon: [key(0, { yPx: 0 }, out), key(65, { yPx: 2 }, out), key(155, { yPx: 0 })],
      outline: [key(0, { opacity: .9 }), key(65, { opacity: .9 }, linear), key(225, { opacity: .32 })] },
    implementation: "Keep slot bounds stable. Animate only its icon and overlay outline. Draw a separate persistent keyboard focus ring.",
    reducedMotion: "Update the static selection outline immediately.",
  },
  "button-press": {
    tracks: { face: [key(0, { yPx: 2 }), key(65, { yPx: 2 }, out), key(145, { yPx: 0 })] },
    implementation: "Hold the face at y=2 while pressed. Begin the 80 ms return on release and keep the hit area anchored. Handle pointer cancel and keyboard release.",
    reducedMotion: "Toggle a contrasting inset immediately during the press.",
  },
};

const enginePixels: Record<Engine, string> = {
  godot: "Set CanvasItem texture_filter to NEAREST. Use a separate CanvasLayer and snap the displayed Control position and size.",
  unity: "Use Point filtering, a fixed reference resolution and Pixel Perfect Canvas. Align final RectTransform bounds to logical pixels.",
  phaser: "Set pixelArt and roundPixels true and draw HUD in its own scene or camera with scrollFactor 0.",
  canvas: "Set imageSmoothingEnabled=false after every resize. Scale the backing-store presentation by an integer with centered letterboxing.",
};

export function hudJuice(element: HudElement, engine: Engine) {
  return {
    element, engine, clock: "unscaled milliseconds", ...hud[element],
    pixelSnapping: {
      formula: "displayPx = Math.round(logicalPx) * integerScale",
      devicePixels: "Use one uniform integer scale in both axes. Snap each motion step after easing and draw text upright with fixed glyph sizes.",
      filter: "nearest", atlasGutterPx: 2, engineSetup: enginePixels[engine],
      antiBlur: "Avoid CSS blur, animated raster scaling and fractional parent transforms. At small viewports switch layout or logical resolution, then integer-scale again.",
    },
  };
}

const cameraUses = {
  "front-ortho": ["Front orthographic", "Flat facade with no visible roof; side-scroller props."],
  "low-angle": ["Low-angle perspective", "Hero shot looking from below; landmarks and bosses."],
  "topdown-30": ["Front elevated 30°", "Front and top, with no side face; top-down RPG."],
  "iso-standard": ["True isometric", "Balanced front, right and top; match the projected ground grid. A strict 2:1 tile diamond uses dimetric projection."],
  "iso-low-20": ["45° low elevation", "Front and side emphasized; town-building facades."],
  "iso-high-60": ["45° high elevation", "Roof and ground footprint emphasized; strategy camera."],
};
export const perspectives = gameViews.map(view => ({
  ...view, title: cameraUses[view.id as keyof typeof cameraUses][0],
  use: cameraUses[view.id as keyof typeof cameraUses][1],
  degrees: true, axes: "+Z front, +X right, +Y up",
}));

const roadmaps: Record<typeof SPRITE_CATEGORIES[number], { title: string; subjects: string[]; states: string[] }> = {
  props: { title: "Props", subjects: ["chest", "barrel", "torch", "potion", "shield"], states: ["idle", "interact", "opened or broken"] },
  buildings: { title: "Buildings", subjects: ["watchtower", "forge", "arch", "shrine"], states: ["intact", "damaged"] },
  mounts: { title: "Mounts", subjects: ["pack horse", "armored steed", "saddle and reins"], states: ["idle", "walk", "gallop", "mount and dismount"] },
  "plants-herbs": { title: "Plants & Herbs", subjects: ["healroot", "nightshade", "moss clump"], states: ["seedling", "grown", "harvested"] },
  "apparel-armor": { title: "Apparel & Armor", subjects: ["shield", "iron cuirass", "leather boots", "traveler cloak"], states: ["ground pickup", "equipped", "damaged"] },
  pets: { title: "Pets", subjects: ["camp cat", "raven", "tame wolf"], states: ["idle", "follow", "sit", "interact"] },
  creatures: { title: "Creatures", subjects: ["cave bat", "armored skeleton", "marsh beast"], states: ["idle", "locomotion", "telegraph", "hit", "defeat"] },
};

export function spriteChecklist(category: keyof typeof roadmaps, view: string, size: number) {
  return {
    nativeSupply: "Native sprites are Dark Fantasy Hand-Painted Semi-Realistic at 64/128px. Retro art requires manual restyling.",
    ...(size < 64 && { downscale: `Optionally downscale a 64px source to ${size}px with nearest-neighbor sampling, then clean up outlines and the palette by hand.` }),
    category, roadmap: roadmaps[category],
    style: {
      name: "Dark Fantasy Hand-Painted Semi-Realistic",
      keyLight: { screenDirection: "top-left", temperatureK: 3500 },
      rimLight: { screenDirection: "rear-right", temperatureK: 7500 },
      materialRules: ["Use desaturated weathered dark oak.", "Use blackened iron with restrained antique brass or gold accents.",
        "Keep ruby, sapphire and emerald values for small focal details.", "Ground each sprite with a soft, consistent contact shadow."],
      referenceAssetIds: ["chest-wood", "barrel-wood", "torch-wall", "potion-health", "knight-shield", "gold-pile"],
    },
    selectedPerspective: perspectives.find(item => item.id === view),
    perspectives,
    outputs: {
      cellPx: size, supportedCellSizesPx: [64, 128], pivot: [.5, 1], directions: [4, 8],
      sheetRule: "Each direction is one column. Use one row per animation frame, equal cells, transparent background and a shared ground pivot.",
      icon: { canvasPx: 128, paddingPx: 12, maxContentPx: 104, anchor: [.5, .5], background: "transparent" },
      other: ["Keep a same-angle neutral reference render for every sprite.", "Keep a common world scale and project ground axis across the entire kit."],
    },
    checklist: [
      { stage: "Blockout", check: "Check silhouettes and ground pivots together in a one-room mockup." },
      { stage: "Lighting", check: "Apply the same top-left key, rim and shadow ramp across each material family." },
      { stage: "Export", check: "Render all six camera variants from the same source and inspect 64 px and 128 px at 1× with nearest filtering." },
      { stage: "Inventory", check: "Center each icon within the 104 px content box, then test the sheet on light and dark HUD backgrounds." },
    ],
    catalogUrl: SITE_URL + (category === "buildings" ? "/free-assets/?type=buildings" : "/free-assets/props/"),
  };
}

const jsonMime = "application/json";
export const resourceTemplates = [
  { uriTemplate: "pixelartvfx://crafts/{slug}", name: "pixel_craft", title: "Pixel craft technique", mimeType: jsonMime },
  { uriTemplate: "pixelartvfx://perspectives/{view}", name: "sprite_perspective", title: "Sprite camera perspective", mimeType: jsonMime },
];
const resources = [
  ...CRAFTS.map(slug => ({ uri: `pixelartvfx://crafts/${slug}`, name: slug, title: crafts[slug].title, data: pixelCraft(slug) })),
  ...perspectives.map(view => ({ uri: `pixelartvfx://perspectives/${view.id}`, name: view.id, title: view.title, data: view })),
];
export const resourceList = resources.map(({ uri, name, title }) => ({ uri, name, title, mimeType: jsonMime }));

export function readResource(uri: unknown) {
  const found = resources.find(item => item.uri === uri);
  return found && { uri: found.uri, mimeType: jsonMime, text: JSON.stringify(found.data) };
}
