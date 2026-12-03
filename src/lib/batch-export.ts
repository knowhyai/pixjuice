// Batch export: a set of effects, one palette, one ZIP. Every folder holds the same files the editor's
// single-effect exports produce (transparent PNG sheet, Aseprite-style JSON, Godot 4 .tres, Phaser 3
// atlas), rendered through the one pipeline (bareFrames → sheetCanvas/sheetJson, R4-A engine generators)
// and summarized in a top-level manifest.json next to pixelfx's MIT license. Effects are rendered one at
// a time with awaits between frames, so the page stays responsive and a cancel click is honored.

import { actTiming } from "pixelfx";
import { defaultPalette, exportBase, frameCount, type CatalogEntry } from "./fxinfo";
import { bareFrames, canvasToBlob, sheetCanvas, sheetJson } from "./exports";
import { godotSpriteFrames, phaserAtlas, type EngineSheet } from "./engine-exports";
import { sheetLayout } from "./sheet-layout";
import { defaultStyle, type PlayerStyle } from "./player";
import { PIXELFX_LICENSE, PIXELFX_SOURCE } from "./pixelfx-license";
import { SITE_URL } from "./site";
import { makeZip, type ZipEntry } from "./zip";

/** One ZIP holds at most this many effects: each sheet lives in memory while it is packed. */
export const BATCH_LIMIT = 24;
export const BATCH_FORMATS = ["aseprite", "godot", "phaser"] as const;
export type BatchFormat = (typeof BATCH_FORMATS)[number];

export interface BatchOptions {
  /** The ramp every recolorable effect uses, or null to keep each effect's own colors. */
  ramp: string[] | null;
  /** Short file-name tag of the palette ("default", a preset key, "personal"). */
  paletteTag: string;
  /** Display name of the palette as the manifest records it. */
  paletteName: string | null;
  formats: Partial<Record<BatchFormat, boolean>>;
  /** The caller's UI language, recorded in the manifest and README. */
  locale: string;
  /** Localized README.txt text. */
  readme: string;
}

export interface BatchProgress {
  done: number;
  total: number;
  id: string;
  name: string;
  phase: "render" | "encode" | "zip";
  /** While rendering: how many of the effect's frames are done. */
  frame?: number;
  frames?: number;
}

export interface BatchHooks {
  signal?: AbortSignal;
  onProgress?: (progress: BatchProgress) => void;
  /** Frames rendered between two awaits (and cancel checks). */
  yieldEvery?: number;
  /** Test seam: the macrotask the loop yields to. */
  tick?: () => Promise<void>;
}

/** Thrown when the signal aborts; nothing has been downloaded. */
export class BatchCancelled extends Error {
  constructor() {
    super("Batch export cancelled");
    this.name = "AbortError";
  }
}

/** Moves (the "moves" category) are built with chain(): each cue brings its own ramp and the palette
 *  dial never reaches them, so a batch leaves them as they are. Every other effect — acts included —
 *  recolors; tests/batch-export.test.mjs renders all 73 acts with two ramps to prove the split. */
export function isRecolorable(entry: CatalogEntry): boolean {
  return entry.cat !== "moves";
}

/** The look a batch renders an effect with: the shared ramp where it has an effect, the effect's own otherwise. */
export function batchStyle(entry: CatalogEntry, ramp: string[] | null): PlayerStyle {
  return { ...defaultStyle(entry), palette: ramp && isRecolorable(entry) ? ramp : null };
}

