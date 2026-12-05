// Shared by the two scenes that set real text (the typewriter and the text fitter).
export const FONT_STACK = 'system-ui, "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';

/** Break `value` into lines no wider than `width` (measured with `measure`), preferring spaces. */
export function wrap(value, width, measure) {
  const lines = [];
  let start = 0, end = 0;
  while (end < value.length) {
    end++;
    if (measure(value.slice(start, end)) > width && end > start + 1) {
      const space = value.lastIndexOf(" ", end - 1);
      const cut = space > start ? space + 1 : end - 1;
      lines.push(value.slice(start, cut).trimEnd());
      start = cut;
      end = start;
    }
  }
  lines.push(value.slice(start).trimStart());
  return lines;
}
