import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import sharp from 'sharp';
import { runnerImport } from 'vite';
import { dungeonProps } from '../src/data/dungeon-props.mjs';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const { module: { TEMPLATES, PALETTES, defaults } } = await runnerImport('./src/vfx-gen/settings.ts');
const { module: { renderSequence } } = await runnerImport('./src/vfx-gen/engine.ts');
const { module: { DEFAULT_PARAMS, PRESETS } } = await runnerImport('./src/feel/sandbox-params.ts');
const { module: recipes } = await runnerImport('./src/feel/sandbox-codegen.ts');

const files = {};
const epoch = new Date(2000, 0, 1);
async function copy(source, target) {
  files[target] = await readFile(source);
}

function json(name, value) {
  files[name] = Buffer.from(JSON.stringify(value, null, 2) + '\n');
}

async function template(source, target = source) {
  await copy(`scripts/pro-pack/${source}`, target);
}

async function sheet(frames, width, height, columns) {
  const rows = Math.ceil(frames.length / columns);
  return sharp({
    create: { width: width * columns, height: height * rows, channels: 4, background: '#00000000' },
  }).composite(frames.map((input, i) => ({
    input, left: i % columns * width, top: Math.floor(i / columns) * height,
  }))).png().toBuffer();
}

await template('README.md');
await template('LICENSE.txt');
const props = [{ id: 'chest-wood', name: { en: 'Wooden Treasure Chest' } }, ...dungeonProps];
const views = ['front-ortho', 'iso-low-20', 'iso-standard', 'iso-high-60', 'topdown-30', 'low-angle'];

for (const { id } of props) {
  const input = `public/free-assets/${id}/realistic`;
  const output = `assets/props/${id}`;
  const model = (await readdir(input)).find(name => name.endsWith('.glb'));
  if (!model) throw new Error(`Missing model for ${id}`);
  await copy(`${input}/${model}`, `${output}/${id}.glb`);
  await copy(`${input}/icon.png`, `${output}/icon.png`);
  await copy(`${input}/LICENSE.txt`, `${output}/LICENSE.txt`);
  for (const camera of views) await copy(`${input}/views/${camera}.png`, `${output}/views/${camera}.png`);
  for (const size of [64, 128]) {
    const frames = await Promise.all(views.map(camera => readFile(`${input}/views/${camera}-${size}px.png`)));
    files[`${output}/views-${size}.png`] = await sheet(frames, size, size, 3);
    json(`${output}/views-${size}.json`, {
      image: `views-${size}.png`,
      frames: views.map((camera, i) => ({ camera, x: i % 3 * size, y: Math.floor(i / 3) * size, width: size, height: size })),
    });
  }
}

const sfx = JSON.parse(await readFile('public/sfx-library/manifest.json', 'utf8'));
for (const item of sfx.items) {
  const { id } = item;
  const wav = `public/sfx-library/${id}.wav`;
  await copy(wav, `assets/sfx/wav/${id}.wav`);
  await copy(`public/sfx-library/${id}.ogg`, `assets/sfx/vorbis/${id}.ogg`);
  // The public Vorbis downloads are game-ready copies. Encode the actual PCM
  // master in the Ogg container with FLAC to preserve the original samples.
  files[`assets/sfx/ogg-flac/${id}.ogg`] = execFileSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-i', wav, '-map_metadata', '-1', '-fflags', '+bitexact',
    '-c:a', 'flac', '-flags:a', '+bitexact', '-serial_offset', '1', '-f', 'ogg', 'pipe:1',
  ], { maxBuffer: 8 * 1024 * 1024 });
  delete item.files;
}
json('assets/sfx/manifest.json', sfx);
await copy('public/audio-scenes/licenses/CC0-1.0-legalcode.txt', 'licenses/CC0-1.0.txt');

json('assets/vfx/palettes.json', PALETTES);
for (const preset of Object.keys(TEMPLATES)) {
  const settings = defaults(preset);
  const size = settings.resolution;
  const frames = await Promise.all(renderSequence(settings).map(rgba =>
    sharp(rgba, { raw: { width: size, height: size, channels: 4 } }).png().toBuffer(),
  ));
  files[`assets/vfx/${preset}/sheet.png`] = await sheet(frames, size, size, 4);
  json(`assets/vfx/${preset}/settings.json`, { ...settings, columns: 4, rows: 4 });
}

for (const name of ['project.godot', 'demo.tscn', 'demo.gd', 'HitFlash.gdshader']) await template(`godot/${name}`);
files['godot/HitFeel.gd'] = Buffer.from(recipes.godotHitFeel(DEFAULT_PARAMS));
const unity = 'unity/Assets/PixelArtVFX';
await template('unity/CreateDemo.cs', `${unity}/Editor/CreateDemo.cs`);
await template('unity/HitFeelDemo.cs', `${unity}/HitFeelDemo.cs`);
files[`${unity}/HitFeel.cs`] = Buffer.from(recipes.unityHitFeel(DEFAULT_PARAMS));
files[`${unity}/HitFlash.shader`] = Buffer.from(recipes.unityHitFlashShader(DEFAULT_PARAMS));
for (const folder of ['godot', unity]) {
  files[`${folder}/prop.png`] = files['assets/props/chest-wood/icon.png'];
  files[`${folder}/hit.wav`] = files['assets/sfx/wav/sword-hit.wav'];
}

await template('phaser/index.html');
await template('phaser/demo.mjs');
await copy('node_modules/phaser/dist/phaser.min.js', 'phaser/phaser.min.js');
await copy('node_modules/phaser/LICENSE.md', 'licenses/Phaser-MIT.md');
files['phaser/HitFeel.mjs'] = Buffer.from(recipes.phaserHitFeel(DEFAULT_PARAMS));
json('game-feel-presets.json', PRESETS);

const sortedFiles = Object.keys(files).sort();
json('manifest.json', {
  schemaVersion: 1,
  product: 'PixelArtVFX All-Access Studio Pack',
  props: props.map(({ id, name }) => ({ id, name, views })),
  soundCount: sfx.items.length,
  vfxPresets: Object.keys(TEMPLATES),
  files: sortedFiles.map(path => ({
    path, bytes: files[path].byteLength, sha256: createHash('sha256').update(files[path]).digest('hex'),
  })),
});

const output = resolve('.pro-pack/pixelartvfx-pro-pack.zip');
await mkdir(dirname(output), { recursive: true });
const archive = zipSync(Object.fromEntries([...sortedFiles, 'manifest.json'].map(path => [path, [
  files[path], { mtime: epoch, level: /\.(glb|ogg|png)$/.test(path) ? 0 : 6 },
]])));
const temp = `${output}.${process.pid}.tmp`;
try {
  await writeFile(temp, archive);
  await rename(temp, output);
} finally {
  await rm(temp, { force: true });
}
console.log(`${output} — ${archive.length} bytes, ${sortedFiles.length + 1} files`);
