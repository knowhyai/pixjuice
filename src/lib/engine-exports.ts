import { sheetFrame, sheetLayout } from "./sheet-layout";

export interface EngineSheet {
  w: number;
  h: number;
  n: number;
  fps: number;
  loop: boolean;
  pivot: readonly [number, number];
  image: string;
  columns?: number;
}

function frameName(i: number): string {
  return `frame_${String(i).padStart(4, "0")}`;
}

export function godotSpriteFrames(sheet: EngineSheet): string {
  const grid = sheetLayout(sheet.w, sheet.h, sheet.n, sheet.columns);
  const lines = [
    `[gd_resource type="SpriteFrames" load_steps=${sheet.n + 2} format=3]`,
    "",
    `[ext_resource type="Texture2D" path=${JSON.stringify(sheet.image)} id="1_atlas"]`,
  ];
  const frames: string[] = [];
  for (let i = 0; i < sheet.n; i++) {
    const id = frameName(i);
    const { x, y, w, h } = sheetFrame(grid, i);
    lines.push("", `[sub_resource type="AtlasTexture" id="${id}"]`,
      'atlas = ExtResource("1_atlas")', `region = Rect2(${x}, ${y}, ${w}, ${h})`, "filter_clip = true");
    frames.push(`{\n"duration": 1.0,\n"texture": SubResource("${id}")\n}`);
  }
  lines.push(
    "", "[resource]", 'animations = [{', `"frames": [${frames.join(", ")}],`,
    `"loop": ${sheet.loop},`, '"name": &"default",', `"speed": ${sheet.fps}`, "}]",
  );
  return lines.join("\n") + "\n";
}

export function phaserAtlas(sheet: EngineSheet) {
  const { w, h, n, image } = sheet;
  const grid = sheetLayout(w, h, n, sheet.columns);
  return {
    frames: Array.from({ length: n }, (_, i) => ({
      filename: frameName(i),
      frame: sheetFrame(grid, i),
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w, h },
      sourceSize: { w, h },
    })),
    meta: {
      image,
      format: "RGBA8888",
      size: { w: grid.width, h: grid.height },
      scale: "1",
    },
  };
}

export function unitySliceSpec(sheet: EngineSheet) {
  const { w, h, n, image, fps, loop, pivot } = sheet;
  const grid = sheetLayout(w, h, n, sheet.columns);
  return {
    image,
    width: grid.width,
    height: grid.height,
    cellWidth: w,
    cellHeight: h,
    columns: grid.cols,
    rows: grid.rows,
    frameCount: n,
    fps,
    loop,
    rectOrigin: "bottom-left",
    pivot: { x: pivot[0] / w, y: 1 - pivot[1] / h },
    textureImporter: {
      textureType: "Sprite",
      spriteImportMode: "Multiple",
      spriteMeshType: "FullRect",
      filterMode: "Point",
      textureCompression: "Uncompressed",
      maxTextureSize: 2 ** Math.ceil(Math.log2(Math.max(32, grid.width, grid.height))),
      alphaIsTransparency: true,
      mipmapEnabled: false,
      npotScale: "None",
    },
    frames: Array.from({ length: n }, (_, i) => {
      const frame = sheetFrame(grid, i);
      return {
        name: frameName(i),
        rect: { x: frame.x, y: grid.height - frame.y - h, width: w, height: h },
      };
    }),
  };
}
