import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { strFromU8, unzipSync } from "fflate";
import {
  buildSfxDownloads, readCc0SfxLibrary, readRealisticSfxLibrary, readSfxLibrary,
  renderSfxLibrary, sfxRealisticGuide,
} from "../scripts/lib/sfx-library.mjs";
import { renderPropPairs } from "../scripts/lib/prop-pairs.mjs";
import { escapeHtml } from "../scripts/lib/site-copy.mjs";
import { loadAssetGuides } from "../scripts/lib/asset-guides.mjs";
import { realisticCategories, soundCategories, soundName } from "../src/data/sfx-copy.mjs";

const cc0Library = await readCc0SfxLibrary();
const realisticLibrary = await readRealisticSfxLibrary();
const library = await readSfxLibrary();
const stereo = new Set(["big-explosion", "small-explosion", "torch-crackle-loop", "low-hp-loop"]);
const loops = new Set(["torch-crackle-loop", "low-hp-loop"]);
const limits = { ui: .25, pickup: .6 };
const codecs = ["wav", "ogg", "m4a"];
const langs = ["en", "zh", "ja", "ko", "es"];
const target = { ui: -24, pickup: -20, movement: -20, melee: -16, impact: -16, magic: -16, dungeon: -16, "game-state": -16,
  "retro-8bit": -20, "boss-monsters": -19, "scifi-laser": -19, "loot-progression": -20,
  "dialogue-voices": -23, "ambience-weather": -23 };
const sha = bytes => createHash("sha256").update(bytes).digest("hex");

function waveChunks(wav) {
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.readUInt32LE(4), wav.length - 8);
  assert.equal(wav.toString("ascii", 8, 12), "WAVE");
  const chunks = new Map();
  for (let i = 12; i < wav.length;) {
    const size = wav.readUInt32LE(i + 4);
    chunks.set(wav.toString("ascii", i, i + 4), wav.subarray(i + 8, i + 8 + size));
    i += size + 8 + (size % 2);
  }
  return chunks;
}

