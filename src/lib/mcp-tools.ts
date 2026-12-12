import { TOOLS, type COMBAT_ACTIONS, type CRAFTS, type HUD_ELEMENTS, SPRITE_CATEGORIES, type Engine, type VfxTarget } from "./mcp-contract.ts";
import { combatHitFeel } from "./mcp-combat.ts";
import { synonyms, soundTerms } from "./mcp-concepts.ts";
import { clarifyBrief } from "./mcp-discovery.ts";
import { hudJuice, pixelCraft, spriteChecklist } from "./mcp-pixel-craft.ts";
import type { SandboxParams, SandboxPresetId } from "../feel/sandbox-params.ts";

type Row = { aliases?: string[]; id: string; title: string; zh?: string; tags?: string[]; description?: string; pageUrl: string };
type AssetType = "2d" | "3d" | "icon" | "sfx";
type Asset = Row & {
  downloads: Partial<Record<AssetType, string>>;
  views?: Record<string, string>;
  viewsBySize?: Record<string, Record<string, string>>;
  previewUrl?: string;
  bundleUrl?: string;
  category: string;
  style?: string;
  origin?: string;
  model?: string;
  license: string;
  licenseUrl: string;
  noticeUrl?: string;
  durationSeconds?: number;
  loop?: boolean;
  loopPoints?: unknown;
  author?: string;
  dimensions?: { width: number; height: number };
  nineSlice?: { left: number; right: number; top: number; bottom: number };
  sliceable?: boolean;
};
type Vfx = Row & { kind: string; parameters: unknown };
type Page = Row & { type: string };
type FeelIndex = {
  presets: Record<SandboxPresetId, SandboxParams>;
  sliders: unknown;
  flashColors: Record<string, string>;
  referenceFps: number;
  shakeFloor: number;
  squashSpring: { stiffness: number; damping: number };
  pitchJitterRatio: [number, number];
  pageUrl: string;
  trail: unknown;
};
type Indexes = { assets: Asset[]; vfx: Vfx[]; feel: FeelIndex; pages: Page[] };
export type ReadIndex = <K extends keyof Indexes>(name: K) => Promise<Indexes[K]>;

const stop = new Set(["a", "an", "and", "for", "in", "of", "the", "to", "with", "game", "effects"]);
const generic = new Set(["sfx", "audio", "sound", "pixel", "icon", "asset", "template", "guide"]);
const words = (value: string) => value.normalize("NFKC").toLowerCase().match(/[a-záéíóúüñ0-9]+|[\p{Script=Han}]+|[\p{Script=Hangul}]+|[\p{Script=Katakana}ー]+/gu) ?? [];
const stem = (word: string) => word.length > 4 ? word.replace(/s$/, "") : word;

function terms(query: string): string[][] {
  const groups = words(soundTerms(query)).filter(word => !stop.has(word)).flatMap(word => {
    if (!/\p{Script=Han}/u.test(word)) return [[stem(word)]];
    // Consume multi-character phrases first, then look for individual concepts.
    let remainder = word;
    const matches: string[][] = [];
    for (const [term, alternatives] of Object.entries(synonyms)) {
      if (!remainder.includes(term)) continue;
      matches.push([term, ...alternatives.map(stem)]);
      remainder = remainder.replaceAll(term, " ");
    }
    return [...matches, ...remainder.split(/\s+/).filter(s => s.length >= 2).map(s => [s])];
  });
  return groups.filter((group, i) => !groups.slice(0, i).some(previous => previous[0] === group[0]));
}

