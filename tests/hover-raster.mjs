// A software stand-in for the slice of CanvasRenderingContext2D the hover previews use (src/hover/).
// It blends fill rectangles and sprites into an RGBA buffer so tests can compare frames and check
// that a scene really moves, without a browser. Text is recorded, not rasterised.
export class Raster {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.data = new Float32Array(width * height * 4);
    this.fillStyle = "#000";
    this.globalAlpha = 1;
    this.font = "10px sans-serif";
    this.textAlign = "left";
    this.textBaseline = "alphabetic";
    this.calls = 0;
    this.texts = [];
    this._stack = [];
    this._tx = 0;
    this._ty = 0;
    this._sx = 1;
    this._sy = 1;
  }
  save() { this._stack.push([this.fillStyle, this.globalAlpha, this._tx, this._ty, this._sx, this._sy, this.font, this.textAlign]); }
  restore() { const s = this._stack.pop(); if (s) [this.fillStyle, this.globalAlpha, this._tx, this._ty, this._sx, this._sy, this.font, this.textAlign] = s; }
  translate(x, y) { this._tx += x * this._sx; this._ty += y * this._sy; }
  setTransform(a, b, c, d, e, f) { this._sx = a; this._sy = d; this._tx = e; this._ty = f; }
  beginPath() {}
  rect() {}
  clip() {}
  clearRect(x, y, w, h) { this._blend(x, y, w, h, null); }
  fillRect(x, y, w, h) {
    if (typeof this.fillStyle !== "string") throw new Error(`raster: unsupported fillStyle ${this.fillStyle}`);
    this._blend(x, y, w, h, parse(this.fillStyle));
  }
  _blend(x, y, w, h, color) {
    this.calls++;
    const x0 = Math.round(this._tx + x * this._sx), y0 = Math.round(this._ty + y * this._sy);
    const x1 = Math.round(this._tx + (x + w) * this._sx), y1 = Math.round(this._ty + (y + h) * this._sy);
    const alpha = color ? color[3] * this.globalAlpha : 0;
    for (let j = Math.max(0, y0); j < Math.min(this.height, y1); j++) {
      for (let i = Math.max(0, x0); i < Math.min(this.width, x1); i++) {
        const k = (j * this.width + i) * 4;
        if (!color) { this.data[k] = this.data[k + 1] = this.data[k + 2] = this.data[k + 3] = 0; continue; }
        if (alpha >= 1) { this.data[k] = color[0]; this.data[k + 1] = color[1]; this.data[k + 2] = color[2]; this.data[k + 3] = 255; continue; }
        const behind = this.data[k + 3] / 255, out = alpha + behind * (1 - alpha);
        for (let c = 0; c < 3; c++) this.data[k + c] = out ? (color[c] * alpha + this.data[k + c] * behind * (1 - alpha)) / out : 0;
        this.data[k + 3] = out * 255;
      }
    }
  }
  measureText(text) {
    const size = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? 10);
    let width = 0;
    for (const ch of String(text)) width += size * (/[\u2e80-\uffff]/.test(ch) ? 1 : /[\sic,.]/.test(ch) ? 0.3 : 0.56);
    return { width };
  }
  fillText(text, x, y) {
    this.texts.push({ text: String(text), x, y, font: this.font });
  }
  drawImage(source, dx, dy, dw, dh) {
    this.calls++;
    const sx = source.width / dw, sy = source.height / dh;
    for (let j = 0; j < Math.round(dh); j++) for (let i = 0; i < Math.round(dw); i++) {
      const s = (Math.min(source.height - 1, Math.floor(j * sy)) * source.width + Math.min(source.width - 1, Math.floor(i * sx))) * 4;
      const alpha = source.data[s + 3] / 255 * this.globalAlpha;
      if (!alpha) continue;
      const x = Math.round(this._tx + (dx + i) * this._sx), y = Math.round(this._ty + (dy + j) * this._sy);
      if (x < 0 || y < 0 || x >= this.width || y >= this.height) continue;
      const k = (y * this.width + x) * 4, behind = this.data[k + 3] / 255, out = alpha + behind * (1 - alpha);
      for (let c = 0; c < 3; c++) this.data[k + c] = out ? (source.data[s + c] * alpha + this.data[k + c] * behind * (1 - alpha)) / out : 0;
      this.data[k + 3] = out * 255;
    }
  }
  createImageData(width, height) { return { width, height, data: new Uint8ClampedArray(width * height * 4) }; }
  putImageData(image, dx = 0, dy = 0) {
    this.calls++;
    for (let j = 0; j < image.height; j++) for (let i = 0; i < image.width; i++) {
      const x = dx + i, y = dy + j;
      if (x < 0 || y < 0 || x >= this.width || y >= this.height) continue;
      const s = (j * image.width + i) * 4, k = (y * this.width + x) * 4;
      this.data[k] = image.data[s]; this.data[k + 1] = image.data[s + 1]; this.data[k + 2] = image.data[s + 2]; this.data[k + 3] = image.data[s + 3];
    }
  }
  snapshot() { return Uint8ClampedArray.from(this.data); }
}

function parse(style) {
  let s = String(style).trim();
  if (s[0] === "#") {
    s = s.slice(1);
    if (s.length === 3 || s.length === 4) s = [...s].map(c => c + c).join("");
    const n = parseInt(s.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, s.length === 8 ? parseInt(s.slice(6, 8), 16) / 255 : 1];
  }
  const fn = s.match(/^rgba?\(([^)]+)\)$/);
  if (fn) {
    const p = fn[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  throw new Error(`raster: unsupported colour ${style}`);
}

/** Fraction of pixels whose colour differs by more than `tolerance` in any channel. */
export function changedFraction(before, after, tolerance = 12) {
  let changed = 0, total = 0;
  for (let i = 0; i < before.length; i += 4) {
    total++;
    if (Math.abs(before[i] - after[i]) > tolerance || Math.abs(before[i + 1] - after[i + 1]) > tolerance || Math.abs(before[i + 2] - after[i + 2]) > tolerance) changed++;
  }
  return changed / total;
}

/** Number of distinct opaque colours in a frame — a cheap "this is not a blank box" check. */
export function colourCount(buffer) {
  const seen = new Set();
  for (let i = 0; i < buffer.length; i += 4) if (buffer[i + 3] > 200) seen.add((buffer[i] << 16) | (buffer[i + 1] << 8) | buffer[i + 2]);
  return seen.size;
}

/** A canvas stand-in whose buffer follows its width/height, for the pixelfx buffer of the effect scenes. */
export function fakeCanvas() {
  let raster = new Raster(1, 1);
  return {
    get width() { return raster.width; },
    set width(value) { raster = new Raster(value, raster.height); },
    get height() { return raster.height; },
    set height(value) { raster = new Raster(raster.width, value); },
    getContext: () => raster,
    get data() { return raster.data; },
  };
}