test("108 authored themes, 12 unique alternate takes, and audio QC across all three formats", async () => {
  assert.equal(cc0Library.themes, 108);
  assert.equal(cc0Library.items.length, 120);
  assert.equal(new Set(cc0Library.items.map(clip => clip.seed)).size, 120);
  assert.deepEqual(cc0Library.categories, target);
  assert.deepEqual(Object.keys(target), soundCategories);
  for (const cat of soundCategories) {
    assert.equal(cc0Library.items.filter(clip => clip.cat === cat && clip.id === clip.theme).length, soundCategories.indexOf(cat) < 8 ? 6 : 10);
  }
  for (const theme of ["coin", "footstep-stone", "sword-hit", "punch"]) {
    const takes = cc0Library.items.filter(clip => clip.theme === theme);
    assert.deepEqual(takes.map(clip => clip.id), [theme, ...["01", "02", "03"].map(suffix => theme + "_" + suffix)]);
    assert.equal(new Set(takes.map(clip => clip.files.wav.sha256)).size, 4);
  }
  for (const clip of cc0Library.items) {
    const { id, channels } = clip;
    assert.equal(channels, stereo.has(id) ? 2 : 1, id);
    assert.equal(clip.loop, loops.has(id) || clip.cat === "ambience-weather", id);
    assert.equal(clip.highpassHz, id.endsWith("-explosion") ? 25 : 30, id);
    assert.ok(clip.fadeMs >= 2 && clip.fadeMs <= 5, id);
    assert.equal(clip.license, "CC0-1.0", id);
    assert.equal(clip.peaks.length, 40, id);
    assert.ok(clip.peaks.every(peak => peak >= 0 && peak <= 1), id);
    assert.equal(Math.max(...clip.peaks), 1, id);
    const cap = id.endsWith("-explosion") ? 2.5 : limits[clip.cat] ?? Infinity;
    for (const codec of codecs) {
      const metric = clip.metrics[codec];
      const file = clip.files[codec];
      const audio = await readFile(join("public", file.url));
      const label = id + "." + codec;
      assert.equal(audio.length, file.bytes, label);
      assert.ok(file.bytes > 0 && file.bytes < 15_000_000, label);
      assert.equal(sha(audio), file.sha256, label);
      assert.ok(Math.abs(metric.lufs - target[clip.cat]) <= 1.5, label);
      assert.ok(metric.peak <= -1 && metric.onsetMs <= 5 && metric.seconds <= cap, label);
      assert.ok(metric.dc < (codec === "wav" ? .0002 : .004), label);
      if (clip.loop) assert.ok(metric.seam <= .017 && metric.seamZero <= .023, label);
      if (codec === "ogg") assert.equal(audio.toString("ascii", 0, 4), "OggS");
      if (codec === "m4a") assert.equal(audio.toString("ascii", 4, 8), "ftyp");
      if (codec !== "wav") continue;
      const chunks = waveChunks(audio);
      const fmt = chunks.get("fmt ");
      assert.deepEqual([fmt.readUInt16LE(0), fmt.readUInt16LE(2), fmt.readUInt32LE(4), fmt.readUInt16LE(14)], [1, channels, 44100, 16], label);
      const pcm = chunks.get("data");
      const frames = pcm.length / (2 * channels);
      const sample = (frame, channel) => pcm.readInt16LE((frame * channels + channel) * 2);
      assert.ok(id && clip.theme && clip.tags.length && clip.style && clip.dur > .02 && clip.dur <= 5, id);
      assert.ok(Math.abs(frames / 44100 - clip.dur) < .007, id);
      let energy = 0;
      let onset = frames;
      for (let frame = 0; frame < frames; frame++) for (let channel = 0; channel < channels; channel++) {
        const value = Math.abs(sample(frame, channel));
        energy += value ** 2;
        assert.ok(value / 32768 <= 10 ** (-.5 / 20), label);
        if (value >= 33 && frame < onset) onset = frame;
      }
      assert.ok(Math.sqrt(energy / (frames * channels)) / 32768 > .001, label);
      assert.ok(onset / 44.1 <= 5 && frames / 44100 <= cap, label);
      for (let channel = 0; channel < channels; channel++) {
        assert.equal(sample(0, channel), 0, label);
        assert.equal(sample(frames - 1, channel), 0, label);
      }
      const smpl = chunks.get("smpl");
      if (clip.loop) {
        assert.equal(smpl.readUInt32LE(28), 1, label);
        const start = smpl.readUInt32LE(44);
        const end = smpl.readUInt32LE(48);
        assert.deepEqual([start, end], clip.loopPoints, label);
        assert.ok(sample(start, 0) * sample(end, 0) <= 0, label);
        for (let channel = 0; channel < channels; channel++) {
          assert.ok(Math.abs(sample(start, channel) - sample(end, channel)) / 32768 <= .017, label);
        }
      } else assert.equal(smpl, undefined, label);
    }
  }
});

