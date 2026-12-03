// Shared by the R4-B unit tests: loading TypeScript modules through Vite and a canvas that keeps its
// pixels in memory, so the export pipeline runs in Node exactly as the browser runs it.
import { runnerImport } from "vite";

export { runnerImport };

export async function load(name) {
  return (await runnerImport(`./src/lib/${name}.ts`)).module;
}

/** A canvas double: putImageData copies rows into an RGBA buffer and toBlob hands that buffer back. */
export function memoryCanvas() {
  let pixels;
  const canvas = {
    width: 0, height: 0, style: {},
    getBoundingClientRect: () => ({ width: 0, height: 0 }),
    getContext: () => ctx,
    toBlob(cb, type) { cb(new Blob([pixels], { type })); },
    read: () => pixels,
  };
  const ctx = {
    createImageData: (w, h) => new ImageData(new Uint8ClampedArray(w * h * 4), w, h),
    clearRect() { pixels = new Uint8ClampedArray(canvas.width * canvas.height * 4); },
    putImageData(img, x, y) {
      pixels ??= new Uint8ClampedArray(canvas.width * canvas.height * 4);
      for (let row = 0; row < img.height; row++) {
        const destY = row + y;
        const left = Math.max(0, -x);
        const right = Math.min(img.width, canvas.width - x);
        if (destY < 0 || destY >= canvas.height || left >= right) continue;
        const src = row * img.width;
        pixels.set(img.data.subarray((src + left) * 4, (src + right) * 4), (destY * canvas.width + x + left) * 4);
      }
    },
  };
  return canvas;
}

export function replaceGlobal(t, key, value) {
  const before = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, { configurable: true, value });
  t.after(() => {
    if (before) Object.defineProperty(globalThis, key, before);
    else delete globalThis[key];
  });
}

/** Install the canvas doubles buildBatchZip needs (document.createElement("canvas") → memory canvas). */
export function useCanvasMocks(t) {
  replaceGlobal(t, "ImageData", class {
    constructor(data, width, height) { Object.assign(this, { data, width, height }); }
  });
  replaceGlobal(t, "document", { createElement: memoryCanvas });
}

/** Read the central directory of a stored ZIP the house writer produces: CRC-32 and sizes per entry. */
export function zipEntries(bytes) {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength); // Uint8Array.toString() would ignore the range
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0; i--)
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("no end of central directory");
  const count = view.getUint16(eocd + 10, true);
  let at = view.getUint32(eocd + 16, true);
  const entries = [];
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error("bad central directory entry");
    const crc = view.getUint32(at + 16, true), size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true), extra = view.getUint16(at + 30, true), comment = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = buffer.toString("utf8", at + 46, at + 46 + nameLength);
    if (view.getUint32(local, true) !== 0x04034b50) throw new Error(`bad local header for ${name}`);
    entries.push({ name, crc, size, dataStart: local + 30 + view.getUint16(local + 26, true) });
    at += 46 + nameLength + extra + comment;
  }
  return entries;
}
