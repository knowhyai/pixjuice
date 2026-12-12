#!/usr/bin/env node
// Deterministic Dark Fantasy Pixel UI Kit generator (CC0 1.0).
// Produces 36 transparent pixel-art PNGs across 6 categories, a 16:9 HUD preview card,
// manifest.json with 9-Slice margins, and a single compact CC0 ZIP archive (< 2 MB).
// Zero external network/AI dependencies; pure deterministic RGBA PNG + fflate ZIP.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { strToU8, zipSync } from "fflate";
import { hexToRgb, UI_KIT_CATEGORIES, UI_KIT_PALETTES } from "../src/data/ui-kit-palettes.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const OUT_DIR = join(ROOT, "public/ui-kit");
const ZIP_NAME = "pixelartvfx-dark-fantasy-ui-kit-cc0.zip";
const MASTER = UI_KIT_PALETTES[0].colors;
const RGB = Object.fromEntries(Object.entries(MASTER).map(([k, v]) => [k, hexToRgb(v)]));

// --- Deterministic PNG encoder (RGBA 8-bit, zero dependencies) ---
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
}

// --- Crisp integer pixel canvas ---
class PixelGrid {
  constructor(width, height) {
    this.w = width;
    this.h = height;
    this.data = Buffer.alloc(width * height * 4);
  }
  px(x, y, colorKey, a = 255) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const idx = (iy * this.w + ix) * 4;
    if (!colorKey) {
      this.data[idx] = this.data[idx + 1] = this.data[idx + 2] = this.data[idx + 3] = 0;
      return;
    }
    const [r, g, b] = RGB[colorKey];
    this.data[idx] = r;
    this.data[idx + 1] = g;
    this.data[idx + 2] = b;
    this.data[idx + 3] = a;
  }
  rect(x, y, w, h, colorKey, a = 255) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) this.px(x + dx, y + dy, colorKey, a);
    }
  }
  clear(x, y, w, h) {
    this.rect(x, y, w, h, null, 0);
  }
  hline(x, y, len, colorKey) {
    for (let i = 0; i < len; i++) this.px(x + i, y, colorKey);
  }
  vline(x, y, len, colorKey) {
    for (let i = 0; i < len; i++) this.px(x, y + i, colorKey);
  }
  strokeRect(x, y, w, h, colorKey) {
    this.hline(x, y, w, colorKey);
    this.hline(x, y + h - 1, w, colorKey);
    this.vline(x, y, h, colorKey);
    this.vline(x + w - 1, y, h, colorKey);
  }
  bevelBox(x, y, w, h, { outer = "ink", hi = "stone4", mid = "stone2", lo = "stone0", fill = "stone1", cutCorners = 1 } = {}) {
    this.rect(x, y, w, h, fill);
    this.strokeRect(x, y, w, h, outer);
    this.hline(x + 1, y + 1, w - 2, hi);
    this.vline(x + 1, y + 1, h - 2, mid);
    this.hline(x + 1, y + h - 2, w - 2, lo);
    this.vline(x + w - 2, y + 1, h - 2, lo);
    if (cutCorners >= 1) {
      this.px(x, y, null);
      this.px(x + w - 1, y, null);
      this.px(x, y + h - 1, null);
      this.px(x + w - 1, y + h - 1, null);
      this.px(x + 1, y + 1, outer);
      this.px(x + w - 2, y + 1, outer);
      this.px(x + 1, y + h - 2, outer);
      this.px(x + w - 2, y + h - 2, outer);
    }
    if (cutCorners >= 2) {
      for (const [cx, cy] of [
        [x + 1, y], [x, y + 1], [x + w - 2, y], [x + w - 1, y + 1],
        [x + 1, y + h - 1], [x, y + h - 2], [x + w - 2, y + h - 1], [x + w - 1, y + h - 2],
      ]) this.px(cx, cy, null);
      for (const [cx, cy] of [
        [x + 2, y + 1], [x + 1, y + 2], [x + w - 3, y + 1], [x + w - 2, y + 2],
        [x + 2, y + h - 2], [x + 1, y + h - 3], [x + w - 3, y + h - 2], [x + w - 2, y + h - 3],
      ]) this.px(cx, cy, outer);
    }
  }
  rivet(x, y, light = "gold3", mid = "gold2", dark = "gold0") {
    this.px(x, y, light);
    this.px(x + 1, y, mid);
    this.px(x, y + 1, mid);
    this.px(x + 1, y + 1, dark);
  }
  cornerClasp(x, y, dx, dy, colorHi = "gold3", colorMid = "gold2", colorLo = "gold0") {
    // 5px ornate L-clasp anchored at corner
    for (let i = 0; i < 6; i++) {
      this.px(x + i * dx, y, i === 0 ? colorHi : i < 4 ? colorMid : colorLo);
      this.px(x, y + i * dy, i === 0 ? colorHi : i < 4 ? colorMid : colorLo);
    }
    this.px(x + dx, y + dy, colorHi);
    this.px(x + 2 * dx, y + dy, colorLo);
    this.px(x + dx, y + 2 * dy, colorLo);
  }
  drawPattern(ox, oy, rows, legend) {
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === "." || ch === " ") continue;
        const key = legend[ch];
        if (key) this.px(ox + x, oy + y, key);
      }
    }
  }
  blit(src, ox, oy, scale = 1) {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const sidx = (y * src.w + x) * 4;
        const a = src.data[sidx + 3];
        if (a === 0) continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const dx = ox + x * scale + sx;
            const dy = oy + y * scale + sy;
            if (dx < 0 || dy < 0 || dx >= this.w || dy >= this.h) continue;
            const didx = (dy * this.w + dx) * 4;
            this.data[didx] = src.data[sidx];
            this.data[didx + 1] = src.data[sidx + 1];
            this.data[didx + 2] = src.data[sidx + 2];
            this.data[didx + 3] = a;
          }
        }
      }
    }
  }
  toPng() {
    return encodePng(this.w, this.h, this.data);
  }
}

