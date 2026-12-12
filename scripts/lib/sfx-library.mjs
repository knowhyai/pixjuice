import { studio, tuneLabel } from "./sfx-studio.mjs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { strToU8, zipSync } from "fflate";
import { realisticCategories, sfxCopy, soundCategories, soundName } from "../../src/data/sfx-copy.mjs";
import { fileSize } from "./prop-cards.mjs";
import { escapeHtml as esc } from "./site-copy.mjs";
import { renderAssetGuideBody } from "./asset-guides.mjs";

export const sfxRoot = "/free-assets/sounds/";
export const sfxCategoryPaths = soundCategories.map(cat => `free-assets/sounds/${cat}/`);
export const realisticSfxPath = "free-assets/sounds/realistic/";
export const sfxPath = "free-assets/sounds/";
export const realisticZipHref = "/sfx-library/packs/pixelartvfx-realistic-sfx-batch1-apache2.zip";
export const licensePath = "/audio-scenes/licenses/CC0-1.0-legalcode.txt";
export const apacheLicensePath = "/licenses/MOSS-SoundEffect-v2.0-Apache-2.0.txt";
export const apacheNoticePath = "/licenses/MOSS-SoundEffect-v2.0-NOTICE.md";

const formats = ["wav", "ogg", "m4a"];
const categoryName = (lang, cat) => sfxCopy[lang].categories[soundCategories.indexOf(cat)];
const realisticCategoryName = (lang, cat) => sfxCopy[lang].realistic.categories[realisticCategories.indexOf(cat)];
export const numberText = (lang, copy, count) => copy.replace("{count}", new Intl.NumberFormat(lang).format(count));

export async function readCc0SfxLibrary() {
  const cc0 = JSON.parse(await readFile("public/sfx-library/manifest.json", "utf8"));
  return {
    ...cc0,
    items: cc0.items.map(item => ({ ...item, origin: "code-dsp", loopable: Boolean(item.loop) })),
  };
}

export async function readRealisticSfxLibrary() {
  return JSON.parse(await readFile("public/sfx-library/realistic-manifest.json", "utf8"));
}

export async function readSfxLibrary() {
  const [cc0, realistic] = await Promise.all([readCc0SfxLibrary(), readRealisticSfxLibrary()]);
  return {
    ...cc0,
    themes: cc0.themes + realistic.themes,
    cc0Themes: cc0.themes,
    cc0Count: cc0.items.length,
    realisticCount: realistic.items.length,
    realisticCategories: realistic.categories,
    realisticMeta: {
      batch: realistic.batch,
      model: realistic.model,
      modelRepo: realistic.modelRepo,
      modelRevision: realistic.modelRevision,
      inferenceRepo: realistic.inferenceRepo,
      inferenceCommit: realistic.inferenceCommit,
      license: realistic.license,
      licenseUrl: realistic.licenseUrl,
      noticeUrl: realistic.noticeUrl,
      summary: realistic.summary,
    },
    items: [...cc0.items, ...realistic.items],
  };
}

export function sfxCategoryGuide(lang, cat, guide) {
  const heading = categoryName(lang, cat);
  return {
    ...guide, heading,
    title: `${heading} · ${sfxCopy[lang].categoryTitle} | PixelArtVFX`,
    description: sfxCopy[lang].categoryIntro.replace("{category}", heading),
  };
}

