import { strToU8, zipSync, zlibSync } from "fflate";
import { GIFEncoder } from "gifenc";
import { godotSpriteFrames, phaserAtlas, unitySliceSpec, type EngineSheet } from "../lib/engine-exports";
import { pngChunk } from "../lib/png-chunk";
import { sheetLayout } from "../lib/sheet-layout";
import CC0 from "../../public/audio-scenes/licenses/CC0-1.0-legalcode.txt?raw";
import { renderSequence } from "./engine";
import type { Settings } from "./settings";

type Frames = ReturnType<typeof renderSequence>;
export const GIF_DARK_BACKGROUND = [18, 16, 27] as const;

export function encodeSheet(settings: Settings, frames = renderSequence(settings)): Blob {
  const { resolution: cell, frames: count } = settings;
  const { width, height } = sheetLayout(cell, cell, count, count);
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 6], 8);
  const stride = width * 4 + 1; // PNG filter byte + RGBA pixels
  const scanlines = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    for (let i = 0; i < count; i++) {
      const row = frames[i].subarray(y * cell * 4, (y + 1) * cell * 4);
      scanlines.set(row, y * stride + 1 + i * cell * 4);
    }
  }
  return new Blob([
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    pngChunk("IHDR", header),
    pngChunk("IDAT", zlibSync(scanlines, { level: 3 })),
    pngChunk("IEND", new Uint8Array()),
  ], { type: "image/png" });
}

export function encodeGif(settings: Settings, transparent: boolean, frames: Frames = renderSequence(settings)): Blob {
  const { colors, resolution, fps, loop } = settings;
  const palette = [
    [...GIF_DARK_BACKGROUND],
    ...colors.map(color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16))),
  ];
  const matching = new Map(palette.slice(1).map(([r, g, b], index) => [(r << 16) | (g << 8) | b, index + 1]));
  const gif = GIFEncoder();
  frames.forEach((frame, i) => {
    const indices = new Uint8Array(resolution ** 2);
    for (let pixel = 0; pixel < indices.length; pixel++) {
      const offset = pixel * 4;
      if (frame[offset + 3]) indices[pixel] = matching.get((frame[offset] << 16) | (frame[offset + 1] << 8) | frame[offset + 2])!;
    }
    // GIF delays are whole centiseconds. Round the cumulative time to avoid accumulating drift.
    const delay = (Math.round((i + 1) * 100 / fps) - Math.round(i * 100 / fps)) * 10;
    gif.writeFrame(indices, resolution, resolution, {
      ...(i === 0 ? { palette } : {}),
      delay, repeat: loop ? 0 : -1,
      transparent, transparentIndex: 0, dispose: transparent ? 2 : 1,
    });
  });
  gif.finish();
  return new Blob([new Uint8Array(gif.bytes())], { type: "image/gif" });
}

export type Engine = "godot" | "unity" | "phaser";

function unityPlayer({ fps, loop }: EngineSheet) {
  return `using UnityEngine;

[RequireComponent(typeof(SpriteRenderer))]
public class PixelVfxPlayer : MonoBehaviour
{
    [SerializeField] private Sprite[] frames;
    [SerializeField, Min(1)] private int fps = ${fps};
    [SerializeField] private bool loop = ${loop ? "true" : "false"};
    private SpriteRenderer spriteRenderer;
    private float elapsed;

    private void OnEnable()
    {
        spriteRenderer = GetComponent<SpriteRenderer>();
        elapsed = 0f;
        if (frames != null && frames.Length > 0) spriteRenderer.sprite = frames[0];
    }

    private void Update()
    {
        if (frames == null || frames.Length == 0) return;
        elapsed += Time.deltaTime * Mathf.Max(1, fps);
        if (loop) elapsed %= frames.Length;
        else elapsed = Mathf.Min(elapsed, frames.Length - 1);
        spriteRenderer.sprite = frames[(int)elapsed];
    }
}
`;
}

function phaserExample({ fps, loop, n }: EngineSheet, key: string) {
  return `// Phaser 3. Call preload and create from your scene lifecycle.
const key = "${key}";

export function preload() {
  this.load.atlas(key, "effect.png", "effect.json");
}

export function create() {
  if (!this.anims.exists(key)) {
    this.anims.create({
      key,
      frames: this.anims.generateFrameNames(key, { prefix: "frame_", start: 0, end: ${n - 1}, zeroPad: 4 }),
      frameRate: ${fps},
      repeat: ${loop ? -1 : 0},
    });
  }
  return this.add.sprite(160, 120, key, "frame_0000").play(key);
}
`;
}

export async function encodeEngineZip(settings: Settings, engine: Engine, frames = renderSequence(settings)): Promise<Blob> {
  const { resolution, frames: n, fps, loop, template } = settings;
  const name = `pixel-vfx-${template}`;
  const sheet: EngineSheet = { w: resolution, h: resolution, n, fps, loop, pivot: [resolution / 2, resolution / 2], image: "effect.png", columns: n };
  const files: Record<string, Uint8Array> = {};
  const png = new Uint8Array(await encodeSheet(settings, frames).arrayBuffer());
  let instructions: string;
  if (engine === "godot") {
    const folder = `vfx/${name}`;
    files[`${folder}/effect.png`] = png;
    files[`${folder}/effect.tres`] = strToU8(godotSpriteFrames({ ...sheet, image: `res://${folder}/effect.png` }));
    instructions = `Copy the vfx folder into the root of your Godot 4 project, beside project.godot.
Add an AnimatedSprite2D and assign res://${folder}/effect.tres to Sprite Frames.
Select the default animation and play it. Set CanvasItem > Texture > Filter to Nearest.`;
  } else if (engine === "unity") {
    const spec = unitySliceSpec(sheet);
    files["effect.png"] = png;
    files["effect.slices.json"] = strToU8(JSON.stringify(spec, null, 2));
    files["PixelVfxPlayer.cs"] = strToU8(unityPlayer(sheet));
    instructions = `Copy effect.png and PixelVfxPlayer.cs under Assets. Use the 2D Sprite package.
In the texture Inspector select Sprite (2D and UI), Multiple, Full Rect, Point
filtering, no compression or mipmaps, and a Max Size of at least ${spec.textureImporter.maxTextureSize}.
Open Sprite Editor and Slice by Grid By Cell Size (${resolution} × ${resolution}), with zero
padding and a center pivot. The JSON sidecar lists exact bottom-left rectangles.
Apply, then add PixelVfxPlayer to a SpriteRenderer and assign the sprites left to right.`;
  } else {
    files["effect.png"] = png;
    files["effect.json"] = strToU8(JSON.stringify(phaserAtlas(sheet), null, 2));
    files["play-effect.js"] = strToU8(phaserExample(sheet, name));
    instructions = `Serve effect.png and effect.json with your Phaser 3 game. Adjust the paths
in play-effect.js to match your web root. Call preload and create with your Scene
as this, and set pixelArt: true in the game configuration for nearest filtering.`;
  }
  files["README.txt"] = strToU8(`PixelArtVFX — ${template}
${n} frames at ${fps} FPS · ${resolution} × ${resolution} per frame · ${n * resolution} × ${resolution} horizontal PNG
${loop ? "Loop" : "Play once"} · center pivot

${instructions}

Generated frames and example files are dedicated under CC0 1.0 Universal.
Commercial use and modification are allowed without attribution. See LICENSE.txt.
https://creativecommons.org/publicdomain/zero/1.0/
`);
  files["LICENSE.txt"] = strToU8(CC0);
  return new Blob([new Uint8Array(zipSync(files, { level: 3 }))], { type: "application/zip" });
}