// --- Shared drawing helpers for cohesive Dark Fantasy style ---
function drawStatusBar(w, h, { frameHi = "metal3", frameMid = "metal2", frameLo = "metal0", trim = "gold2", trimHi = "gold3", trimLo = "gold0", fill0, fill1, fill2, fill3, fillRatio = 0.78, notches = 0, ornateEnds = false }) {
  const g = new PixelGrid(w, h);
  const padX = ornateEnds ? 4 : 1;
  const padY = ornateEnds ? 2 : 1;
  const bw = w - padX * 2;
  const bh = h - padY * 2;
  g.bevelBox(padX, padY, bw, bh, { outer: "ink", hi: frameHi, mid: frameMid, lo: frameLo, fill: "stone1", cutCorners: 1 });
  // Inner gold/iron bevel rim
  g.strokeRect(padX + 2, padY + 2, bw - 4, bh - 4, trimLo);
  g.hline(padX + 3, padY + 2, bw - 6, trim);
  // Recessed bar trough
  const tx = padX + 4;
  const ty = padY + 4;
  const tw = bw - 8;
  const th = bh - 8;
  g.rect(tx, ty, tw, th, "ink");
  g.rect(tx + 1, ty + 1, tw - 2, th - 2, "stone0");
  // Faceted fill inside trough
  const fw = Math.max(4, Math.floor((tw - 2) * fillRatio));
  const fx = tx + 1;
  const fy = ty + 1;
  const fh = th - 2;
  g.rect(fx, fy, fw, fh, fill1);
  if (fh >= 4) {
    g.hline(fx, fy, fw, fill3);
    g.hline(fx, fy + 1, fw, fill2);
    g.hline(fx, fy + fh - 1, fw, fill0);
    // Crisp specular gleam pixels near top-left
    g.hline(fx + 2, fy, Math.min(10, fw - 3), fill3);
    // Diagonal subtle pixel sheen
    for (let x = 6; x < fw - 4; x += 14) {
      g.px(fx + x, fy + 1, fill3);
      g.px(fx + x + 1, fy + 2, fill2);
    }
    // Bright trailing tip edge
    g.vline(fx + fw - 1, fy, fh, fill3);
  }
  // Optional segment notches
  if (notches > 0) {
    for (let i = 1; i < notches; i++) {
      const nx = tx + Math.round((tw * i) / notches);
      g.vline(nx, ty, th, "ink");
      g.px(nx, padY + 2, trimHi);
      g.px(nx, padY + bh - 3, trimLo);
    }
  }
  // Corner rivets
  g.rivet(padX + 2, padY + 2, trimHi, trim, trimLo);
  g.rivet(padX + bw - 4, padY + 2, trimHi, trim, trimLo);
  g.rivet(padX + 2, padY + bh - 4, trimHi, trim, trimLo);
  g.rivet(padX + bw - 4, padY + bh - 4, trimHi, trim, trimLo);

  if (ornateEnds) {
    // Twin forged-gold boss endcaps + central skull crown accent
    for (const ex of [0, w - 7]) {
      g.bevelBox(ex, 0, 7, h, { outer: "ink", hi: trimHi, mid: trim, lo: trimLo, fill: "gold1", cutCorners: 1 });
      g.vline(ex + 3, 4, h - 8, "stone1");
      g.px(ex + 3, Math.floor(h / 2) - 1, fill2);
      g.px(ex + 3, Math.floor(h / 2), fill3);
    }
    // Top center crest diamond
    const cx = Math.floor(w / 2);
    g.rect(cx - 5, 0, 11, 5, "ink");
    g.rect(cx - 4, 1, 9, 3, trim);
    g.hline(cx - 3, 1, 7, trimHi);
    g.px(cx, 2, fill3);
    g.px(cx - 1, 2, fill2);
    g.px(cx + 1, 2, fill2);
  }
  return g;
}

function drawButtonFace(g, x, y, w, h, { body0, body1, body2, body3, borderHi = "gold3", borderMid = "gold2", borderLo = "gold0", pressed = false, hover = false }) {
  const oy = pressed ? y + 1 : y;
  const bh = pressed ? h - 1 : h;
  g.bevelBox(x, oy, w, bh, { outer: "ink", hi: hover ? body3 : body2, mid: body2, lo: body0, fill: body1, cutCorners: 1 });
  // Top specular rim & bottom thick forged bevel
  g.hline(x + 3, oy + 2, w - 6, hover ? borderHi : body3);
  g.hline(x + 3, oy + bh - 3, w - 6, body0);
  if (!pressed) g.hline(x + 3, oy + bh - 4, w - 6, body0);
  // Corner studs
  g.rivet(x + 3, oy + 3, borderHi, borderMid, borderLo);
  g.rivet(x + w - 5, oy + 3, borderHi, borderMid, borderLo);
  g.rivet(x + 3, oy + bh - 5, borderMid, borderLo, "ink");
  g.rivet(x + w - 5, oy + bh - 5, borderMid, borderLo, "ink");
  // Subtle inner ornamental bars
  g.hline(x + 8, oy + 4, w - 16, hover ? body3 : body2);
  g.hline(x + 12, oy + Math.floor(bh / 2), w - 24, body2);
  if (hover) {
    // Side wing highlights
    g.vline(x + 2, oy + 6, bh - 12, borderHi);
    g.vline(x + w - 3, oy + 6, bh - 12, borderHi);
  }
}

function drawSlotBase(g, x, y, s, { rimHi = "metal3", rimMid = "metal2", rimLo = "metal0", innerBg = "stone0", goldCorner = false }) {
  g.bevelBox(x, y, s, s, { outer: "ink", hi: rimHi, mid: rimMid, lo: rimLo, fill: "stone2", cutCorners: 1 });
  g.strokeRect(x + 3, y + 3, s - 6, s - 6, "ink");
  g.rect(x + 4, y + 4, s - 8, s - 8, innerBg);
  // Subtle inset top/left shadow & bottom/right bounce
  g.hline(x + 4, y + 4, s - 8, "ink");
  g.vline(x + 4, y + 4, s - 8, "ink");
  g.hline(x + 5, y + s - 5, s - 10, "stone2");
  g.vline(x + s - 5, y + 5, s - 10, "stone2");
  if (goldCorner) {
    g.cornerClasp(x + 1, y + 1, 1, 1);
    g.cornerClasp(x + s - 2, y + 1, -1, 1);
    g.cornerClasp(x + 1, y + s - 2, 1, -1);
    g.cornerClasp(x + s - 2, y + s - 2, -1, -1);
  } else {
    g.px(x + 2, y + 2, rimHi);
    g.px(x + s - 3, y + 2, rimMid);
    g.px(x + 2, y + s - 3, rimLo);
    g.px(x + s - 3, y + s - 3, rimLo);
  }
}

