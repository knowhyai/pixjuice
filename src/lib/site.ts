// Canonical site origin. Override at build time via VITE_SITE_URL; defaults to production.
const raw =
  (typeof import.meta !== "undefined" &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SITE_URL) ||
  "https://pixjuice.knowhy.net";

export const SITE_URL = raw.replace(/\/+$/, "");