function near(a: string, b: string): boolean {
  if (!/^[a-z]{4,}$/.test(a) || !/^[a-z]{4,}$/.test(b) || a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
  if (a.length > b.length) return near(b, a);
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

function rank<T extends Row>(rows: T[], query: string): T[] {
  if (!query.trim()) return rows;
  const groups = terms(query);
  const phrase = words(query).join(" ");
  return rows.map(row => {
    const name = words(`${row.id} ${row.title} ${row.zh ?? ""}`).map(stem);
    const tags = words([...(row.tags ?? []), ...(row.aliases ?? [])].join(" ")).map(stem);
    const description = words(row.description ?? "").map(stem);
    const exact = [row.id, row.title, row.zh].some(value => value && words(value).join(" ") === phrase);
    const score = groups.reduce((sum, alternatives) => sum + Math.max(...alternatives.map(term => {
      const weight = generic.has(term) ? 0.35 : 1;
      const matches = (candidate: string) => candidate === term || (/\p{Script=Han}/u.test(term) && candidate.includes(term));
      if (name.some(matches)) return 10 * weight;
      if (tags.some(matches)) return 6 * weight;
      if (description.some(matches)) return 2 * weight;
      if (name.some(candidate => near(term, candidate))) return 3 * weight;
      return 0;
    })), exact ? 35 : 0);
    return { row, score };
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score).map(item => item.row);
}

const engineUsage: Record<VfxTarget, string> = {
  godot: "Export SpriteFrames, then assign the resource to AnimatedSprite2D. Use nearest texture filtering for pixel art.",
  unity: "Export a PNG sheet, slice it by the listed frame size, use Point filtering, and set animation samples to the recipe FPS.",
  phaser: "Export PNG + atlas JSON, load with this.load.atlas, then make an animation at the recipe FPS.",
  canvas: "Export the PNG sheet, disable image smoothing, then step through source rectangles at 1000 / fps milliseconds.",
  css: "Set image-rendering: pixelated. Use one frame-sized element and discrete background-position keyframes from the sheet grid at the listed FPS.",
  shader: "Use nearest filtering and map each frame rectangle to normalized atlas UVs. Preserve the sampled alpha when recoloring RGB.",
};

type Args = Record<string, string | number | Record<string, string>>;
type InputShape = Pick<typeof TOOLS[number]["inputSchema"], "properties" | "required">;
function validate(shape: InputShape, input: unknown): Args {
  if (input === undefined) input = {};
  if (input === null || typeof input !== "object" || Array.isArray(input)) throw new Error("arguments must be an object");
  const args = input as Record<string, unknown>;
  for (const field of shape.required) {
    if (!Object.hasOwn(args, field)) throw new Error(`Missing argument: ${field}`);
  }
  for (const [key, value] of Object.entries(args)) {
    const field = Object.hasOwn(shape.properties, key) ? shape.properties[key] : undefined;
    if (!field) throw new Error(`Unknown argument: ${key}`);
    if (field.type === "integer") {
      if (typeof value !== "number" || !Number.isInteger(value) || value < field.minimum! || value > field.maximum!) {
        throw new Error(`${key} must be an integer from ${field.minimum} to ${field.maximum}`);
      }
    } else if (field.type === "object") {
      if (value === undefined) throw new Error(`${key} must be an object`);
      validate({ properties: field.properties ?? {}, required: [] }, value);
    } else if (typeof value !== "string" || value.length > (field.maxLength ?? 160)
      || (field.enum && !field.enum.includes(value)) || (shape.required.includes(key) && !value.trim())) {
      throw new Error(field.enum ? `${key} must be one of: ${field.enum.join(", ")}` : `${key} must be text (up to ${field.maxLength ?? 160} characters)`);
    }
  }
  return args as Args;
}

function assetResult(asset: Asset, type = "all", view?: string) {
  const { aliases: _aliases, zh, tags, downloads, views, viewsBySize: _viewsBySize, previewUrl, ...metadata } = asset;
  return {
    ...metadata, titleZh: zh, tags,
    downloads: type === "all" ? downloads : { [type]: downloads[type as AssetType] },
    previewUrl: view ? views?.[view] : type === "icon" ? downloads.icon : previewUrl,
    view, viewDownloadUrl: view ? views?.[view] : undefined,
    availableViews: views ? Object.keys(views) : undefined,
  };
}

function vfxResult(recipe: Vfx, engine: VfxTarget) {
  return { ...recipe, engine, usage: recipe.kind === "palette"
    ? "Open the generator link to run this palette and export a recolored sheet. For another particle preset, select it first and then set these core, mid, and edge colors."
    : engineUsage[engine] };
}

function hitCode(engine: Engine, p: SandboxParams, fps: number, pitch: [number, number], flashHex: string): string {
  const ms = p.hitStop.hitstopMs;
  const flash = p.flash.flashFrames / fps;
  const { shakeAmp: amp, shakeDecay: decay, shakeFreq: freq } = p.shake;
  const [min, max] = pitch;
  switch (engine) {
    case "godot": return `# Paste into a Node script. Use Camera2D at zoom 1 for pixel offsets.
func play_hit(camera: Camera2D, victim: CanvasItem, sound: AudioStreamPlayer) -> void:
    var base := camera.offset
    var original := victim.material
    var shader := Shader.new()
    shader.code = """shader_type canvas_item; render_mode unshaded;
      uniform vec4 ink : source_color;
      void fragment() { COLOR = vec4(ink.rgb, COLOR.a * ink.a); }"""
    var flash_material := ShaderMaterial.new()
    flash_material.shader = shader
    flash_material.set_shader_parameter("ink", Color("${flashHex}"))
    var speed := Engine.time_scale
    sound.pitch_scale = randf_range(${min}, ${max})
    sound.play()
    Engine.time_scale = 0.01
    var start := Time.get_ticks_usec()
    var tree := get_tree()
    var t := 0.0
    while t < maxf(${ms / 1000}, log(100.0) / ${decay}.0):
        if t >= ${ms / 1000}:
            Engine.time_scale = speed
        victim.material = flash_material if t < ${flash} else original
        var w := TAU * ${freq}.0 * t
        camera.offset = base + ${amp}.0 * exp(-${decay}.0 * t) * Vector2(sin(w), 0.6 * sin(1.27*w + 1.9))
        await tree.process_frame
        t = (Time.get_ticks_usec() - start) / 1000000.0
    Engine.time_scale = speed
    camera.offset = base
    victim.material = original`;
    case "unity": return `// Inside a MonoBehaviour. Assign the lab’s HitFlash shader to the victim material.
// Pass world units per pixel (1 / pixelsPerUnit at reference scale).
System.Collections.IEnumerator PlayHit(Camera camera, SpriteRenderer victim, AudioSource sound, float unitsPerPixel) {
    var origin = camera.transform.localPosition;
    var original = new MaterialPropertyBlock();
    var flash = new MaterialPropertyBlock();
    victim.GetPropertyBlock(original);
    victim.GetPropertyBlock(flash);
    var speed = Time.timeScale;
    sound.pitch = Random.Range(${min}f, ${max}f);
    sound.Play();
    Time.timeScale = 0f;
    float t = 0f;
    ColorUtility.TryParseHtmlString("${flashHex}", out var flashColor);
    flash.SetColor("_FlashColor", flashColor);
    flash.SetFloat("_FlashAmount", 1f);
    while (t < Mathf.Max(${ms / 1000}f, Mathf.Log(100f) / ${decay}f)) {
        if (t >= ${ms / 1000}f) Time.timeScale = speed;
        victim.SetPropertyBlock(t < ${flash}f ? flash : original);
        float w = 2f * Mathf.PI * ${freq}f * t;
        camera.transform.localPosition = origin + ${amp}f * unitsPerPixel * Mathf.Exp(-${decay}f * t)
            * new Vector3(Mathf.Sin(w), 0.6f * Mathf.Sin(1.27f*w + 1.9f), 0f);
        yield return null;
        t += Time.unscaledDeltaTime;
    }
    Time.timeScale = speed;
    camera.transform.localPosition = origin;
    victim.SetPropertyBlock(original);
}`;
    case "phaser": return `// Phaser 3 with Arcade Physics and Web Audio. Call for a single impact at a time.
function playHit(scene, victim, soundKey) {
  const world = scene.physics.world;
  const camera = scene.cameras.main;
  const scroll = [camera.scrollX, camera.scrollY];
  const wasPaused = world.isPaused;
  const start = performance.now();
  world.pause();
  victim.setTintFill(0x${flashHex.slice(1)});
  scene.sound.play(soundKey, { rate: Phaser.Math.FloatBetween(${min}, ${max}) });
  function render() {
    const t = (performance.now() - start) / 1000;
    if (t >= ${ms / 1000} && !wasPaused) world.resume();
    if (t >= ${flash}) victim.clearTint();
    if (t >= Math.log(100) / ${decay}) {
      camera.setScroll(...scroll);
      scene.events.off('postupdate', render);
      return;
    }
    const w = 2 * Math.PI * ${freq} * t;
    const a = ${amp} * Math.exp(-${decay} * t) / camera.zoom;
    camera.setScroll(scroll[0] + a * Math.sin(w), scroll[1] + 0.6 * a * Math.sin(1.27*w + 1.9));
  }
  scene.events.on('postupdate', render);
}`;
    case "canvas": return `// Hook into your existing frame loop. Skip simulation when freeze is true.
function startHit(audio, now = performance.now()) {
  if (audio) {
    audio.playbackRate = ${min} + Math.random() * ${(max - min).toFixed(3)};
    audio.currentTime = 0;
    audio.play().catch(console.warn);
  }
  return (frameTime = performance.now()) => {
    const t = Math.max(0, (frameTime - now) / 1000);
    const envelope = Math.exp(-${decay} * t);
    const a = envelope >= 0.01 ? ${amp} * envelope : 0;
    const w = 2 * Math.PI * ${freq} * t;
    return {
      freeze: t < ${ms / 1000},
      flashColor: t < ${flash} ? '${flashHex}' : null,
      shakeX: a * Math.sin(w),
      shakeY: 0.6 * a * Math.sin(1.27*w + 1.9),
    };
  };
}`;
  }
}

function feelResult(index: FeelIndex, preset: SandboxPresetId, engine: Engine) {
  const parameters = index.presets[preset];
  return {
    preset, engine, pageUrl: index.pageUrl, parameters,
    referenceFps: index.referenceFps,
    hitstopFrames: Math.round(parameters.hitStop.hitstopMs * index.referenceFps / 1000),
    flashMs: Math.round(1000 * parameters.flash.flashFrames / index.referenceFps),
    shakeSettleMs: Math.round(1000 * Math.log(1 / index.shakeFloor) / parameters.shake.shakeDecay),
    formulas: {
      shakeEnvelope: "exp(-shakeDecay * realSeconds)",
      knockbackVelocity: "velocity *= exp(-knockDamp * simulationDeltaSeconds)",
      squash: { ...index.squashSpring, scale: "s = max(-0.5, displacement); scale = (1 + 0.4 * amount * s, 1 - 0.5 * amount * s)" },
      audioPitchJitterRatio: index.pitchJitterRatio,
    },
    code: hitCode(engine, parameters, index.referenceFps, index.pitchJitterRatio, index.flashColors[parameters.flash.flashColor]),
    integration: "Call on confirmed impact. The snippet covers timing, shake, flash, and audio. Use the linked lab’s engine export for knockback, squash, and sparks. Serialize overlapping hits or use one shared controller.",
  };
}

export async function callTool(name: string, input: unknown, index: ReadIndex): Promise<unknown> {
  const tool = TOOLS.find(item => item.name === name);
  if (!tool) throw new Error("Unknown tool");
  const args = validate(tool.inputSchema, input);
  const query = String(args.query ?? "");
  const target = args.engine ?? "godot";
  const recommend = async (event: string) => {
    const clips = (await index("assets")).filter(row => row.downloads.sfx && row.durationSeconds);
    return rank(clips, event).slice(0, 3).map(row => ({
      id: row.id, pageUrl: row.pageUrl, wav: row.downloads.sfx, license: row.license,
      ...(row.origin ? { origin: row.origin, licenseUrl: row.licenseUrl } : {}),
    }));
  };
  const recommendUi = async (queryText: string) => {
    const uiRows = (await index("assets")).filter(row => row.style === "dark-fantasy-pixel" && row.nineSlice);
    return rank(uiRows, queryText).slice(0, 3).map(row => ({
      id: row.id, title: row.title, pageUrl: row.pageUrl, png: row.downloads["2d"],
      bundleUrl: row.bundleUrl, dimensions: row.dimensions, nineSlice: row.nineSlice, license: row.license,
    }));
  };
  switch (name) {
    case "search_free_assets": {
      const type = String(args.type ?? "all");
      const view = args.view as string | undefined;
      const assets = (await index("assets")).filter(asset =>
        (type === "all" || asset.downloads[type as AssetType]) && (!view || asset.views?.[view]));
      const matches = rank(assets, query);
      return { total: matches.length, results: matches.slice(0, Number(args.limit ?? 4)).map(row => assetResult(row, type, view)) };
    }
    case "get_vfx_recipe": {
      const options = (await index("vfx")).filter(row => !args.kind || args.kind === "all" || row.kind === args.kind);
      const matches = rank(options, query);
      return { total: matches.length, results: matches.slice(0, Number(args.limit ?? 2)).map(row => vfxResult(row, target as VfxTarget)) };
    }
    case "get_game_feel_recipe": {
      const feel = await index("feel");
      const queryTerms = terms(query).flat();
      const preset = (args.preset ?? (queryTerms.includes("heavy") ? "heavy" : queryTerms.includes("subtle") ? "subtle" : "crisp")) as SandboxPresetId;
      return { ...feelResult(feel, preset, target as Engine), ranges: feel.sliders, trail: feel.trail };
    }
    case "search_templates_and_guides": {
      const options = (await index("pages")).filter(row => !args.type || args.type === "all" || row.type === args.type);
      const matches = rank(options, query);
      return { total: matches.length, results: matches.slice(0, Number(args.limit ?? 5)) };
    }
    case "clarify_game_juice_brief": {
      const brief = String(args.brief ?? "");
      const plan = clarifyBrief(brief, args.answers as Record<string, string> | undefined);
      if (!brief.trim()) return plan;
      const suggestedUiAssets = await recommendUi(brief);
      return {
        ...plan,
        suggestedSfx: await recommend(brief),
        ...(suggestedUiAssets.length ? { suggestedUiAssets } : {}),
      };
    }
    case "design_combat_hit_feel": {
      const action = args.action as typeof COMBAT_ACTIONS[number];
      const cues = {
        "melee-slash": "sword-hit", "projectile-hit": "plasma-rifle", "boss-slam": "heavy-stomp",
        "parry-block": "shield-shatter", "magic-burst": "dark-charge", "dash-dodge": "warp-jump",
      };
      return { ...combatHitFeel(action, target as Engine), suggestedSfx: await recommend(cues[action]) };
    }
    case "design_ui_hud_juice": {
      const element = args.element as typeof HUD_ELEMENTS[number];
      const cues = {
        "boss-hp-bar": "boss-alarm", "damage-numbers": "hurt", "loot-pickup": "legendary-drop",
        "level-up-banner": "level-up-arpeggio", "inventory-slot": "choice-hover", "button-press": "confirm-chime",
      };
      const uiHints = {
        "boss-hp-bar": "boss hp bar skull",
        "damage-numbers": "tooltip hp bar pips",
        "loot-pickup": "epic slot coin corners",
        "level-up-banner": "hud banner star xp bar",
        "inventory-slot": "inventory slot selected hotbar",
        "button-press": "primary confirm danger button",
      };
      return {
        ...hudJuice(element, target as Engine),
        suggestedSfx: await recommend(cues[element]),
        suggestedUiAssets: await recommendUi(uiHints[element]),
      };
    }
    case "get_pixel_vfx_craft":
      return pixelCraft(args.slug as typeof CRAFTS[number]);
    case "plan_cohesive_sprite_pack": {
      const category = args.category as typeof SPRITE_CATEGORIES[number];
      const view = String(args.view ?? "iso-standard");
      const targetSize = Number(args.size ?? 64);
      const size = String(Math.max(64, targetSize));
      const published = (await index("assets")).filter(asset =>
        asset.style === "realistic" && asset.license === "CC0-1.0" && asset.viewsBySize?.[size]?.[view]);
      const byCategory = (key: string) => published.filter(asset =>
        asset.category === key || (key === "apparel-armor" && asset.id === "knight-shield"));
      const publishedCounts = Object.fromEntries(SPRITE_CATEGORIES.map(key => [key, byCategory(key).length]));
      const matches = rank(byCategory(category), query);
      const sources = matches.slice(0, Number(args.limit ?? 5)).map(asset => ({
        id: asset.id, title: asset.title, pageUrl: asset.pageUrl, license: asset.license, licenseUrl: asset.licenseUrl,
        view, sizePx: Number(size), spriteUrl: asset.viewsBySize![size][view],
        bundleUrl: asset.bundleUrl, iconUrl: asset.downloads.icon, glbUrl: asset.downloads["3d"],
      }));
      const native = targetSize >= 64 && args.style !== "retro";
      return {
        ...spriteChecklist(category, view, targetSize),
        publishedCounts,
        availability: publishedCounts[category] ? "published" : "planning blueprint only",
        nativeMatch: native && matches.length > 0,
        totalMatches: native ? matches.length : 0,
        matches: native ? sources : [],
        ...(!native && { optionalSources: sources }),
      };
    }
    case "compose_juice_pack": {
      const engine = target as Engine;
      const [assets, vfx, feel] = await Promise.all([index("assets"), index("vfx"), index("feel")]);
      const event = String(args.event).trim();
      const genre = String(args.genre).trim();
      const eventTerms = terms(event).flat();
      const relatedQuery = eventTerms.includes("sword") && eventTerms.includes("hit") ? `${event} slash` : event;
      const visuals = rank(vfx.filter(row => row.kind !== "palette"), relatedQuery);
      const relevant = (type: "sfx" | "prop") => {
        const options = assets.filter(row => type === "sfx" ? row.downloads.sfx : row.downloads["2d"]);
        return rank(options, event)[0] ?? rank(options, genre)[0];
      };
      const sound = relevant("sfx");
      const prop = relevant("prop");
      const visual = visuals[0];
      const preset = eventTerms.some(term => ["heavy", "explosion", "critical", "boss"].includes(term)) ? "heavy"
        : eventTerms.some(term => ["pickup", "ui", "footstep"].includes(term)) ? "subtle" : "crisp";
      return {
        genre, event, engine,
        assets: [sound && assetResult(sound, "sfx"), prop && assetResult(prop)].filter(Boolean),
        vfx: visual ? vfxResult(visual, engine) : null,
        feel: feelResult(feel, preset, engine),
        steps: [
          "Import the assets you need and wire playback to the confirmed event only once.",
          visual ? "Export the selected effect and trigger it at the contact or pickup position." : "Choose a visual with get_vfx_recipe using a specific effect or preset name.",
          "Apply the hit recipe on the real-time clock and tune intensity in the linked lab.",
        ],
      };
    }
  }
  throw new Error("Unknown tool");
}