// --- 36 Handcrafted Pixel UI Kit Sprites (6 categories × 6 items) ---
const ITEM_SPECS = [
  // ==================== 1. BARS (6) ====================
  {
    id: "ui-hp-bar", category: "bars", width: 96, height: 20,
    margin: { left: 10, right: 10, top: 5, bottom: 5 }, sliceable: true,
    tags: ["hp", "health", "bar", "crimson", "vitality", "hud", "gauge", "9-slice"],
    draw: () => drawStatusBar(96, 20, { fill0: "accent0", fill1: "accent1", fill2: "accent2", fill3: "accent3", fillRatio: 0.82 }),
  },
  {
    id: "ui-mp-bar", category: "bars", width: 96, height: 20,
    margin: { left: 10, right: 10, top: 5, bottom: 5 }, sliceable: true,
    tags: ["mp", "mana", "bar", "magic", "sapphire", "hud", "gauge", "9-slice"],
    draw: () => drawStatusBar(96, 20, { frameHi: "metal3", trim: "metal2", trimHi: "metal3", trimLo: "metal0", fill0: "mana0", fill1: "mana1", fill2: "mana2", fill3: "mana3", fillRatio: 0.74 }),
  },
  {
    id: "ui-xp-bar", category: "bars", width: 112, height: 16,
    margin: { left: 8, right: 8, top: 4, bottom: 4 }, sliceable: true,
    tags: ["xp", "exp", "experience", "progress", "bar", "gold", "level", "9-slice"],
    draw: () => drawStatusBar(112, 16, { fill0: "xp0", fill1: "xp1", fill2: "xp2", fill3: "gold3", fillRatio: 0.65, notches: 5 }),
  },
  {
    id: "ui-boss-hp-bar", category: "bars", width: 144, height: 28,
    margin: { left: 18, right: 18, top: 8, bottom: 8 }, sliceable: true,
    tags: ["boss", "hp", "health", "bar", "encounters", "hud", "ornate", "9-slice"],
    draw: () => drawStatusBar(144, 28, { fill0: "accent0", fill1: "accent1", fill2: "accent2", fill3: "accent3", fillRatio: 0.9, notches: 4, ornateEnds: true }),
  },
  {
    id: "ui-stamina-bar", category: "bars", width: 96, height: 16,
    margin: { left: 10, right: 10, top: 4, bottom: 4 }, sliceable: true,
    tags: ["stamina", "energy", "endurance", "bar", "emerald", "hud", "9-slice"],
    draw: () => drawStatusBar(96, 16, { trim: "metal2", trimHi: "metal3", trimLo: "metal0", fill0: "ok0", fill1: "ok1", fill2: "ok2", fill3: "ok3", fillRatio: 0.7, notches: 3 }),
  },
  {
    id: "ui-shield-bar", category: "bars", width: 96, height: 16,
    margin: { left: 10, right: 10, top: 4, bottom: 4 }, sliceable: true,
    tags: ["shield", "ward", "armor", "barrier", "bar", "cyan", "hud", "9-slice"],
    draw: () => drawStatusBar(96, 16, { frameHi: "mana3", trim: "mana2", trimHi: "mana3", trimLo: "mana0", fill0: "mana0", fill1: "mana2", fill2: "mana3", fill3: "scroll3", fillRatio: 0.62 }),
  },

  // ==================== 2. PANELS (6) ====================
  {
    id: "ui-dialog-panel", category: "panels", width: 64, height: 64,
    margin: { left: 12, right: 12, top: 12, bottom: 12 }, sliceable: true,
    tags: ["dialog", "dialogue", "panel", "window", "modal", "stone", "box", "9-slice"],
    draw: () => {
      const g = new PixelGrid(64, 64);
      g.bevelBox(0, 0, 64, 64, { outer: "ink", hi: "metal3", mid: "metal2", lo: "metal0", fill: "stone2", cutCorners: 2 });
      g.strokeRect(4, 4, 56, 56, "ink");
      g.rect(5, 5, 54, 54, "stone1");
      g.strokeRect(6, 6, 52, 52, "stone3");
      g.hline(7, 57, 50, "stone0");
      g.vline(57, 7, 50, "stone0");
      // Subtle chiseled stone masonry lines on outer rim
      for (const p of [20, 44]) {
        g.vline(p, 1, 3, "stone0");
        g.vline(p, 60, 3, "stone0");
        g.hline(1, p, 3, "stone0");
        g.hline(60, p, 3, "stone0");
      }
      // Corner iron-brass rivets
      for (const [rx, ry] of [[3, 3], [59, 3], [3, 59], [59, 59]]) g.rivet(rx, ry, "gold3", "gold2", "gold0");
      return g;
    },
  },
  {
    id: "ui-boss-panel", category: "panels", width: 64, height: 64,
    margin: { left: 14, right: 14, top: 14, bottom: 14 }, sliceable: true,
    tags: ["boss", "quest", "panel", "window", "gold", "ornate", "modal", "9-slice"],
    draw: () => {
      const g = new PixelGrid(64, 64);
      g.bevelBox(0, 0, 64, 64, { outer: "ink", hi: "gold3", mid: "gold2", lo: "gold0", fill: "gold1", cutCorners: 2 });
      g.strokeRect(4, 4, 56, 56, "ink");
      g.rect(5, 5, 54, 54, "stone1");
      g.strokeRect(6, 6, 52, 52, "gold0");
      g.strokeRect(7, 7, 50, 50, "stone0");
      g.cornerClasp(2, 2, 1, 1);
      g.cornerClasp(61, 2, -1, 1);
      g.cornerClasp(2, 61, 1, -1);
      g.cornerClasp(61, 61, -1, -1);
      // Center cardinal ruby studs
      for (const [cx, cy] of [[31, 1], [31, 61], [1, 31], [61, 31]]) {
        g.rect(cx, cy, 2, 2, "accent2");
        g.px(cx, cy, "accent3");
      }
      return g;
    },
  },
  {
    id: "ui-scroll-panel", category: "panels", width: 64, height: 64,
    margin: { left: 12, right: 12, top: 12, bottom: 12 }, sliceable: true,
    tags: ["scroll", "parchment", "notice", "quest", "panel", "letter", "9-slice"],
    draw: () => {
      const g = new PixelGrid(64, 64);
      // Main weathered parchment sheet
      g.rect(4, 5, 56, 54, "scroll2");
      g.strokeRect(4, 5, 56, 54, "ink");
      g.hline(5, 6, 54, "scroll3");
      g.vline(5, 6, 52, "scroll3");
      g.vline(58, 6, 52, "scroll1");
      g.strokeRect(8, 10, 48, 44, "scroll1");
      // Subtle parchment age speckles (strictly deterministic)
      for (const [sx, sy] of [[11, 14], [48, 16], [15, 47], [51, 43], [29, 12], [38, 50]]) g.px(sx, sy, "scroll1");
      // Rolled wooden/gold top & bottom rods
      for (const ry of [0, 57]) {
        g.bevelBox(1, ry, 62, 7, { outer: "ink", hi: "scroll3", mid: "scroll2", lo: "scroll0", fill: "scroll1", cutCorners: 1 });
        // Gold end finials
        g.bevelBox(0, ry + 1, 5, 5, { outer: "ink", hi: "gold3", mid: "gold2", lo: "gold0", fill: "gold1", cutCorners: 0 });
        g.bevelBox(59, ry + 1, 5, 5, { outer: "ink", hi: "gold3", mid: "gold2", lo: "gold0", fill: "gold1", cutCorners: 0 });
      }
      return g;
    },
  },
  {
    id: "ui-tooltip-panel", category: "panels", width: 48, height: 48,
    margin: { left: 8, right: 8, top: 8, bottom: 8 }, sliceable: true,
    tags: ["tooltip", "popup", "skill", "info", "panel", "box", "9-slice"],
    draw: () => {
      const g = new PixelGrid(48, 48);
      g.bevelBox(0, 0, 48, 48, { outer: "ink", hi: "stone4", mid: "stone3", lo: "stone0", fill: "stone0", cutCorners: 1 });
      g.strokeRect(3, 3, 42, 42, "gold1");
      g.hline(4, 3, 40, "gold2");
      g.px(3, 3, "gold3");
      g.px(44, 3, "gold3");
      g.px(3, 44, "gold0");
      g.px(44, 44, "gold0");
      return g;
    },
  },
  {
    id: "ui-hud-banner", category: "panels", width: 112, height: 32,
    margin: { left: 16, right: 16, top: 8, bottom: 8 }, sliceable: true,
    tags: ["banner", "header", "plate", "top", "hud", "level-up", "title", "9-slice"],
    draw: () => {
      const g = new PixelGrid(112, 32);
      // Winged banner base
      g.bevelBox(4, 2, 104, 28, { outer: "ink", hi: "metal3", mid: "metal2", lo: "metal0", fill: "stone1", cutCorners: 2 });
      g.strokeRect(8, 5, 96, 22, "gold1");
      g.hline(9, 5, 94, "gold2");
      g.hline(9, 26, 94, "gold0");
      // Notched left/right brass tabs
      for (const bx of [0, 105]) {
        g.bevelBox(bx, 7, 7, 18, { outer: "ink", hi: "gold3", mid: "gold2", lo: "gold0", fill: "gold1", cutCorners: 1 });
        g.px(bx + 3, 15, "accent2");
        g.px(bx + 3, 16, "accent3");
      }
      // Top & bottom center crown studs
      g.rect(52, 0, 8, 4, "ink");
      g.rect(53, 1, 6, 2, "gold2");
      g.hline(54, 1, 4, "gold3");
      g.rect(52, 28, 8, 4, "ink");
      g.rect(53, 29, 6, 2, "gold1");
      return g;
    },
  },
  {
    id: "ui-minimap-frame", category: "panels", width: 64, height: 64,
    margin: { left: 10, right: 10, top: 10, bottom: 10 }, sliceable: true,
    tags: ["minimap", "radar", "map", "frame", "hud", "compass", "9-slice"],
    draw: () => {
      const g = new PixelGrid(64, 64);
      g.bevelBox(0, 0, 64, 64, { outer: "ink", hi: "metal3", mid: "metal2", lo: "metal0", fill: "stone2", cutCorners: 2 });
      g.strokeRect(5, 5, 54, 54, "gold1");
      g.strokeRect(6, 6, 52, 52, "ink");
      // Clear inner viewport so devs drop their real minimap texture right behind it!
      g.clear(7, 7, 50, 50);
      // Corner rivets
      for (const [rx, ry] of [[3, 3], [59, 3], [3, 59], [59, 59]]) g.rivet(rx, ry, "gold3", "gold2", "gold0");
      // Compass cardinal pips (N bright crimson-gold, E/S/W gold)
      g.rect(29, 0, 6, 6, "ink");
      g.rect(30, 1, 4, 4, "gold2");
      g.rect(31, 2, 2, 2, "accent2");
      g.px(31, 2, "accent3");
      for (const [cx, cy] of [[30, 59], [1, 30], [59, 30]]) {
        g.rect(cx, cy, 4, 4, "ink");
        g.rect(cx + 1, cy + 1, 2, 2, "gold2");
      }
      return g;
    },
  },

  // ==================== 3. SLOTS (6) ====================
  {
    id: "ui-slot-normal", category: "slots", width: 32, height: 32,
    margin: { left: 6, right: 6, top: 6, bottom: 6 }, sliceable: true,
    tags: ["slot", "inventory", "bag", "item", "grid", "cell", "9-slice"],
    draw: () => {
      const g = new PixelGrid(32, 32);
      drawSlotBase(g, 0, 0, 32, {});
      return g;
    },
  },
  {
    id: "ui-slot-selected", category: "slots", width: 32, height: 32,
    margin: { left: 6, right: 6, top: 6, bottom: 6 }, sliceable: true,
    tags: ["slot", "selected", "active", "focus", "highlight", "inventory", "9-slice"],
    draw: () => {
      const g = new PixelGrid(32, 32);
      drawSlotBase(g, 0, 0, 32, { rimHi: "gold3", rimMid: "gold2", rimLo: "gold0", innerBg: "stone1", goldCorner: true });
      g.strokeRect(4, 4, 24, 24, "gold2");
      g.hline(5, 4, 22, "gold3");
      return g;
    },
  },
  {
    id: "ui-slot-epic", category: "slots", width: 32, height: 32,
    margin: { left: 6, right: 6, top: 6, bottom: 6 }, sliceable: true,
    tags: ["slot", "epic", "rare", "legendary", "loot", "rarity", "inventory", "9-slice"],
    draw: () => {
      const g = new PixelGrid(32, 32);
      drawSlotBase(g, 0, 0, 32, { rimHi: "accent3", rimMid: "accent2", rimLo: "accent0", innerBg: "stone1", goldCorner: true });
      g.strokeRect(4, 4, 24, 24, "accent1");
      // Top/bottom/side jewel pips
      for (const [jx, jy] of [[15, 1], [15, 29], [1, 15], [29, 15]]) {
        g.rect(jx, jy, 2, 2, "accent2");
        g.px(jx, jy, "accent3");
      }
      return g;
    },
  },
  {
    id: "ui-slot-equip", category: "slots", width: 32, height: 32,
    margin: { left: 6, right: 6, top: 6, bottom: 6 }, sliceable: true,
    tags: ["slot", "equipment", "weapon", "armor", "gear", "inventory", "9-slice"],
    draw: () => {
      const g = new PixelGrid(32, 32);
      drawSlotBase(g, 0, 0, 32, { rimHi: "metal3", rimMid: "gold2", rimLo: "metal0", innerBg: "stone0" });
      // Subtle etched shield + blade watermark inside slot
      const watermark = [
        "............ss..",
        "...........sss..",
        "..........sss...",
        "...mmmm..sss....",
        "..mddddmsss.....",
        "..mdddddss......",
        "..mdddddm.......",
        "..mdddddm.......",
        "...mdddm........",
        "....mdm.........",
        ".....m..........",
      ];
      g.drawPattern(8, 10, watermark, { m: "stone3", d: "stone2", s: "stone4" });
      return g;
    },
  },
  {
    id: "ui-hotbar-4", category: "slots", width: 128, height: 36,
    margin: { left: 8, right: 8, top: 6, bottom: 6 }, sliceable: true,
    tags: ["hotbar", "actionbar", "skillbar", "quickslot", "slots", "hud", "9-slice"],
    draw: () => {
      const g = new PixelGrid(128, 36);
      g.bevelBox(0, 0, 128, 36, { outer: "ink", hi: "metal3", mid: "metal2", lo: "metal0", fill: "stone1", cutCorners: 1 });
      for (let i = 0; i < 4; i++) {
        const sx = 4 + i * 30;
        drawSlotBase(g, sx, 3, 30, { rimHi: i === 0 ? "gold3" : "metal3", rimMid: i === 0 ? "gold2" : "metal1", rimLo: "stone0", goldCorner: i === 0 });
        if (i > 0) g.rivet(sx - 1, 1, "gold3", "gold2", "gold0");
      }
      g.rivet(2, 2, "gold3", "gold2", "gold0");
      g.rivet(124, 2, "gold3", "gold2", "gold0");
      g.rivet(2, 32, "gold2", "gold0", "ink");
      g.rivet(124, 32, "gold2", "gold0", "ink");
      return g;
    },
  },
  {
    id: "ui-slot-locked", category: "slots", width: 32, height: 32,
    margin: { left: 6, right: 6, top: 6, bottom: 6 }, sliceable: true,
    tags: ["slot", "locked", "cooldown", "disabled", "gray", "inventory", "9-slice"],
    draw: () => {
      const g = new PixelGrid(32, 32);
      drawSlotBase(g, 0, 0, 32, { rimHi: "stone4", rimMid: "stone3", rimLo: "stone0", innerBg: "stone0" });
      // Diagonal cooldown dither pattern inside trough
      for (let y = 5; y < 27; y++) {
        for (let x = 5; x < 27; x++) {
          if ((x + y) % 4 === 0) g.px(x, y, "stone1");
        }
      }
      // Crisp forged iron padlock icon in center
      const lock = [
        "...oooo...",
        "..ommmmo..",
        "..om..mo..",
        "..om..mo..",
        ".oooooooo.",
        ".omhhhhmo.",
        ".ommoommo.",
        ".ommoommo.",
        ".ommmmmmo.",
        ".oooooooo.",
      ];
      g.drawPattern(11, 11, lock, { o: "ink", m: "metal1", h: "metal3" });
      return g;
    },
  },

  // ==================== 4. BUTTONS (6) ====================
  {
    id: "ui-btn-primary", category: "buttons", width: 64, height: 72,
    margin: { left: 8, right: 8, top: 6, bottom: 6 }, sliceable: true,
    states: ["default", "hover", "pressed"], frameHeight: 24,
    tags: ["button", "primary", "cta", "action", "states", "hover", "pressed", "9-slice"],
    draw: () => {
      const g = new PixelGrid(64, 72);
      // 3 stacked 64x24 states: Default (0), Hover (24), Pressed (48)
      drawButtonFace(g, 0, 0, 64, 24, { body0: "gold0", body1: "gold1", body2: "gold2", body3: "gold3" });
      drawButtonFace(g, 0, 24, 64, 24, { body0: "gold1", body1: "gold2", body2: "gold3", body3: "scroll3", hover: true });
      drawButtonFace(g, 0, 48, 64, 24, { body0: "ink", body1: "gold0", body2: "gold1", body3: "gold2", pressed: true });
      return g;
    },
  },
  {
    id: "ui-btn-secondary", category: "buttons", width: 64, height: 24,
    margin: { left: 8, right: 8, top: 6, bottom: 6 }, sliceable: true,
    tags: ["button", "secondary", "stone", "slate", "menu", "cancel", "9-slice"],
    draw: () => {
      const g = new PixelGrid(64, 24);
      drawButtonFace(g, 0, 0, 64, 24, { body0: "stone0", body1: "stone2", body2: "stone3", body3: "stone4", borderHi: "metal3", borderMid: "metal2", borderLo: "metal0" });
      return g;
    },
  },
  {
    id: "ui-btn-confirm", category: "buttons", width: 64, height: 24,
    margin: { left: 8, right: 8, top: 6, bottom: 6 }, sliceable: true,
    tags: ["button", "confirm", "accept", "ok", "green", "emerald", "9-slice"],
    draw: () => {
      const g = new PixelGrid(64, 24);
      drawButtonFace(g, 0, 0, 64, 24, { body0: "ok0", body1: "ok1", body2: "ok2", body3: "ok3" });
      return g;
    },
  },
  {
    id: "ui-btn-danger", category: "buttons", width: 64, height: 24,
    margin: { left: 8, right: 8, top: 6, bottom: 6 }, sliceable: true,
    tags: ["button", "danger", "delete", "attack", "red", "crimson", "9-slice"],
    draw: () => {
      const g = new PixelGrid(64, 24);
      drawButtonFace(g, 0, 0, 64, 24, { body0: "accent0", body1: "accent1", body2: "accent2", body3: "accent3" });
      return g;
    },
  },
  {
    id: "ui-btn-close", category: "buttons", width: 24, height: 24,
    margin: { left: 6, right: 6, top: 6, bottom: 6 }, sliceable: true,
    tags: ["button", "close", "exit", "cancel", "icon", "round", "x"],
    draw: () => {
      const g = new PixelGrid(24, 24);
      g.bevelBox(1, 1, 22, 22, { outer: "ink", hi: "metal3", mid: "metal2", lo: "metal0", fill: "stone2", cutCorners: 2 });
      g.strokeRect(4, 4, 16, 16, "gold1");
      g.rect(5, 5, 14, 14, "accent0");
      // Crisp pixel X cross
      for (let i = 0; i < 8; i++) {
        g.px(8 + i, 8 + i, "scroll3");
        g.px(9 + i, 8 + i, "accent3");
        g.px(15 - i, 8 + i, "scroll3");
        g.px(14 - i, 8 + i, "accent3");
      }
      return g;
    },
  },
  {
    id: "ui-slider-track", category: "buttons", width: 96, height: 24,
    margin: { left: 10, right: 10, top: 6, bottom: 6 }, sliceable: true,
    tags: ["slider", "track", "knob", "volume", "settings", "control", "9-slice"],
    draw: () => {
      const g = new PixelGrid(96, 24);
      // Horizontal recessed rail
      g.bevelBox(2, 7, 92, 10, { outer: "ink", hi: "metal2", mid: "stone3", lo: "stone0", fill: "stone0", cutCorners: 1 });
      // Active golden fill left of thumb
      g.rect(5, 10, 50, 4, "gold1");
      g.hline(5, 10, 50, "gold3");
      g.hline(5, 11, 50, "gold2");
      // Tick marks along right track
      for (const tx of [24, 48, 72]) {
        g.vline(tx, 4, 3, "metal2");
        g.vline(tx, 17, 3, "metal1");
      }
      // Faceted diamond-crested brass handle knob centered at x=56
      g.bevelBox(49, 2, 14, 20, { outer: "ink", hi: "gold3", mid: "gold2", lo: "gold0", fill: "gold1", cutCorners: 2 });
      g.rect(53, 7, 6, 10, "stone1");
      g.vline(55, 8, 8, "gold3");
      g.vline(56, 8, 8, "gold2");
      return g;
    },
  },

  // ==================== 5. BADGES (6) ====================
  {
    id: "ui-badge-heart", category: "badges", width: 24, height: 24,
    margin: { left: 4, right: 4, top: 4, bottom: 4 }, sliceable: false,
    tags: ["badge", "heart", "hp", "health", "life", "icon", "hud"],
    draw: () => {
      const g = new PixelGrid(24, 24);
      const art = [
        "....ooooo....ooooo....",
        "..oohhhhho..oohhhhoo..",
        ".ohhwwhhhhoollhhhbbho.",
        ".ohwwhhhhhhhhhhhhbbbo.",
        "ohwhhhhhhhhhhhhhhhbbbo",
        "ohwhhhhhhhhhhhhhhhbbbo",
        "ohhhhhhhhhhhhhhhhhbbbo",
        "ohhhhhhhhhhhhhhhhhbbbo",
        ".ohhhhhhhhhhhhhhhbbbo.",
        ".ohhhhhhhhhhhhhhhbbbo.",
        "..ohhhhhhhhhhhhhbbbo..",
        "...ohhhhhhhhhhhbbbo...",
        "....ohhhhhhhhhbbbo....",
        ".....ohhhhhhhbbbo.....",
        "......ohhhhhbbbo......",
        ".......ohhhbbbo.......",
        "........ohbbbo........",
        ".........obbo.........",
        "..........oo..........",
      ];
      g.drawPattern(1, 3, art, { o: "ink", w: "accent3", h: "accent2", l: "accent1", b: "accent0" });
      return g;
    },
  },
  {
    id: "ui-badge-gem", category: "badges", width: 24, height: 24,
    margin: { left: 4, right: 4, top: 4, bottom: 4 }, sliceable: false,
    tags: ["badge", "gem", "mp", "mana", "crystal", "sapphire", "icon", "hud"],
    draw: () => {
      const g = new PixelGrid(24, 24);
      const art = [
        ".........oo.........",
        "........owwo........",
        ".......owhhwo.......",
        "......owhhhhmo......",
        ".....owwhhhhhmo.....",
        "....owwhhhhhhmmo....",
        "...owwhhhhhhhmmmo...",
        "..owwhhhhhhhhhmmmo..",
        ".owwhhhhhhhhhhhmmmo.",
        ".owhhhhhhhhhhhhmddo.",
        ".omhhhhhhhhhhhhmddo.",
        "..omhhhhhhhhhhmddo..",
        "...omhhhhhhhhmddo...",
        "....omhhhhhhmddo....",
        ".....omhhhhmddo.....",
        "......omhhmddo......",
        ".......ommddo.......",
        "........oddo........",
        ".........oo.........",
      ];
      g.drawPattern(2, 2, art, { o: "ink", w: "mana3", h: "mana2", m: "mana1", d: "mana0" });
      return g;
    },
  },
  {
    id: "ui-badge-coin", category: "badges", width: 24, height: 24,
    margin: { left: 4, right: 4, top: 4, bottom: 4 }, sliceable: false,
    tags: ["badge", "coin", "gold", "currency", "money", "loot", "icon", "hud"],
    draw: () => {
      const g = new PixelGrid(24, 24);
      const art = [
        "......oooooooo......",
        "....oowwwwwgggoo....",
        "...owwggggggggddo...",
        "..owgggggggggggddo..",
        ".owggddggggggddggdo.",
        ".owggdwwggggwwdggdo.",
        "owgggdwgggggggdgggdo",
        "owgggdwggwwgggdgggdo",
        "owgggdwggwdgggdgggdo",
        "owgggdwggwdgggdgggdo",
        "owgggdwggwdgggdgggdo",
        "owgggdwggwdgggdgggdo",
        "owgggdgggddgggdgggdo",
        ".owggdggggggggdggdo.",
        ".owggddggggggddggdo.",
        "..oggggggggggggddo..",
        "...oggddddddddggo...",
        "....oodddddddddo....",
        "......oooooooo......",
      ];
      g.drawPattern(2, 2, art, { o: "ink", w: "gold3", g: "gold2", d: "gold0" });
      return g;
    },
  },
  {
    id: "ui-badge-skull", category: "badges", width: 24, height: 24,
    margin: { left: 4, right: 4, top: 4, bottom: 4 }, sliceable: false,
    tags: ["badge", "skull", "boss", "warning", "danger", "death", "icon", "hud"],
    draw: () => {
      const g = new PixelGrid(24, 24);
      const art = [
        "......oooooooo......",
        "....oowwwwwcccoo....",
        "...owwwccccccdddo...",
        "..owwccccccccccddo..",
        ".owwccccccccccccddo.",
        ".owccccccccccccccdo.",
        ".owccccccccccccccdo.",
        ".owccoooccccoooccdo.",
        ".owcorrocccorroccdo.",
        ".owcorrocccorroccdo.",
        ".owccoooccccoooccdo.",
        "..occccccoccccccdo..",
        "..occcccooocccccdo..",
        "...occcco.occccdo...",
        "....oddccccccddo....",
        ".....odcocoocdo.....",
        ".....odcocoocdo.....",
        "......oooooooo......",
      ];
      g.drawPattern(2, 3, art, { o: "ink", w: "scroll3", c: "scroll2", d: "scroll0", r: "accent2" });
      return g;
    },
  },
  {
    id: "ui-badge-star", category: "badges", width: 24, height: 24,
    margin: { left: 4, right: 4, top: 4, bottom: 4 }, sliceable: false,
    tags: ["badge", "star", "level-up", "rank", "achievement", "upgrade", "icon", "hud"],
    draw: () => {
      const g = new PixelGrid(24, 24);
      const art = [
        ".........oo.........",
        "........owwo........",
        "........owgo........",
        ".......owgggo.......",
        ".......owggdo.......",
        "......owggggdo......",
        ".oooooowggggdoooooo.",
        "owwwwwwwggggggdddddo",
        ".owggggggggggggdddo.",
        "..owggggggggggdddo..",
        "...owggggggggdddo...",
        "....owggggggdddo....",
        "....owggggggdddo....",
        "...owgggooooggddo...",
        "...owggo....ogddo...",
        "..owggo......ogddo..",
        "..owgo........ogdo..",
        ".oooo..........oooo.",
      ];
      g.drawPattern(2, 3, art, { o: "ink", w: "gold3", g: "gold2", d: "gold0" });
      return g;
    },
  },
  {
    id: "ui-badge-quest", category: "badges", width: 24, height: 24,
    margin: { left: 4, right: 4, top: 4, bottom: 4 }, sliceable: false,
    tags: ["badge", "quest", "exclamation", "alert", "objective", "npc", "icon", "hud"],
    draw: () => {
      const g = new PixelGrid(24, 24);
      // Shield backing crest + crisp golden exclamation mark
      g.bevelBox(4, 1, 16, 22, { outer: "ink", hi: "metal3", mid: "metal1", lo: "stone0", fill: "stone1", cutCorners: 2 });
      const excl = [
        ".oooooo.",
        "owwwwwgo",
        "owggggdo",
        "owggggdo",
        "owggggdo",
        ".owggdo.",
        ".owggdo.",
        ".owggdo.",
        "..oooo..",
        "........",
        "..oooo..",
        ".owwgdo.",
        ".oggddo.",
        "..oooo..",
      ];
      g.drawPattern(8, 5, excl, { o: "ink", w: "gold3", g: "gold2", d: "gold0" });
      return g;
    },
  },

  // ==================== 6. OVERLAYS (6) ====================
  {
    id: "ui-overlay-corners", category: "overlays", width: 48, height: 48,
    margin: { left: 12, right: 12, top: 12, bottom: 12 }, sliceable: true,
    tags: ["overlay", "corners", "reticle", "selection", "focus", "frame", "9-slice"],
    draw: () => {
      const g = new PixelGrid(48, 48);
      const drawCorner = (x, y, dx, dy) => {
        for (let i = 0; i < 12; i++) {
          g.px(x + i * dx, y, "ink");
          g.px(x + i * dx, y + dy, i < 8 ? "gold3" : "gold2");
          g.px(x + i * dx, y + 2 * dy, i < 10 ? "gold1" : "ink");
          g.px(x + i * dx, y + 3 * dy, "ink");
          g.px(x, y + i * dy, "ink");
          g.px(x + dx, y + i * dy, i < 8 ? "gold3" : "gold2");
          g.px(x + 2 * dx, y + i * dy, i < 10 ? "gold1" : "ink");
          g.px(x + 3 * dx, y + i * dy, "ink");
        }
        g.px(x + 2 * dx, y + 2 * dy, "gold3");
        g.px(x + 12 * dx, y + dy, "ink");
        g.px(x + 12 * dx, y + 2 * dy, "ink");
        g.px(x + dx, y + 12 * dy, "ink");
        g.px(x + 2 * dx, y + 12 * dy, "ink");
      };
      drawCorner(0, 0, 1, 1);
      drawCorner(47, 0, -1, 1);
      drawCorner(0, 47, 1, -1);
      drawCorner(47, 47, -1, -1);
      return g;
    },
  },
  {
    id: "ui-overlay-pips", category: "overlays", width: 80, height: 16,
    margin: { left: 6, right: 6, top: 4, bottom: 4 }, sliceable: true,
    tags: ["overlay", "pips", "segments", "progress", "charges", "combo", "meter", "9-slice"],
    draw: () => {
      const g = new PixelGrid(80, 16);
      g.bevelBox(0, 1, 80, 14, { outer: "ink", hi: "metal2", mid: "metal1", lo: "metal0", fill: "stone1", cutCorners: 1 });
      for (let i = 0; i < 5; i++) {
        const px = 4 + i * 15;
        g.strokeRect(px, 3, 12, 10, "ink");
        if (i < 3) {
          g.rect(px + 1, 4, 10, 8, "gold2");
          g.hline(px + 1, 4, 10, "gold3");
          g.hline(px + 1, 11, 10, "gold0");
          g.px(px + 2, 5, "scroll3");
        } else {
          g.rect(px + 1, 4, 10, 8, "stone0");
          g.hline(px + 1, 11, 10, "stone2");
        }
      }
      return g;
    },
  },
  {
    id: "ui-overlay-arrow", category: "overlays", width: 24, height: 24,
    margin: { left: 4, right: 4, top: 4, bottom: 4 }, sliceable: false,
    tags: ["overlay", "arrow", "cursor", "pointer", "menu", "direction", "hud"],
    draw: () => {
      const g = new PixelGrid(24, 24);
      const art = [
        "..oo................",
        "..owoo..............",
        "..owwwoo............",
        "..owhhhwoo..........",
        "..owhhhhhwoo........",
        "..owhhhhhhhwoo......",
        "..owhhhhhhhhhwoo....",
        "..owhhhhhhhhhhhwoo..",
        "..owhhhhhggggggddo..",
        "..owhhhhggddddoooo..",
        "..owhhhggdo.........",
        "..owhhggo.ooo.......",
        "..owhgo...ogdo......",
        "..owgo.....ogdo.....",
        "..ooo.......ogdo....",
        ".............ooo....",
      ];
      g.drawPattern(3, 4, art, { o: "ink", w: "scroll3", h: "metal3", g: "gold2", d: "gold0" });
      return g;
    },
  },
  {
    id: "ui-overlay-caret", category: "overlays", width: 24, height: 16,
    margin: { left: 4, right: 4, top: 4, bottom: 4 }, sliceable: false,
    tags: ["overlay", "caret", "triangle", "dialog", "continue", "prompt", "blink"],
    draw: () => {
      const g = new PixelGrid(24, 16);
      const art = [
        ".oooooooooooooooooo.",
        "owwwwwwwwwwwwwwwwwgo",
        ".owggggggggggggggdo.",
        "..owggggggggggggdo..",
        "...owggggggggggdo...",
        "....owggggggggdo....",
        ".....owggggggdo.....",
        "......owggggdo......",
        ".......owggdo.......",
        "........owdo........",
        ".........oo.........",
      ];
      g.drawPattern(2, 3, art, { o: "ink", w: "gold3", g: "gold2", d: "gold0" });
      return g;
    },
  },
  {
    id: "ui-overlay-divider", category: "overlays", width: 96, height: 12,
    margin: { left: 16, right: 16, top: 3, bottom: 3 }, sliceable: true,
    tags: ["overlay", "divider", "separator", "ornate", "rule", "line", "9-slice"],
    draw: () => {
      const g = new PixelGrid(96, 12);
      // Tapered horizontal iron & gold rule
      g.hline(4, 4, 88, "ink");
      g.hline(4, 7, 88, "ink");
      g.hline(6, 5, 84, "gold2");
      g.hline(6, 6, 84, "gold0");
      g.hline(14, 5, 68, "gold3");
      // Left & right diamond tips
      for (const tx of [2, 91]) {
        g.rect(tx, 4, 3, 4, "ink");
        g.px(tx + 1, 5, "gold3");
        g.px(tx + 1, 6, "gold1");
      }
      // Central diamond ruby ornament
      const cx = 48;
      for (let dy = -5; dy <= 5; dy++) {
        const half = 5 - Math.abs(dy);
        for (let dx = -half; dx <= half; dx++) {
          const edge = Math.abs(dx) === half;
          const inner = Math.abs(dx) + Math.abs(dy) <= 2;
          g.px(cx + dx, 6 + dy, edge ? "ink" : inner ? (dy < 0 ? "accent3" : "accent2") : (dy < 0 ? "gold3" : "gold1"));
        }
      }
      return g;
    },
  },
  {
    id: "ui-overlay-toggle", category: "overlays", width: 40, height: 20,
    margin: { left: 6, right: 6, top: 4, bottom: 4 }, sliceable: true,
    tags: ["overlay", "toggle", "switch", "mute", "settings", "control", "on-off", "9-slice"],
    draw: () => {
      const g = new PixelGrid(40, 20);
      g.bevelBox(0, 2, 40, 16, { outer: "ink", hi: "metal3", mid: "metal2", lo: "metal0", fill: "ok1", cutCorners: 2 });
      g.hline(4, 5, 16, "ok3");
      g.hline(4, 14, 16, "ok0");
      // Active indicator pip on left
      g.rect(7, 8, 2, 4, "scroll3");
      // Riveted brass thumb knob on right
      g.bevelBox(21, 1, 18, 18, { outer: "ink", hi: "gold3", mid: "gold2", lo: "gold0", fill: "gold1", cutCorners: 2 });
      g.rect(26, 6, 8, 8, "stone1");
      g.rivet(29, 9, "gold3", "gold2", "gold0");
      return g;
    },
  },
];

