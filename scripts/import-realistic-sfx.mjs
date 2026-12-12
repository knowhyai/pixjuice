#!/usr/bin/env node
/**
 * Reproducible importer & verifier for Realistic Dark-Fantasy SFX (Batch 01, Apache-2.0).
 *
 * Source: OpenMOSS-Team/MOSS-SoundEffect-v2.0 offline 48 kHz / 16-bit mono WAV masters.
 * Usage:
 *   node scripts/import-realistic-sfx.mjs [--source <dir>]
 *   node scripts/import-realistic-sfx.mjs --verify
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_SOURCE = process.env.REALISTIC_SFX_SOURCE || "/Users/m1-pi/NAS/ai_agents/pixelartvfx-sfx-masters/batch-01-realistic";
const DEST_DIR = join(ROOT, "public/sfx-library/realistic");
const MANIFEST_OUT = join(ROOT, "public/sfx-library/realistic-manifest.json");
const CC0_MANIFEST = join(ROOT, "public/sfx-library/manifest.json");

const CATEGORY_MAP = {
  "boss-monsters": "boss-monsters",
  "melee-physics": "melee",
  "ambience-loops": "ambience-weather",
  "magic-elements": "magic",
  "dungeon-mechanisms": "dungeon",
  "footsteps-props": "movement",
};

const EXTRA_TAGS = {
  "dragon-roar-deep": ["dragon", "roar", "boss", "monster", "beast", "creature", "cavern", "foley", "realistic", "apache-2.0"],
  "stone-golem-stomp": ["golem", "stone", "stomp", "boss", "giant", "thud", "impact", "foley", "realistic", "apache-2.0"],
  "lich-whisper-curse": ["lich", "whisper", "curse", "undead", "boss", "spectral", "breath", "foley", "realistic", "apache-2.0"],
  "demon-growl-aggro": ["demon", "growl", "snarl", "aggro", "boss", "monster", "roar", "foley", "realistic", "apache-2.0"],
  "slime-wet-splat": ["slime", "wet", "splat", "ooze", "monster", "blob", "squish", "foley", "realistic", "apache-2.0"],
  "steel-sword-clash-heavy": ["sword", "clash", "steel", "blade", "melee", "combat", "metal", "weapon", "foley", "realistic", "apache-2.0"],
  "shield-parry-ring": ["shield", "parry", "block", "clang", "ring", "iron", "melee", "combat", "foley", "realistic", "apache-2.0"],
  "iron-armor-clank": ["armor", "clank", "plate", "iron", "metal", "knight", "gear", "rattle", "foley", "realistic", "apache-2.0"],
  "arrow-wood-thunk": ["arrow", "bow", "wood", "thunk", "archery", "ranged", "impact", "foley", "realistic", "apache-2.0"],
  "heavy-axe-cleave": ["axe", "cleave", "chop", "timber", "wood", "melee", "weapon", "foley", "realistic", "apache-2.0"],
  "dungeon-torch-fire": ["torch", "fire", "flame", "crackle", "dungeon", "ambience", "loop", "campfire", "foley", "realistic", "apache-2.0"],
  "rain-stone-courtyard": ["rain", "courtyard", "stone", "weather", "water", "ambience", "loop", "foley", "realistic", "apache-2.0"],
  "cave-wind-howl": ["cave", "wind", "howl", "dungeon", "weather", "hollow", "ambience", "loop", "foley", "realistic", "apache-2.0"],
  "tavern-hearth-ambience": ["tavern", "hearth", "campfire", "fireplace", "embers", "fire", "crackle", "ambience", "loop", "foley", "realistic", "apache-2.0"],
  "swamp-bubbles-night": ["swamp", "marsh", "bubbles", "night", "water", "mud", "ambience", "loop", "foley", "realistic", "apache-2.0"],
  "fireball-whoosh-impact": ["fireball", "fire", "whoosh", "spell", "magic", "blast", "explosion", "foley", "realistic", "apache-2.0"],
  "ice-crystal-shatter": ["ice", "crystal", "frost", "shatter", "freeze", "magic", "spell", "glass", "foley", "realistic", "apache-2.0"],
  "thunder-lightning-crack": ["thunder", "lightning", "crack", "storm", "shock", "magic", "spell", "foley", "realistic", "apache-2.0"],
  "arcane-portal-hum": ["arcane", "portal", "vortex", "hum", "warp", "teleport", "magic", "spell", "foley", "realistic", "apache-2.0"],
  "healing-chime-shimmer": ["healing", "heal", "chime", "shimmer", "buff", "holy", "magic", "spell", "foley", "realistic", "apache-2.0"],
  "wooden-chest-creak-open": ["chest", "wood", "creak", "open", "loot", "treasure", "dungeon", "hinge", "foley", "realistic", "apache-2.0"],
  "heavy-stone-door-slide": ["stone", "door", "slide", "grind", "secret", "dungeon", "gate", "mechanism", "foley", "realistic", "apache-2.0"],
  "iron-gate-unlock": ["iron", "gate", "lock", "unlock", "key", "bolt", "dungeon", "mechanism", "foley", "realistic", "apache-2.0"],
  "lever-mechanism-clunk": ["lever", "switch", "mechanism", "clunk", "ratchet", "dungeon", "trap", "foley", "realistic", "apache-2.0"],
  "glass-potion-break": ["potion", "glass", "vial", "bottle", "break", "shatter", "splash", "foley", "realistic", "apache-2.0"],
  "footstep-stone-boot": ["footstep", "step", "boot", "stone", "walk", "movement", "leather", "foley", "realistic", "apache-2.0"],
  "footstep-gravel-crunch": ["footstep", "step", "gravel", "crunch", "walk", "movement", "dirt", "foley", "realistic", "apache-2.0"],
  "footstep-water-splash": ["footstep", "step", "water", "puddle", "splash", "walk", "movement", "foley", "realistic", "apache-2.0"],
  "coin-pouch-drop": ["coin", "pouch", "gold", "bag", "drop", "loot", "clink", "prop", "foley", "realistic", "apache-2.0"],
  "body-fall-leather": ["body", "fall", "collapse", "leather", "thud", "defeat", "death", "foley", "realistic", "apache-2.0"],
};

const sha256 = buf => createHash("sha256").update(buf).digest("hex");

function analyzeWav(buf, label) {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error(`Invalid WAV header: ${label}`);
  }
  const chunks = new Map();
  for (let i = 12; i < buf.length;) {
    const size = buf.readUInt32LE(i + 4);
    chunks.set(buf.toString("ascii", i, i + 4), buf.subarray(i + 8, i + 8 + size));
    i += size + 8 + (size % 2);
  }
  const fmt = chunks.get("fmt ");
  const data = chunks.get("data");
  if (!fmt || !data) throw new Error(`Missing fmt/data chunk: ${label}`);
  const audioFormat = fmt.readUInt16LE(0);
  const channels = fmt.readUInt16LE(2);
  const sampleRate = fmt.readUInt32LE(4);
  const bitDepth = fmt.readUInt16LE(14);
  if (audioFormat !== 1 || channels !== 1 || bitDepth !== 16) {
    throw new Error(`Unexpected PCM format for ${label}: fmt=${audioFormat} ch=${channels} bits=${bitDepth}`);
  }
  const frames = data.length / 2;
  let maxAbs = 0;
  let sumSq = 0;
  let clipping = 0;
  const bins = 40;
  const binPeaks = new Array(bins).fill(0);
  for (let i = 0; i < frames; i++) {
    const raw = data.readInt16LE(i * 2);
    const abs = Math.abs(raw);
    if (abs >= 32767) clipping++;
    if (abs > maxAbs) maxAbs = abs;
    const norm = raw / 32768;
    sumSq += norm * norm;
    const b = Math.min(bins - 1, Math.floor((i * bins) / frames));
    if (abs > binPeaks[b]) binPeaks[b] = abs;
  }
  const peakNorm = Math.max(1e-9, maxAbs / 32768);
  const rmsNorm = Math.sqrt(Math.max(1e-12, sumSq / frames));
  const peaks = binPeaks.map(v => Number((v / Math.max(1, maxAbs)).toFixed(3)));
  return {
    sampleRate,
    channels,
    bitDepth,
    frames,
    dur: Number((frames / sampleRate).toFixed(4)),
    samplePeakDb: Number((20 * Math.log10(peakNorm)).toFixed(4)),
    rmsDb: Number((20 * Math.log10(rmsNorm)).toFixed(4)),
    clippingSamples: clipping,
    peaks,
  };
}

function encodePreview(inputWav, outputPath, format, seed = 1) {
  if (format === "ogg") {
    execFileSync("oggenc", ["-Q", "-q", "4", "-s", String(seed), "-o", outputPath, inputWav], { stdio: "inherit" });
    return;
  }
  const args = ["-y", "-hide_banner", "-loglevel", "error", "-i", inputWav, "-map_metadata", "-1", "-vn", "-ac", "1", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", outputPath];
  execFileSync("ffmpeg", args, { stdio: "inherit" });
}

function verifyEncodedHeader(buf, format, label) {
  if (format === "ogg" && buf.toString("ascii", 0, 4) !== "OggS") {
    throw new Error(`Invalid OGG header: ${label}`);
  }
  if (format === "m4a" && buf.toString("ascii", 4, 8) !== "ftyp") {
    throw new Error(`Invalid M4A header: ${label}`);
  }
}

async function verifyExisting() {
  const cc0 = JSON.parse(await readFile(CC0_MANIFEST, "utf8"));
  const cc0Ids = new Set(cc0.items.map(i => i.id));
  const realistic = JSON.parse(await readFile(MANIFEST_OUT, "utf8"));
  if (realistic.items.length !== 30) throw new Error(`Expected 30 realistic items, found ${realistic.items.length}`);
  let wavBytes = 0, oggBytes = 0, m4aBytes = 0;
  for (const item of realistic.items) {
    if (cc0Ids.has(item.id)) throw new Error(`ID collision with CC0 library: ${item.id}`);
    if (item.license !== "Apache-2.0" || item.origin !== "moss-v2-realistic") {
      throw new Error(`Invalid provenance fields for ${item.id}`);
    }
    for (const fmt of ["wav", "ogg", "m4a"]) {
      const file = item.files[fmt];
      const buf = await readFile(join(ROOT, "public", file.url));
      if (buf.length !== file.bytes) throw new Error(`Byte mismatch for ${file.url}`);
      if (sha256(buf) !== file.sha256) throw new Error(`SHA-256 mismatch for ${file.url}`);
      if (fmt === "wav") {
        const qc = analyzeWav(buf, item.id);
        if (qc.clippingSamples !== 0) throw new Error(`Clipping detected in ${item.id}`);
        if (qc.samplePeakDb > -0.5) throw new Error(`Peak too hot in ${item.id}: ${qc.samplePeakDb}`);
        wavBytes += buf.length;
      } else {
        verifyEncodedHeader(buf, fmt, item.id);
        if (fmt === "ogg") oggBytes += buf.length;
        if (fmt === "m4a") m4aBytes += buf.length;
      }
    }
  }
  console.log(`Verified 30 realistic SFX (Apache-2.0): WAV ${(wavBytes / 1e6).toFixed(2)} MB, OGG ${(oggBytes / 1e6).toFixed(2)} MB, M4A ${(m4aBytes / 1e6).toFixed(2)} MB (OGG+M4A ${((oggBytes + m4aBytes) / 1e6).toFixed(2)} MB)`);
}

async function runImport(sourceDir) {
  const cc0 = JSON.parse(await readFile(CC0_MANIFEST, "utf8"));
  const cc0Ids = new Set(cc0.items.map(i => i.id));
  const sourceManifest = JSON.parse(await readFile(join(sourceDir, "manifest.json"), "utf8"));
  if (!Array.isArray(sourceManifest.items) || sourceManifest.items.length !== 30) {
    throw new Error(`Expected 30 source items in ${sourceDir}/manifest.json`);
  }
  await mkdir(DEST_DIR, { recursive: true });

  const items = [];
  const allFileSizes = [];
  let wavBytes = 0, oggBytes = 0, m4aBytes = 0;

  for (const src of sourceManifest.items) {
    if (cc0Ids.has(src.id)) throw new Error(`ID collision with CC0 library: ${src.id}`);
    const mappedCat = CATEGORY_MAP[src.category];
    if (!mappedCat) throw new Error(`Unknown realistic category: ${src.category}`);

    const srcWavPath = join(sourceDir, src.file);
    const srcWavBuf = await readFile(srcWavPath);
    if (sha256(srcWavBuf) !== src.sha256) {
      throw new Error(`Source SHA-256 mismatch for ${src.id}`);
    }

    const outWavPath = join(DEST_DIR, `${src.id}.wav`);
    const outOggPath = join(DEST_DIR, `${src.id}.ogg`);
    const outM4aPath = join(DEST_DIR, `${src.id}.m4a`);

    await copyFile(srcWavPath, outWavPath);
    encodePreview(outWavPath, outOggPath, "ogg", src.seed);
    encodePreview(outWavPath, outM4aPath, "m4a", src.seed);

    const [wavBuf, oggBuf, m4aBuf] = await Promise.all([
      readFile(outWavPath),
      readFile(outOggPath),
      readFile(outM4aPath),
    ]);
    const qc = analyzeWav(wavBuf, src.id);
    if (qc.clippingSamples !== 0) throw new Error(`Clipping detected in ${src.id}`);
    if (qc.samplePeakDb > -0.99) throw new Error(`Peak > -0.99 dBFS in ${src.id}: ${qc.samplePeakDb}`);
    verifyEncodedHeader(oggBuf, "ogg", src.id);
    verifyEncodedHeader(m4aBuf, "m4a", src.id);

    wavBytes += wavBuf.length;
    oggBytes += oggBuf.length;
    m4aBytes += m4aBuf.length;
    allFileSizes.push(
      { file: `realistic/${src.id}.wav`, bytes: wavBuf.length },
      { file: `realistic/${src.id}.ogg`, bytes: oggBuf.length },
      { file: `realistic/${src.id}.m4a`, bytes: m4aBuf.length },
    );

    const loopable = src.category === "ambience-loops";
    items.push({
      id: src.id,
      theme: src.id,
      cat: mappedCat,
      realisticCat: src.category,
      style: "realistic",
      origin: "moss-v2-realistic",
      license: "Apache-2.0",
      licenseUrl: "/licenses/MOSS-SoundEffect-v2.0-Apache-2.0.txt",
      noticeUrl: "/licenses/MOSS-SoundEffect-v2.0-NOTICE.md",
      model: sourceManifest.model,
      modelRepo: sourceManifest.model_repo,
      modelRevision: sourceManifest.model_revision,
      inferenceRepo: sourceManifest.inference_repo,
      inferenceCommit: sourceManifest.inference_commit,
      seed: src.seed,
      dur: qc.dur,
      sampleRate: qc.sampleRate,
      channels: qc.channels,
      bitDepth: qc.bitDepth,
      peak: src.peak_db,
      samplePeakDb: qc.samplePeakDb,
      rmsDb: qc.rmsDb,
      targetLufs: Math.round(qc.rmsDb),
      clippingSamples: qc.clippingSamples,
      loop: loopable,
      loopable,
      loopPoints: loopable ? [0, qc.frames - 1] : null,
      tags: EXTRA_TAGS[src.id] ?? [mappedCat, src.category, "realistic", "foley", "apache-2.0"],
      pairs_with: [],
      peaks: qc.peaks,
      files: {
        wav: { url: `/sfx-library/realistic/${src.id}.wav`, bytes: wavBuf.length, sha256: sha256(wavBuf) },
        ogg: { url: `/sfx-library/realistic/${src.id}.ogg`, bytes: oggBuf.length, sha256: sha256(oggBuf) },
        m4a: { url: `/sfx-library/realistic/${src.id}.m4a`, bytes: m4aBuf.length, sha256: sha256(m4aBuf) },
      },
    });
  }

  const outManifest = {
    version: 1,
    batch: sourceManifest.batch,
    origin: "moss-v2-realistic",
    license: "Apache-2.0",
    licenseUrl: "/licenses/MOSS-SoundEffect-v2.0-Apache-2.0.txt",
    noticeUrl: "/licenses/MOSS-SoundEffect-v2.0-NOTICE.md",
    model: sourceManifest.model,
    modelRepo: sourceManifest.model_repo,
    modelRevision: sourceManifest.model_revision,
    inferenceRepo: sourceManifest.inference_repo,
    inferenceCommit: sourceManifest.inference_commit,
    sampleRate: 48000,
    bitDepth: 16,
    themes: items.length,
    categories: Object.keys(CATEGORY_MAP),
    categoryMap: CATEGORY_MAP,
    summary: {
      files: items.length,
      wavBytes,
      oggBytes,
      m4aBytes,
      webPreviewBytes: oggBytes + m4aBytes,
      totalBytes: wavBytes + oggBytes + m4aBytes,
      clippingSamples: 0,
      truePeakDbRange: [
        Math.min(...items.map(i => i.peak)),
        Math.max(...items.map(i => i.peak)),
      ],
      rmsDbRange: [
        Math.min(...items.map(i => i.rmsDb)),
        Math.max(...items.map(i => i.rmsDb)),
      ],
    },
    items,
  };

  await writeFile(MANIFEST_OUT, JSON.stringify(outManifest, null, 2) + "\n");

  const top10 = allFileSizes.sort((a, b) => b.bytes - a.bytes).slice(0, 10);
  console.log(`Imported ${items.length} realistic dark-fantasy SFX (Apache-2.0) -> public/sfx-library/realistic/`);
  console.log(`  WAV (48kHz/16-bit mono): ${(wavBytes / 1e6).toFixed(2)} MB (${wavBytes} bytes)`);
  console.log(`  OGG (Vorbis q4):         ${(oggBytes / 1e6).toFixed(2)} MB (${oggBytes} bytes)`);
  console.log(`  M4A (AAC 96k):           ${(m4aBytes / 1e6).toFixed(2)} MB (${m4aBytes} bytes)`);
  console.log(`  OGG + M4A combined:      ${((oggBytes + m4aBytes) / 1e6).toFixed(2)} MB`);
  console.log(`  Total 90 files on disk:  ${((wavBytes + oggBytes + m4aBytes) / 1e6).toFixed(2)} MB`);
  console.log("  Top 10 largest files:");
  for (const row of top10) console.log(`    ${(row.bytes / 1024).toFixed(1)} KB  ${row.file}`);
}

const args = process.argv.slice(2);
if (args.includes("--verify")) {
  await verifyExisting();
} else {
  const srcIdx = args.indexOf("--source");
  const sourceDir = srcIdx !== -1 && args[srcIdx + 1] ? args[srcIdx + 1] : DEFAULT_SOURCE;
  await runImport(sourceDir);
}