const realisticFaq = {
  en: [
    ["What license covers these 30 realistic dark-fantasy SFX?", "All 30 clips are published under Apache-2.0 (generated offline with open-source OpenMOSS MOSS-SoundEffect-v2.0). Commercial use is free with no royalties or registration. Keep LICENSE_APACHE_2.0.txt and NOTICE_APACHE_2.0.txt when redistributing."],
    ["Are these 30 clips CC0 1.0 like the other 120 sounds?", "No. The 120 pure-code DSP sounds remain strictly CC0 1.0 with zero AI-model audio. These 30 realistic Foley masters are clearly separated and labeled Apache-2.0."],
    ["What formats and quality are included?", "Each clip ships as a 48 kHz / 16-bit mono WAV master (zero clipping, true peak <= -1.0 dBTP) plus lightweight OGG Vorbis and M4A AAC web previews."],
    ["Can I tune and export custom variations in the browser?", "Yes. Click Tune on any clip to open Live SFX Studio, adjust pitch, speed, 8-bit/4-bit bitcrush, or dungeon reverb, and export a fresh WAV locally."],
  ],
  zh: [
    ["这 30 条写实暗黑奇幻音效采用什么许可证？", "全部 30 条均采用 Apache-2.0 许可证（由开源模型 OpenMOSS MOSS-SoundEffect-v2.0 离线生成），可免费商用且无版税或注册要求；再分发时请按第 4 条保留 LICENSE 与 NOTICE 文件。"],
    ["这 30 条写实音效和既有 120 条一样是 CC0 1.0 吗？", "不是。既有 120 条纯代码 DSP 音效依然保持纯粹 CC0 1.0（零采样零 AI）；这 30 条写实音效母带单独分区并明确标注为 Apache-2.0，绝不混标。"],
    ["包含哪些音频格式和母带规格？", "每条均提供 48 kHz / 16 位单声道 WAV 母带（零削波、真峰值 ≤ -1.0 dBTP），并附轻量 OGG Vorbis 与 M4A AAC 网页试听文件，另含 5 条无缝环境循环。"],
    ["可以在浏览器里实时调音并导出 WAV 吗？", "可以。点击任意卡片的「调音」按钮打开 Live SFX Studio，即可调整音高、速度、8-bit/4-bit 位深失真或地牢混响，并直接在本地导出定制 WAV。"],
  ],
  ja: [
    ["これら 30 点のリアル効果音のライセンスは何ですか？", "全 30 点が Apache-2.0 です（オープンソースの OpenMOSS MOSS-SoundEffect-v2.0 でオフライン生成）。商用利用無料でロイヤリティ不要ですが、再配布時は LICENSE と NOTICE を保持してください。"],
    ["既存の 120 点と同じ CC0 1.0 ですか？", "いいえ。既存の純コード DSP 効果音 120 点は引き続き AI 不使用の CC0 1.0 です。これら 30 点のリアル効果音は明確に分離し Apache-2.0 として表記しています。"],
    ["収録形式と音質仕様を教えてください。", "各音源は 48 kHz / 16 ビット モノラル WAV マスター（クリッピング 0・トゥルーピーク -1.0 dBTP 以下）に加え、軽量な OGG Vorbis と M4A AAC を同梱しています。"],
    ["ブラウザ上でピッチや残響を調整して WAV 保存できますか？", "はい。各カードの「音を調整」から Live SFX Studio を開き、ピッチ、速度、ビットクラッシュ、ダンジョン残響を調整してローカルで WAV を書き出せます。"],
  ],
  ko: [
    ["이 30종의 리얼리스틱 다크 판타지 효과음 라이선스는 무엇인가요?", "30종 모두 Apache-2.0입니다(오픈소스 OpenMOSS MOSS-SoundEffect-v2.0으로 오프라인 생성). 상업용 게임에 무료로 사용할 수 있으며 재배포 시 LICENSE와 NOTICE를 유지하세요."],
    ["기존 120개 효과음과 같은 CC0 1.0인가요?", "아니요. 기존 순수 코드 DSP 효과음 120개는 AI 미사용 CC0 1.0으로 유지되며, 이 30종 리얼리스틱 효과음은 별도 구역에서 Apache-2.0으로 투명하게 구분 표기합니다."],
    ["어떤 포맷과 마스터링 품질이 제공되나요?", "48 kHz / 16비트 모노 WAV 마스터(클리핑 0, 트루 피크 -1.0 dBTP 이하)와 경량 OGG Vorbis, M4A AAC 웹 미리듣기 파일이 모두 포함됩니다."],
    ["브라우저에서 음높이나 잔향을 조절해 WAV로 저장할 수 있나요?", "네. 각 카드의 조절 버튼으로 Live SFX Studio를 열어 음높이, 속도, 비트 분쇄, 던전 잔향을 실시간으로 조절하고 로컬에서 WAV를 내보낼 수 있습니다."],
  ],
  es: [
    ["¿Qué licencia cubre estos 30 efectos realistas de fantasía oscura?", "Los 30 clips se publican bajo Apache-2.0 (generados sin conexión con OpenMOSS MOSS-SoundEffect-v2.0). Son gratis para juegos comerciales; conserva LICENSE y NOTICE al redistribuir."],
    ["¿Son CC0 1.0 como los otros 120 efectos?", "No. Los 120 efectos de síntesis DSP por código siguen siendo estrictamente CC0 1.0 sin audio de modelos de IA. Estos 30 másteres realistas están claramente separados bajo Apache-2.0."],
    ["¿Qué formatos y calidad incluyen?", "Cada clip incluye un máster WAV mono de 48 kHz / 16 bits (cero clipping, pico real <= -1.0 dBTP) más vistas previas ligeras en OGG Vorbis y M4A AAC."],
    ["¿Puedo ajustarlos y exportar WAV desde el navegador?", "Sí. Pulsa Ajustar en cualquier tarjeta para abrir Live SFX Studio, modificar tono, velocidad, bitcrush o reverberación de mazmorra y exportar un WAV local."],
  ],
};