// --- Build a 16:9 dark dungeon HUD showcase preview card (320×180 scaled 2× to 640×360) ---
function buildPreviewCard(grids) {
  const base = new PixelGrid(320, 180);
  // Dark chiseled stone dungeon backdrop
  base.rect(0, 0, 320, 180, "stone0");
  // Subtle brick grid lines
  for (let y = 0; y < 180; y += 18) {
    base.hline(0, y, 320, "ink");
    const offset = (Math.floor(y / 18) % 2) * 16;
    for (let x = offset; x < 320; x += 32) base.vline(x, y, 18, "ink");
  }
  // Top-left HP / MP / XP cluster (x: 8..130)
  base.blit(grids.get("ui-badge-heart"), 8, 8);
  base.blit(grids.get("ui-hp-bar"), 34, 10);
  base.blit(grids.get("ui-badge-gem"), 8, 34);
  base.blit(grids.get("ui-mp-bar"), 34, 36);
  base.blit(grids.get("ui-xp-bar"), 8, 62);
  base.blit(grids.get("ui-badge-star"), 124, 58);

  // Top-center banner + coin + toggle (x: 136..248)
  base.blit(grids.get("ui-hud-banner"), 136, 8);
  base.blit(grids.get("ui-badge-coin"), 158, 46);
  base.blit(grids.get("ui-overlay-toggle"), 190, 48);

  // Top-right minimap (x: 250..314)
  base.blit(grids.get("ui-minimap-frame"), 250, 8);

  // Middle row: Boss HP Bar (x: 84..228) + Pips (x: 234..314)
  base.blit(grids.get("ui-boss-hp-bar"), 84, 84);
  base.blit(grids.get("ui-overlay-pips"), 234, 90);

  // Bottom row: Dialog panel (x: 8..72) + Hotbar (x: 84..212) + Buttons (x: 234..298)
  base.blit(grids.get("ui-dialog-panel"), 8, 108);
  base.blit(grids.get("ui-badge-skull"), 28, 122);
  base.blit(grids.get("ui-overlay-caret"), 28, 150);
  base.blit(grids.get("ui-hotbar-4"), 84, 134);
  base.blit(grids.get("ui-btn-confirm"), 234, 118);
  base.blit(grids.get("ui-btn-danger"), 234, 148);

  // Upscale 2× nearest-neighbor to crisp 640×360
  const hi = new PixelGrid(640, 360);
  hi.blit(base, 0, 0, 2);
  return hi.toPng();
}