test("30 realistic dark-fantasy SFX (Apache-2.0) pass audio QC, size budget, and zero CC0 collision", async () => {
  assert.equal(library.items.length, 150);
  assert.equal(library.themes, 138);
  assert.equal(realisticLibrary.items.length, 30);
  assert.deepEqual(realisticLibrary.categories, realisticCategories);
  const cc0Ids = new Set(cc0Library.items.map(clip => clip.id));
  let wavBytes = 0, oggBytes = 0, m4aBytes = 0;

  for (const cat of realisticCategories) {
    assert.equal(realisticLibrary.items.filter(clip => clip.realisticCat === cat).length, 5, cat);
  }
  for (const clip of realisticLibrary.items) {
    assert.ok(!cc0Ids.has(clip.id), `ID collision: ${clip.id}`);
    assert.equal(clip.origin, "moss-v2-realistic", clip.id);
    assert.equal(clip.style, "realistic", clip.id);
    assert.equal(clip.license, "Apache-2.0", clip.id);
    assert.equal(clip.model, "MOSS-SoundEffect-v2.0", clip.id);
    assert.equal(clip.modelRevision, "517659da401f2702565ddafda9379efc7ccfc6ab", clip.id);
    assert.equal(clip.inferenceCommit, "6d24d68d3cb785c9ce8b627e18e1ae83c162c7f0", clip.id);
    assert.equal(clip.clippingSamples, 0, clip.id);
    assert.equal(clip.loop, clip.realisticCat === "ambience-loops", clip.id);
    assert.equal(clip.peaks.length, 40, clip.id);
    assert.equal(Math.max(...clip.peaks), 1, clip.id);
    for (const lang of langs) assert.ok(soundName(lang, clip.id).length > 0, `${lang}:${clip.id}`);

    for (const codec of codecs) {
      const file = clip.files[codec];
      const audio = await readFile(join("public", file.url));
      const label = clip.id + "." + codec;
      assert.equal(audio.length, file.bytes, label);
      assert.ok(file.bytes > 0 && file.bytes < 15_000_000, label);
      assert.equal(sha(audio), file.sha256, label);
      if (codec === "ogg") {
        assert.equal(audio.toString("ascii", 0, 4), "OggS", label);
        oggBytes += audio.length;
      } else if (codec === "m4a") {
        assert.equal(audio.toString("ascii", 4, 8), "ftyp", label);
        m4aBytes += audio.length;
      } else {
        wavBytes += audio.length;
        const chunks = waveChunks(audio);
        const fmt = chunks.get("fmt ");
        assert.deepEqual([fmt.readUInt16LE(0), fmt.readUInt16LE(2), fmt.readUInt32LE(4), fmt.readUInt16LE(14)], [1, 1, 48000, 16], label);
        const pcm = chunks.get("data");
        const frames = pcm.length / 2;
        assert.ok(Math.abs(frames / 48000 - clip.dur) < 0.01, label);
        let energy = 0, maxAbs = 0;
        for (let frame = 0; frame < frames; frame++) {
          const abs = Math.abs(pcm.readInt16LE(frame * 2));
          assert.ok(abs < 32767, `clipping sample in ${label}`);
          if (abs > maxAbs) maxAbs = abs;
          energy += (abs / 32768) ** 2;
        }
        const rmsDb = 20 * Math.log10(Math.sqrt(energy / frames));
        const peakDb = 20 * Math.log10(maxAbs / 32768);
        assert.ok(peakDb <= -0.99, `${label} peak=${peakDb}`);
        assert.ok(rmsDb >= -26 && rmsDb <= -10, `${label} rms=${rmsDb}`);
      }
    }
  }
  assert.ok(oggBytes + m4aBytes < 2_000_000, `OGG+M4A combined exceeds 2 MB: ${oggBytes + m4aBytes}`);
  assert.ok(wavBytes < 9_000_000, `Realistic WAV total exceeds budget: ${wavBytes}`);
});

