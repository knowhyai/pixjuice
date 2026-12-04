import { SITE_LOCALES } from "./site-header";

export function navigateHomeLocale(next: string): void {
  if (!SITE_LOCALES.some(({ code }) => code === next)) return;
  try {
    localStorage.setItem("pixjuice-lang", next);
  } catch {
    /* Navigation still works with storage disabled. */
  }
  location.assign(`${next === "en" ? "" : "/" + next}/${location.search}${location.hash}`);
}
