// Resolve the existing homepage language preference before the first layout.
(() => {
  if (location.pathname !== "/") return;
  const supported = new Set(["en", "zh", "ja", "ko", "es"]);
  let locale;
  try {
    const saved = localStorage.getItem("pixjuice-lang");
    if (supported.has(saved)) locale = saved;
  } catch {
    // Browser language is still available when storage is blocked.
  }
  if (!locale) {
    locale = (navigator.languages?.length ? navigator.languages : [navigator.language])
      .map((language) => (language ?? "").toLowerCase().split("-")[0])
      .find((language) => language !== "en" && supported.has(language));
  }
  if (locale && locale !== "en") location.replace(`/${locale}/${location.search}${location.hash}`);
})();
