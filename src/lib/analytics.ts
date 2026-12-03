// Optional analytics loader. Zero hardcoded IDs; scripts are injected only when
// VITE_GA_ID and/or VITE_CLARITY_ID are explicitly configured at build time.

let initialized = false;

export function initAnalytics(): void {
  if (initialized) return;
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (typeof document.createElement !== "function" || !document.head) return;

  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const gaId = (env.VITE_GA_ID ?? "").trim();
  const clarityId = (env.VITE_CLARITY_ID ?? "").trim();

  if (!gaId && !clarityId) return;
  initialized = true;

  if (/^G-[A-Z0-9]+$/i.test(gaId)) {
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
    document.head.appendChild(script);

    const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
    w.dataLayer = w.dataLayer || [];
    w.gtag ||= function gtag(...args: unknown[]) {
      w.dataLayer!.push(args);
    };
    w.gtag("js", new Date());
    w.gtag("config", gaId, { anonymize_ip: true });
  }

  if (/^[a-z0-9]+$/i.test(clarityId)) {
    const w = window as unknown as Record<string, unknown>;
    if (!w.clarity) {
      const fn = function clarity(...args: unknown[]) {
        ((fn as unknown as { q: unknown[][] }).q = (fn as unknown as { q?: unknown[][] }).q || []).push(args);
      };
      w.clarity = fn;
    }
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.clarity.ms/tag/${encodeURIComponent(clarityId)}`;
    document.head.appendChild(script);
  }
}