export function sfxRealisticGuide(lang, guide) {
  const r = sfxCopy[lang].realistic;
  return {
    ...guide,
    title: r.title,
    heading: r.heading,
    description: r.description,
    faq: realisticFaq[lang],
  };
}

export async function buildSfxDownloads(outDir, library) {
  await mkdir(join(outDir, "sfx-library/packs"), { recursive: true });
  const cc0License = await readFile(join("public", licensePath));
  const cc0Items = library.items.filter(item => item.license === "CC0-1.0");
  const realisticItems = library.items.filter(item => item.license === "Apache-2.0");
  const downloads = new Map();

  // 15 pure CC0 1.0 packs (all-sfx.zip + 14 category packs) — strictly zero Apache-2.0 items.
  for (const cat of ["all", ...soundCategories]) {
    const items = cat === "all" ? cc0Items : cc0Items.filter(item => item.cat === cat);
    const entries = {
      "LICENSE.txt": cc0License,
      "README.txt": strToU8([
        "PixelArtVFX CC0 game sound effects",
        "https://pixelartvfx.com/free-assets/sounds/",
        "",
        `Pack: ${cat} · ${items.filter(item => item.id === item.theme).length} themes · ${items.length} clips`,
        "Original deterministic DSP synthesis. Dedicated to the public domain under CC0 1.0 Universal.",
        "PCM WAV masters are 44.1 kHz / 16-bit. OGG is Vorbis q5. M4A is AAC 128 kb/s.",
        "Use one delivery format per event, except when supplying browser format fallbacks.",
        "Files ending in _01, _02, and _03 are alternate takes for randomized playback.",
        "",
        "Godot 4: Import WAV. For loop WAVs, choose Import > Edit > Loop Mode > Forward.",
        "Use the WAV smpl points if the importer has not picked them up automatically. End points are inclusive here:",
        ...items.filter(item => item.loop).map(item => `  ${item.id}: frames ${item.loopPoints.join("–")}`),
        "Use AudioStreamPlayer2D / 3D for positional mono clips.",
        "",
        "Unity: Import WAV, choose Decompress On Load under Load Type for short cues, and trigger from an AudioSource.",
        "For continuous playback, use AudioSource.loop with a clip trimmed to the embedded WAV loop points if needed.",
        "",
        "Phaser 3: Serve both web formats. For an event, set the paths in preload():",
        ...items.slice(0, 1).map(item => `  this.load.audio('${item.id}', ['OGG/${item.id}.ogg', 'M4A/${item.id}.m4a']);`),
        "Play from create() or a user gesture with this.sound.play(key, { loop: true }) for loops.",
        "",
      ].join("\n")),
    };
    for (const clip of items) for (const format of formats) {
      const name = basename(clip.files[format].url);
      entries[`${format.toUpperCase()}/${name}`] = await readFile(join("public", clip.files[format].url));
    }
    const zip = zipSync(entries, { mtime: new Date(2026, 0, 1), level: 6 });
    if (zip.length >= 15_000_000) throw Error(`SFX archive exceeds 15 MB: ${cat}`);
    const href = `/sfx-library/packs/${cat}-sfx.zip`;
    await writeFile(join(outDir, href), zip);
    downloads.set(cat, { href, bytes: zip.length, items: items.length });
  }

  // Dedicated Realistic Dark-Fantasy Apache-2.0 pack (30 clips + LICENSE + NOTICE §4 + README + manifest).
  if (realisticItems.length > 0) {
    const [apacheLicense, apacheNotice, realisticManifest] = await Promise.all([
      readFile(join("public", apacheLicensePath)),
      readFile(join("public", apacheNoticePath)),
      readFile("public/sfx-library/realistic-manifest.json"),
    ]);
    const realisticEntries = {
      "LICENSE_APACHE_2.0.txt": apacheLicense,
      "NOTICE_APACHE_2.0.txt": apacheNotice,
      "manifest.json": realisticManifest,
      "README.txt": strToU8([
        "PixelArtVFX Realistic Dark-Fantasy Foley SFX · Batch 01 (Apache-2.0)",
        "https://pixelartvfx.com/free-assets/sounds/realistic/",
        "",
        `Pack: realistic-batch1 · ${realisticItems.length} clips across 6 dark-fantasy Foley categories`,
        "License: Apache License, Version 2.0 (commercial-free, no royalties or registration).",
        "Provenance: Generated offline with open-source OpenMOSS-Team/MOSS-SoundEffect-v2.0",
        "  Model: https://huggingface.co/OpenMOSS-Team/MOSS-SoundEffect-v2.0 (rev 517659da401f2702565ddafda9379efc7ccfc6ab)",
        "  Inference: https://github.com/OpenMOSS/MOSS-TTS (commit 6d24d68d3cb785c9ce8b627e18e1ae83c162c7f0)",
        "  Upstream ecosystem: Qwen3 (Apache-2.0, https://huggingface.co/Qwen)",
        "Redistribution: Retain LICENSE_APACHE_2.0.txt and NOTICE_APACHE_2.0.txt per Apache-2.0 Section 4.",
        "",
        "Formats: PCM WAV masters are 48 kHz / 16-bit mono (zero clipping, true peak <= -1.0 dBTP).",
        "Web previews: OGG Vorbis q4 and M4A AAC 96 kb/s.",
        "",
        "Seamless ambient loops (5 clips, 75 ms circular overlap crossfade):",
        ...realisticItems.filter(item => item.loop).map(item => `  ${item.id}: ${item.dur.toFixed(2)} s (${item.sampleRate} Hz mono)`),
        "",
        "Godot 4: Import WAV. For ambient loops, set Import > Loop Mode > Forward.",
        "Unity: Import WAV, choose Decompress On Load for short hits, Streaming or Compressed In Memory for ambient loops.",
        "Phaser 3: this.load.audio('dragon-roar-deep', ['OGG/dragon-roar-deep.ogg', 'M4A/dragon-roar-deep.m4a']);",
        "RPG Maker MZ: Place OGG files in audio/se/ (or audio/bgs/ for ambience loops).",
        "",
      ].join("\n")),
    };
    for (const clip of realisticItems) for (const format of formats) {
      const name = basename(clip.files[format].url);
      realisticEntries[`${format.toUpperCase()}/${name}`] = await readFile(join("public", clip.files[format].url));
    }
    const zip = zipSync(realisticEntries, { mtime: new Date(2026, 0, 1), level: 6 });
    if (zip.length >= 15_000_000) throw Error(`Realistic SFX archive exceeds 15 MB: ${zip.length}`);
    await writeFile(join(outDir, realisticZipHref), zip);
    downloads.set("realistic", { href: realisticZipHref, bytes: zip.length, items: realisticItems.length });
  }

  return downloads;
}

