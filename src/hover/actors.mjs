// The recurring performers of the hover previews: the knight, his sword and the impact star.
// Characters draw at double pixel scale — a 12×15 knight is 24×30 on the 160×90 stage — so they
// stay readable on a card a few hundred CSS pixels wide.
import { C, line, rect, sprite } from "./draw.mjs";
import { KNIGHT } from "./sprites.mjs";

export const SCALE = 2;

/** A character with its feet on `ground`; `x` is its left edge. `sx`/`sy` are squash factors. */
export function actor(ctx, rows, x, ground, colors, { sx = 1, sy = 1, ax = 0, flip = false, ...rest } = {}) {
  sprite(ctx, rows, x, ground, colors, { sx: SCALE * sx, sy: SCALE * sy, ax, ay: 1, flip, ...rest });
}
export const widthOf = rows => rows[0].length * SCALE;
export const heightOf = rows => rows.length * SCALE;

/** The knight standing on `ground` (feet at that row). */
export const knight = (ctx, colors, x, ground, options = {}) => actor(ctx, KNIGHT, x, ground, colors, options);

// Sword tip offsets from the hand at double scale: at rest, raised, contact, follow-through.
export const SWORD_TIPS = [[16, -10], [-9, -19], [22, -4], [19, 7]];
/** The sword held at (hx, hy) in one of four poses; `glint` lights the tip. */
export function sword(ctx, hx, hy, pose, glint = false) {
  const [dx, dy] = SWORD_TIPS[pose];
  line(ctx, hx, hy, hx + dx, hy + dy, C.steel);
  line(ctx, hx + 1, hy + 1, hx + dx + 1, hy + dy + 1, C.steelDark);
  rect(ctx, C.gold, hx - 1, hy - 1, 4, 4);
  if (glint) rect(ctx, C.white, hx + dx - 1, hy + dy - 1, 3, 3);
}

/** A four-point pixel star: impact flashes and sparkles. */
export function star(ctx, x, y, size, color) {
  rect(ctx, color, x - size, y, size * 2 + 1, 2);
  rect(ctx, color, x, y - size, 2, size * 2 + 1);
  if (size > 2) for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) rect(ctx, color, x + sx * (size - 2), y + sy * (size - 2), 2, 2);
  rect(ctx, C.white, x, y, 2, 2);
}
