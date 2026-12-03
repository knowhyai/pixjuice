(() => {
  const adsEnabled = false;
  const preferenceKey = "pixelartvfx_no_ads";
  const noads = new URLSearchParams(window.location.search).get("noads");
  let suppressed = noads === "1";
  try {
    if (noads === "1") window.localStorage.setItem(preferenceKey, "1");
    if (noads === "0") window.localStorage.removeItem(preferenceKey);
    suppressed ||= window.localStorage.getItem(preferenceKey) === "1";
  } catch {
    // If the stored preference is inaccessible, honor the more private state.
    suppressed = true;
  }

  if (window.location.hostname !== "pixelartvfx.com") return;

  window.dataLayer ||= [];
  window.gtag ||= function gtag() { window.dataLayer.push(arguments); };
  window.gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "denied",
    region: [
      "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE",
      "GR", "HU", "IS", "IE", "IT", "LV", "LI", "LT", "LU", "MT", "NL",
      "NO", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "GB", "CH",
    ],
  });

  const ads = (window.adsbygoogle ||= []);
  if (!adsEnabled || suppressed || navigator.globalPrivacyControl === true) {
    ads.pauseAdRequests = 1;
  }
  if (suppressed || navigator.globalPrivacyControl === true) return;

  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6985995128507886";
  document.head.append(script);
})();