export function soundWave(peaks) {
  return `<span class="sfx-wave" data-sfx-wave aria-hidden="true">${peaks.map(peak =>
    `<i style="--peak:${peak}"></i>`).join("")}</span>`;
}

export function soundAudio(item, copy, statusClass = "sfx-audio-status") {
  return `<audio preload="none" data-ogg="${item.files.ogg.url}" data-m4a="${item.files.m4a.url}"></audio>
    <span class="${statusClass}" role="status" data-loading="${esc(copy.loading)}" data-error="${esc(copy.failed)}"></span>`;
}

export function soundPlay(name, copy) {
  return `<button type="button" class="sfx-play" data-sfx-play disabled aria-label="${esc(copy.play)} · ${esc(name)}" aria-pressed="false">
    <span aria-hidden="true"></span>
  </button>`;
}

const formatNumber = (lang, n, digits) => new Intl.NumberFormat(lang, {
  minimumFractionDigits: digits, maximumFractionDigits: digits,
}).format(n);
const duration = (lang, item) => `${formatNumber(lang, item.dur, 2)} s`;
const loudness = (lang, item) => item.license === "Apache-2.0"
  ? `48 kHz · ${formatNumber(lang, item.rmsDb, 1)} dB RMS`
  : `${formatNumber(lang, item.targetLufs, 0)} LUFS`;
