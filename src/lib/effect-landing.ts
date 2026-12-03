// Routes of the per-effect landing pages: one static page per effect at /effects/<slug>/ (English)
// and /zh/effects/<slug>/. Only these two languages exist; the header's other picks fall back to the
// localized editor for the same effect (see src/pages/effect-page.ts). Pure helpers, no catalog import.

export const LANDING_LANGS = ["en", "zh"] as const;
export type LandingLang = (typeof LANDING_LANGS)[number];

/** /effects/<slug>/ is named after the effect itself; slugs are unique across categories (checked at build). */
export function effectSlug(id: string): string {
  return id.split("/")[1];
}

export function effectLandingPath(id: string, lang: string): string {
  return `${lang === "en" ? "" : `/${lang}`}/effects/${effectSlug(id)}/`;
}

/** The editor's shareable look link (?fx=<id>[&pal=<preset>]). */
export function effectEditorPath(id: string, lang: string, pal: string | null = null): string {
  const params = new URLSearchParams({ fx: id });
  if (pal) params.set("pal", pal);
  return `${lang === "en" ? "" : `/${lang}`}/editor/?${params}`;
}

const LANDING = /^\/(?:(zh|ja|ko|es)\/)?effects\/([^/]+)\/?$/;

/** The landing page's slug for a pathname (/zh/effects/fireball/ → "fireball"), or null. */
export function landingSlug(pathname: string): string | null {
  return pathname.match(LANDING)?.[2] ?? null;
}

/** True for a landing page (/effects/fireball/), false for the library itself (/effects/). */
export function isEffectLanding(pathname: string): boolean {
  return landingSlug(pathname) !== null;
}
