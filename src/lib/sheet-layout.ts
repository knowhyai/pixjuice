/** The shared, tightly packed row-major grid for the atlas and its sidecars. */
export function sheetLayout(w: number, h: number, n: number, columns?: number) {
  const cols = Math.min(n, Math.max(1, columns ?? Math.ceil(Math.sqrt((n * h) / w))));
  const rows = Math.ceil(n / cols);
  return { cols, rows, cellW: w, cellH: h, width: cols * w, height: rows * h };
}

export type SheetLayout = ReturnType<typeof sheetLayout>;

export function sheetFrame(grid: SheetLayout, i: number) {
  return {
    x: (i % grid.cols) * grid.cellW,
    y: Math.floor(i / grid.cols) * grid.cellH,
    w: grid.cellW,
    h: grid.cellH,
  };
}