const archiveLabel = (pack, lang) => `ZIP · ${fileSize(pack.bytes, lang)}`;
const downloads = (item, name) => ["ogg", "wav"].map(format => `
  <a data-sfx-format="${format}" href="${item.files[format].url}" aria-label="${esc(name)} · ${format.toUpperCase()}" download>${format.toUpperCase()} ↓</a>
`).join("");
const loopButton = (name, copy) => `<button type="button" data-sfx-loop aria-label="${esc(copy.loop)} · ${esc(name)}" aria-pressed="false" disabled>${esc(copy.loop)}</button>`;

export function renderSfxPair(item, lang) {
  const copy = sfxCopy[lang];
  const name = soundName(lang, item.theme);
  const prefix = lang === "en" ? "" : `/${lang}`;
  return `<article class="sfx-pair" data-sfx-player="${item.id}">
    ${soundPlay(name, copy)}
    <a class="sfx-pair-name" href="${prefix}${sfxRoot}${item.cat}/#${item.id}">${esc(name)}</a>
    <div class="sfx-actions">${item.loop ? loopButton(name, copy) : ""}${downloads(item, name)}</div>
    ${soundAudio(item, copy)}
  </article>`;
}

function variantSelector(items, lang, copy) {
  if (items.length === 1) return "";
  return `<label class="sfx-variant">${esc(copy.variant)} <select data-sfx-variant disabled>
    ${items.map((item, index) => `<option value="${item.id}" data-clip="${esc(JSON.stringify({
      ogg: item.files.ogg.url, wav: item.files.wav.url, m4a: item.files.m4a.url,
      duration: duration(lang, item), peaks: item.peaks,
    }))}">${index ? String(index).padStart(2, "0") : esc(copy.original)}</option>`).join("")}
  </select></label>`;
}

function soundCard(item, variants, lang, pack, { realisticView = false } = {}) {
  const copy = sfxCopy[lang];
  const isRealistic = item.license === "Apache-2.0";
  const name = soundName(lang, item.theme);
  const category = realisticView && isRealistic ? realisticCategoryName(lang, item.realisticCat) : categoryName(lang, item.cat);
  const styleLabel = isRealistic
    ? copy.realistic.badge
    : copy.styles[item.style === "retro" ? 2 : 3];
  const licenseBadge = isRealistic
    ? `<span class="sfx-badge sfx-badge--apache">${esc(copy.realistic.badge)}</span>`
    : `<span class="sfx-badge sfx-badge--cc0">${esc(copy.realistic.cc0Badge)}</span>`;
  const extraSearch = isRealistic
    ? [realisticCategoryName(lang, item.realisticCat), item.realisticCat, "realistic", "apache-2.0", "moss", copy.realistic.badge]
    : ["cc0", "code-dsp", styleLabel];
  const tags = [name, soundName("en", item.theme), category, ...extraSearch, ...item.tags];
  const cardCat = realisticView && isRealistic ? item.realisticCat : item.cat;
  return `<article class="sfx-card${isRealistic ? " sfx-card--realistic" : ""}" id="${item.id}" data-sfx-card data-sfx-player="${item.id}"
      data-category="${cardCat}" data-style="${item.style}" data-origin="${item.origin}" data-license="${item.license}" data-search="${esc(tags.join(" "))}">
    <header class="sfx-card-head">
      <h3>${esc(name)}</h3>
      <div class="sfx-meta">${licenseBadge}<span>${esc(category)}</span>${isRealistic ? "" : `<span>${esc(styleLabel)}</span>`}</div>
    </header>
    <div class="sfx-preview">
      ${soundPlay(name, copy)}${soundWave(item.peaks)}
      <button type="button" class="studio-open" data-tune disabled aria-haspopup="dialog">${tuneLabel(lang)}</button>
    </div>
    <div class="sfx-specs"><span data-sfx-duration>${duration(lang, item)}</span><span>${loudness(lang, item)}</span>
      ${variantSelector(variants, lang, copy)}${item.loop ? loopButton(name, copy) : ""}</div>
    <div class="sfx-actions">
      ${downloads(item, name)}
      <a class="sfx-card-pack" href="${pack.href}" aria-label="${esc(category)} · ${archiveLabel(pack, lang)}" download>${archiveLabel(pack, lang)} ↓</a>
    </div>
    ${soundAudio(item, copy)}
  </article>`;
}

export function renderSfxPackShelf(lang, packs) {
  return `<div class="sfx-pack-grid">${soundCategories.map(cat => {
    const pack = packs.get(cat);
    const name = esc(categoryName(lang, cat));
    return `<article class="sfx-pack" data-sfx-pack="${cat}">
      <a class="sfx-pack-name" href="${sfxRoot}${cat}/">${name}</a>
      <a href="${pack.href}" aria-label="${name} · ${archiveLabel(pack, lang)}" download>${archiveLabel(pack, lang)} ↓</a>
    </article>`;
  }).join("")}</div>`;
}

export function renderSfxLibrary({ lang, guide, library, packs, category, realisticOnly = false, assetLabel, soundsLabel }) {
  const copy = sfxCopy[lang];
  const r = copy.realistic;
  const items = realisticOnly
    ? library.items.filter(item => item.license === "Apache-2.0")
    : library.items.filter(item => !category || item.cat === category);
  const themes = items.filter(item => item.id === item.theme);
  const hasRealistic = items.some(item => item.license === "Apache-2.0");
  const cc0Pack = packs.get(category || "all");
  const realisticPack = packs.get("realistic");
  const chips = (ids, labels, name) => `<div class="sfx-chips" role="group" aria-label="${esc(name)}">${ids.map((id, i) =>
    `<button type="button" data-sfx-filter="${id}" aria-pressed="${i === 0}" disabled>${esc(labels[i])}</button>`).join("")}</div>`;
  const categoryLinks = (category || realisticOnly) ? `<a href="${sfxRoot}">${esc(soundsLabel)}</a><span aria-hidden="true">/</span>` : "";

  const trustBar = realisticOnly
    ? `<div class="sfx-trust-row">
        <a class="sfx-trust sfx-trust--apache" href="${apacheLicensePath}">${esc(copy.trustRealistic)}</a>
        <a class="sfx-trust-link" href="${apacheNoticePath}">${esc(r.noticeLink)}</a>
      </div>`
    : hasRealistic
      ? `<div class="sfx-trust-row">
          <a class="sfx-trust" href="${licensePath}">${esc(copy.trust)}</a>
          <a class="sfx-trust-link" href="${apacheLicensePath}">${esc(r.licenseLink)}</a>
          <a class="sfx-trust-link" href="${apacheNoticePath}">${esc(r.noticeLink)}</a>
        </div>`
      : `<a class="sfx-trust" href="${licensePath}">${esc(copy.trustCc0)}</a>`;

  const heroBundles = realisticOnly
    ? `<a class="sfx-bundle sfx-bundle-apache" href="${realisticPack.href}" download>
        <strong>${esc(r.bundle)} <span aria-hidden="true">↓</span></strong>
        <span>${archiveLabel(realisticPack, lang)} · ${esc(numberText(lang, copy.files, realisticPack.items))} · Apache-2.0</span>
      </a>`
    : !category && realisticPack
      ? `<div class="sfx-hero-bundles">
          <a class="sfx-bundle" href="${cc0Pack.href}" download>
            <strong>${esc(numberText(lang, copy.bundle, library.cc0Themes ?? library.themes))} <span aria-hidden="true">↓</span></strong>
            <span>${archiveLabel(cc0Pack, lang)} · ${esc(numberText(lang, copy.files, cc0Pack.items))} · CC0 1.0</span>
          </a>
          <a class="sfx-bundle-apache" href="${realisticPack.href}" download>
            <strong>${esc(r.bundle)} <span aria-hidden="true">↓</span></strong>
            <span>${archiveLabel(realisticPack, lang)} · ${esc(numberText(lang, copy.files, realisticPack.items))} · Apache-2.0</span>
          </a>
        </div>`
      : `<a class="sfx-bundle" href="${cc0Pack.href}" download>
          <strong>${esc(category ? guide.heading : numberText(lang, copy.bundle, library.cc0Themes ?? library.themes))} <span aria-hidden="true">↓</span></strong>
          <span>${archiveLabel(cc0Pack, lang)} · ${esc(numberText(lang, copy.files, cc0Pack.items))} · CC0 1.0</span>
        </a>`;

  const realisticCallout = !realisticOnly && realisticPack
    ? `<aside class="sfx-realistic-callout" data-sfx-realistic-callout aria-label="${esc(r.bannerTitle)}">
        <div class="sfx-realistic-callout-copy">
          <span class="sfx-badge sfx-badge--apache">${esc(r.badge)}</span>
          <h3><a href="${sfxRoot}realistic/">${esc(r.bannerTitle)}</a></h3>
          <p>${esc(r.bannerDesc)}</p>
        </div>
        <div class="sfx-realistic-callout-actions">
          <a class="sfx-callout-link" href="${sfxRoot}realistic/">${esc(r.bannerCta)}</a>
          <a class="sfx-callout-zip" href="${realisticPack.href}" download>${archiveLabel(realisticPack, lang)} ↓</a>
        </div>
      </aside>`
    : "";

  const styleFilterIds = hasRealistic ? ["any-style", "code-dsp", "retro", "hybrid", "realistic"] : ["any-style", "retro", "hybrid"];
  const styleFilterLabels = hasRealistic ? copy.styles : [copy.styles[0], copy.styles[2], copy.styles[3]];

  const filtersMarkup = realisticOnly
    ? `<div class="sfx-filters">
        ${chips(["all", ...realisticCategories], [r.allRealistic, ...r.categories], r.heading)}
        <div class="sfx-style-search">
          <label class="sfx-search"><span>${esc(copy.search)}</span>
            <input type="search" data-sfx-search placeholder="${esc(copy.example)}" disabled>
          </label>
        </div>
      </div>`
    : `<div class="sfx-filters">
        ${category ? "" : chips(["all", ...soundCategories], [copy.all, ...copy.categories], copy.packs)}
        <div class="sfx-style-search">${chips(styleFilterIds, styleFilterLabels, copy.styles[0])}
          <label class="sfx-search"><span>${esc(copy.search)}</span>
            <input type="search" data-sfx-search placeholder="${esc(copy.example)}" disabled>
          </label></div>
      </div>`;

  return `<nav class="asset-breadcrumb" aria-label="${esc(assetLabel)}">
    <a href="/free-assets/">${esc(assetLabel)}</a><span aria-hidden="true">/</span>${categoryLinks}
    <span aria-current="page">${esc(realisticOnly || category ? guide.heading : soundsLabel)}</span>
  </nav>
  <section class="sfx-hero">
    <div>${trustBar}
      <h1>${esc(realisticOnly ? guide.heading : category ? `${guide.heading} · ${copy.categoryTitle}` : guide.heading)}</h1>
      <p class="catalog-intro">${esc(realisticOnly ? r.intro : copy.intro)}</p>
      <div class="studio-shortcuts">
        <button type="button" class="studio-open" data-demo aria-haspopup="dialog" disabled>▶ ${tuneLabel(lang)} · ${esc(soundName(lang, themes[0].id))}</button>
        <a href="#sfx-heading">${esc(copy.heading)} ↓</a>
      </div></div>
    ${heroBundles}
  </section>
  ${studio(lang, themes[0].id)}
  ${realisticOnly ? "" : `<section class="sfx-pack-section" aria-labelledby="sfx-packs-heading">
    <h2 id="sfx-packs-heading">${esc(copy.packs)}</h2>${renderSfxPackShelf(lang, packs)}
    ${realisticCallout}
  </section>`}
  <section class="sfx-library" data-sfx-library aria-labelledby="sfx-heading">
    <header class="sfx-browser-head"><h2 id="sfx-heading">${esc(copy.heading)}</h2>
      <p data-sfx-count data-template="${esc(copy.shown)}" role="status">${esc(numberText(lang, copy.shown, themes.length))}</p></header>
    ${filtersMarkup}
    <p class="sfx-empty" data-sfx-empty hidden>${esc(copy.empty)}</p>
    <div class="sfx-grid">${themes.map(item => soundCard(
      item,
      items.filter(variant => variant.theme === item.id),
      lang,
      item.license === "Apache-2.0" ? realisticPack : packs.get(item.cat),
      { realisticView: realisticOnly },
    )).join("")}</div>
  </section>`;
}

export function renderSfxPage(html, { lang, guide, library, packs, category, realisticOnly = false, t }) {
  return html.replace("data-sfx-content></div>", () => `data-sfx-content>${renderSfxLibrary({
    lang, guide, library, packs, category, realisticOnly, assetLabel: t("nav.assets"), soundsLabel: t("nav.sounds"),
  })}</div>`)
    .replace("data-asset-guide></article>", () => renderAssetGuideBody(guide, esc, lang, sfxCopy[lang].tools))
    .replace("data-asset-intro></div>", () => `data-asset-intro>
      <a class="catalog-cta" href="/audio-scenes/">${esc(t("nav.audioScenes"))} →</a>
    </div>`);
}