/** Add ids to a selection up to the limit; returns what did not fit so the UI can say so. */
export function addToSelection(selected: Set<string>, ids: readonly string[], limit = BATCH_LIMIT): { added: string[]; skipped: string[] } {
  const added: string[] = [], skipped: string[] = [];
  for (const id of ids) {
    if (selected.has(id)) continue;
    if (selected.size >= limit) skipped.push(id);
    else {
      selected.add(id);
      added.push(id);
    }
  }
  return { added, skipped };
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export interface BatchEntryManifest {
  id: string;
  name: string;
  category: string;
  folder: string;
  files: string[];
  frame: { width: number; height: number };
  frames: number;
  fps: number;
  duration: number;
  loop: boolean;
  sheet: { columns: number; rows: number; width: number; height: number; unusedCells: number };
  pivot: [number, number];
  tags: string[];
  palette: { applied: string[] | null; recolored: boolean; default: string[] | null };
  act?: ReturnType<typeof actTiming>;
}

export interface BatchManifest {
  manifest: "pixjuice-batch";
  version: 1;
  generator: { name: string; url: string; source: string; license: string };
  created: string;
  locale: string;
  palette: { mode: "default" | "preset" | "personal"; name: string | null; ramp: string[] | null };
  formats: string[];
  effects: BatchEntryManifest[];
  license: { name: string; file: string; source: string };
}

/** The manifest record of one rendered effect — pure, so tests can check it against the module's meta. */
export function entryManifest(
  entry: CatalogEntry,
  rendered: { n: number; fps: number },
  style: PlayerStyle,
  files: string[],
): BatchEntryManifest {
  const meta = entry.meta;
  const [w, h] = meta.size;
  const grid = sheetLayout(w, h, rendered.n);
  const act = entry.mod.act ? actTiming(entry.mod) : undefined;
  return {
    id: entry.id,
    name: meta.name,
    category: entry.cat,
    folder: entry.id.split("/")[1],
    files,
    frame: { width: w, height: h },
    frames: rendered.n,
    fps: rendered.fps,
    duration: meta.duration,
    loop: !!meta.loop,
    sheet: { columns: grid.cols, rows: grid.rows, width: grid.width, height: grid.height, unusedCells: grid.cols * grid.rows - rendered.n },
    pivot: [meta.origin[0], meta.origin[1]],
    tags: [...(meta.tags ?? [])],
    palette: { applied: style.palette, recolored: isRecolorable(entry) && style.palette !== null, default: defaultPalette(entry) },
    ...(act ? { act } : {}),
  };
}

/** The file name of a batch ZIP: pixjuice-batch-<palette>-<n>fx.zip */
export function batchFilename(tag: string, count: number): string {
  return `pixjuice-batch-${tag.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "default"}-${count}fx.zip`;
}

/** Render one effect's frames, yielding to the event loop and checking the signal every few frames. */
async function renderYielding(entry: CatalogEntry, style: PlayerStyle, hooks: BatchHooks, report: (frame?: number) => void): Promise<{ w: number; h: number; fps: number; n: number; frames: Uint8ClampedArray[] }> {
  const check = () => {
    if (hooks.signal?.aborted) throw new BatchCancelled();
  };
  const pause = hooks.tick ?? tick;
  const every = Math.max(1, hooks.yieldEvery ?? 6);
  const frames = bareFrames(entry, style);
  let step = frames.next(), i = 0;
  while (!step.done) {
    i++;
    if (i % every === 0) {
      check();
      report(i);
      await pause();
    }
    step = frames.next();
  }
  return step.value;
}

/**
 * Build the ZIP. Resolves with the Blob and its manifest; rejects with BatchCancelled when the signal
 * aborts (between frames or between effects — never half-written).
 */
export async function buildBatchZip(
  entries: CatalogEntry[],
  options: BatchOptions,
  hooks: BatchHooks = {},
): Promise<{ blob: Blob; manifest: BatchManifest; filename: string; files: ZipEntry[] }> {
  if (entries.length === 0) throw new Error("Nothing selected");
  if (entries.length > BATCH_LIMIT) throw new Error(`A batch holds at most ${BATCH_LIMIT} effects`);
  const check = () => {
    if (hooks.signal?.aborted) throw new BatchCancelled();
  };
  const pause = hooks.tick ?? tick;
  const enc = new TextEncoder();
  const total = entries.length;
  const formats = options.formats;
  const files: ZipEntry[] = [];
  const manifest: BatchManifest = {
    manifest: "pixjuice-batch",
    version: 1,
    generator: { name: "PixelArtVFX", url: SITE_URL, source: PIXELFX_SOURCE, license: "MIT" },
    created: new Date().toISOString(),
    locale: options.locale,
    palette: {
      mode: options.ramp === null ? "default" : options.paletteTag === "personal" ? "personal" : "preset",
      name: options.paletteName,
      ramp: options.ramp,
    },
    formats: ["png", ...BATCH_FORMATS.filter((f) => formats[f])],
    effects: [],
    license: { name: "MIT License", file: "LICENSE.txt", source: PIXELFX_SOURCE },
  };

  for (const [index, entry] of entries.entries()) {
    check();
    const progress = reporter(hooks, index, total, entry);
    const style = batchStyle(entry, options.ramp);
    const rendered = await renderYielding(entry, style, hooks, (frame) => progress("render", frame));
    check();
    progress("encode");
    const png = new Uint8Array(await (await canvasToBlob(sheetCanvas(rendered))).arrayBuffer());
    const baseName = exportBase(entry);
    const sheet: EngineSheet = { ...rendered, image: `${baseName}.png`, loop: !!entry.meta.loop, pivot: entry.meta.origin };
    const folder = entry.id.split("/")[1];
    const names: string[] = [];
    const add = (file: string, data: Uint8Array | string) => {
      names.push(file);
      files.push({ name: `${folder}/${file}`, data: typeof data === "string" ? enc.encode(data) : data });
    };
    add(`${baseName}.png`, png);
    if (formats.aseprite) add(`${baseName}.json`, JSON.stringify(sheetJson(entry, rendered, sheet.image, style), null, 2));
    if (formats.godot) add(`${baseName}.tres`, godotSpriteFrames(sheet));
    if (formats.phaser) add(`${baseName}.phaser.json`, JSON.stringify(phaserAtlas(sheet), null, 2));
    manifest.effects.push(entryManifest(entry, rendered, style, names));
    await pause(); // let the browser collect the frames before the next effect
  }

  check();
  reporter(hooks, total, total, entries[entries.length - 1])("zip");
  files.unshift(
    { name: "manifest.json", data: enc.encode(JSON.stringify(manifest, null, 2)) },
    { name: "LICENSE.txt", data: enc.encode(PIXELFX_LICENSE) },
    { name: "README.txt", data: enc.encode(options.readme) },
  );
  const blob = makeZip(files);
  return { blob, manifest, filename: batchFilename(options.paletteTag, entries.length), files };
}

/** A progress reporter for one effect at one position: the frame count rides along while rendering. */
function reporter(hooks: BatchHooks, done: number, total: number, entry: CatalogEntry) {
  const frames = frameCount(entry.meta);
  return (phase: BatchProgress["phase"], frame?: number) =>
    hooks.onProgress?.({ done, total, id: entry.id, name: entry.meta.name, phase, frame, frames });
}