test("fifteen pure CC0 packs plus dedicated Apache-2.0 realistic pack preserve strict license separation", async t => {
  const folder = await mkdtemp(join(tmpdir(), "pixjuice-sfx-test-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const packs = await buildSfxDownloads(folder, library);
  assert.equal(packs.size, 16);
  for (const [category, pack] of packs) {
    const zip = await readFile(join(folder, pack.href));
    const contents = unzipSync(zip);
    assert.equal(zip.length, pack.bytes);
    assert.ok(zip.length < 15_000_000, category);
    if (category === "realistic") {
      assert.equal(pack.href, "/sfx-library/packs/pixelartvfx-realistic-sfx-batch1-apache2.zip");
      assert.match(strFromU8(contents["LICENSE_APACHE_2.0.txt"]), /Apache License[\s\S]*Version 2\.0/);
      const notice = strFromU8(contents["NOTICE_APACHE_2.0.txt"]);
      for (const term of ["MOSS-SoundEffect-v2.0", "517659da401f2702565ddafda9379efc7ccfc6ab", "OpenMOSS/MOSS-TTS", "6d24d68d3cb785c9ce8b627e18e1ae83c162c7f0", "Qwen3", "Apache-2.0"]) {
        assert.ok(notice.includes(term), `NOTICE missing ${term}`);
      }
      assert.equal(contents["LICENSE.txt"], undefined, "realistic pack must not contain CC0 LICENSE.txt");
      assert.equal(Object.keys(contents).length, realisticLibrary.items.length * codecs.length + 4);
      for (const clip of realisticLibrary.items) for (const codec of codecs) {
        assert.equal(sha(contents[`${codec.toUpperCase()}/${clip.id}.${codec}`]), clip.files[codec].sha256);
      }
      continue;
    }
    assert.match(strFromU8(contents["LICENSE.txt"]), /CC0 1\.0 Universal/);
    const readme = strFromU8(contents["README.txt"]);
    for (const text of ["Godot 4", "Decompress On Load", "this.load.audio", ".ogg", ".m4a"]) {
      assert.ok(readme.includes(text), category + " " + text);
    }
    const clips = cc0Library.items.filter(clip => category === "all" || clip.cat === category);
    assert.equal(Object.keys(contents).length, clips.length * codecs.length + 2, category);
    for (const clip of clips) for (const codec of codecs) {
      assert.equal(sha(contents[`${codec.toUpperCase()}/${clip.id}.${codec}`]), clip.files[codec].sha256);
    }
  }
  for (const lang of langs) {
    const guide = (await loadAssetGuides(lang)).get("free-assets/sounds/");
    const html = renderSfxLibrary({ lang, guide, library, packs, assetLabel: "Assets", soundsLabel: "Sounds" });
    assert.equal([...html.matchAll(/data-sfx-card\b/g)].length, 138);
    assert.equal([...html.matchAll(/data-license="CC0-1\.0"/g)].length, 108);
    assert.equal([...html.matchAll(/data-license="Apache-2\.0"/g)].length, 30);
    assert.equal([...html.matchAll(/data-sfx-pack=/g)].length, 14);
    assert.equal([...html.matchAll(/data-sfx-variant/g)].length, 4);
    assert.equal([...html.matchAll(/data-sfx-loop/g)].length, 17);
    assert.equal([...html.matchAll(/<audio preload="none"/g)].length, 138);
    assert.doesNotMatch(html, /<audio[^>]+\ssrc=|<source\b/);
    for (const clip of library.items.filter(clip => clip.id === clip.theme)) {
      assert.ok(html.includes(escapeHtml(soundName(lang, clip.id))), clip.id);
    }
    const realisticHtml = renderSfxLibrary({
      lang, guide: sfxRealisticGuide(lang, guide), library, packs, realisticOnly: true, assetLabel: "Assets", soundsLabel: "Sounds",
    });
    assert.equal([...realisticHtml.matchAll(/data-sfx-card\b/g)].length, 30);
    assert.equal([...realisticHtml.matchAll(/data-license="Apache-2\.0"/g)].length, 30);
    assert.equal([...realisticHtml.matchAll(/data-license="CC0-1\.0"/g)].length, 0);
    assert.ok(realisticHtml.includes("/licenses/MOSS-SoundEffect-v2.0-Apache-2.0.txt"), lang);
    assert.ok(realisticHtml.includes("/licenses/MOSS-SoundEffect-v2.0-NOTICE.md"), lang);
  }
});

test("all twelve asset pairings link to the localized sound browser and individual files", () => {
  const pairs = {
    "barrel-wood": ["barrel-break"], "chest-wood": ["chest-open", "coin-pile"],
    "gold-pile": ["coin", "coin-pile"], "torch-wall": ["torch-ignite", "torch-crackle-loop"],
    "potion-health": ["potion-pickup", "potion-shatter"],
    "knight-shield": ["shield-block-clang", "shield-equip"],
    "stone-watchtower": ["footstep-stone"], "blacksmith-forge-hut": ["torch-crackle-loop"],
    "dungeon-stone-arch": ["lever-pull"], "rune-altar-shrine": ["ice-cast"],
    "potion-mana": ["potion-pickup"], "dungeon-iron-sword": ["sword-whoosh", "sword-hit"],
  };
  for (const lang of langs) for (const [prop, ids] of Object.entries(pairs)) {
    const html = renderPropPairs(prop, lang, key => key, escapeHtml, library.items);
    assert.deepEqual(new Set([...html.matchAll(/data-sfx-player="([^"]+)"/g)].map(match => match[1])), new Set(ids), prop);
    for (const id of ids) {
      const cat = library.items.find(clip => clip.id === id).cat;
      const prefix = lang === "en" ? "" : "/" + lang;
      assert.ok(html.includes(`href="${prefix}/free-assets/sounds/${cat}/#${id}"`), prop);
      for (const ext of ["wav", "ogg"]) assert.ok(html.includes(`href="/sfx-library/${id}.${ext}"`), prop);
    }
  }
});
