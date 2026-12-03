import { parseHexPalette, type RGB } from "./pixels";

export function isLospecSlug(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value) && value.length <= 100;
}

/** The public, keyless palette-list endpoint also serves cross-origin browser requests. */
export async function fetchLospecPalette(
  slug: string,
  request: typeof fetch = fetch,
  timeoutMs = 5_000,
): Promise<{ name: string; colors: RGB[] }> {
  if (!isLospecSlug(slug)) throw new Error("Invalid Lospec slug");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await request(`https://lospec.com/palette-list/${slug.toLowerCase()}.json`, {
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Lospec HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data.colors) ||
        !data.colors.every((color: unknown) => typeof color === "string" && /^[0-9a-f]{6}$/i.test(color))) {
      throw new Error("Invalid Lospec palette");
    }
    const colors = parseHexPalette(data.colors.join(" "));
    if (colors.length < 2) throw new Error("Too few colors");
    return { name: typeof data.name === "string" && data.name.trim() ? data.name.trim() : slug, colors };
  } finally {
    clearTimeout(timeout);
  }
}