async function generate() {
  const verify = process.argv.includes("--verify");
  const license = await readFile(join(ROOT, "public/audio-scenes/licenses/CC0-1.0-legalcode.txt"));
  const grids = new Map();
  const zipEntries = {
    "LICENSE.txt": license,
  };
  const items = [];

  for (const cat of UI_KIT_CATEGORIES) {
    if (!verify) await mkdir(join(OUT_DIR, cat), { recursive: true });
  }

  for (const spec of ITEM_SPECS) {
    const grid = spec.draw();
    grids.set(spec.id, grid);
    const png = grid.toPng();
    const rel = `${spec.category}/${spec.id}.png`;
    const diskPath = join(OUT_DIR, rel);
    if (verify) {
      const existing = await readFile(diskPath);
      if (!existing.equals(png)) throw new Error(`UI kit PNG mismatch: ${rel}`);
    } else {
      await writeFile(diskPath, png);
    }
    zipEntries[rel] = new Uint8Array(png);
    items.push({
      id: spec.id,
      category: spec.category,
      width: spec.width,
      height: spec.height,
      margin: spec.margin,
      sliceable: spec.sliceable,
      ...(spec.states ? { states: spec.states, frameHeight: spec.frameHeight } : {}),
      file: `/ui-kit/${rel}`,
      bytes: png.length,
      tags: spec.tags,
    });
  }

  const previewPng = buildPreviewCard(grids);
  const previewPath = join(OUT_DIR, "preview-card.png");
  if (verify) {
    const existing = await readFile(previewPath);
    if (!existing.equals(previewPng)) throw new Error("UI kit preview-card.png mismatch");
  } else {
    await writeFile(previewPath, previewPng);
  }

  const manifest = {
    version: "1.0.0",
    license: "CC0-1.0",
    licenseUrl: "/audio-scenes/licenses/CC0-1.0-legalcode.txt",
    bundle: `/ui-kit/${ZIP_NAME}`,
    preview: "/ui-kit/preview-card.png",
    categories: UI_KIT_CATEGORIES,
    palettes: UI_KIT_PALETTES.map(({ id, swatches, names }) => ({ id, swatches, names })),
    count: items.length,
    items,
  };
  const manifestText = JSON.stringify(manifest, null, 2) + "\n";
  zipEntries["manifest.json"] = strToU8(manifestText);
  zipEntries["README.txt"] = strToU8([
    "PixelArtVFX Dark Fantasy Pixel UI Kit (CC0 1.0 Universal)",
    "https://pixelartvfx.com/free-assets/ui-kit/",
    "",
    `Contents: ${items.length} transparent pixel-art PNG UI sprites across ${UI_KIT_CATEGORIES.length} categories + manifest.json (9-Slice margins).`,
    "License: CC0 1.0 Universal — free for commercial and personal games, no attribution required.",
    "",
    "Engine 9-Slice Setup (Nearest / Point filtering, zero anti-aliasing):",
    "- Godot 4: Use NinePatchRect, set Texture Filter = Nearest, enter manifest margin.left/right/top/bottom into Patch Margin.",
    "- Unity: Import Sprite with Filter Mode = Point (no filter), open Sprite Editor, set Border L/R/T/B, set Image Type = Sliced.",
    "- Phaser 3: this.add.nineslice(x, y, 'ui-dialog-panel', 0, 240, 120, 12, 12, 12, 12);",
    "- CSS: border-image-source: url('ui-dialog-panel.png'); border-image-slice: 12 fill; image-rendering: pixelated;",
    "",
  ].join("\n"));

  const zip = zipSync(zipEntries, { mtime: new Date(2026, 0, 1), level: 9 });
  if (zip.length >= 2_000_000) throw new Error(`UI kit ZIP exceeds 2 MB: ${zip.length} bytes`);

  const zipPath = join(OUT_DIR, ZIP_NAME);
  const manifestPath = join(OUT_DIR, "manifest.json");
  if (verify) {
    const existingZip = await readFile(zipPath);
    if (!existingZip.equals(Buffer.from(zip))) throw new Error("UI kit ZIP mismatch");
    const existingManifest = await readFile(manifestPath, "utf8");
    if (existingManifest !== manifestText) throw new Error("UI kit manifest.json mismatch");
    console.log(`UI kit verified: ${items.length} PNGs, ZIP ${zip.length} bytes.`);
  } else {
    await writeFile(zipPath, zip);
    await writeFile(manifestPath, manifestText);
    console.log(`Generated ${items.length} UI kit PNGs + preview-card.png + manifest.json + ${ZIP_NAME} (${zip.length} bytes).`);
  }
}

await generate();
