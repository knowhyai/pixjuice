// Static prose entry shared by credits and compliance pages (about / privacy / terms / contact).

import "./style.css";
import { applyStaticText, getLocale, mountLangSwitcher, onLocaleChange, t } from "./lib/i18n";
import { mountToolsMenu } from "./lib/navmenu";

const titleKey = document.body.dataset.titleKey || "title.credits";

applyStaticText();
mountLangSwitcher();
mountToolsMenu();
if (getLocale() !== "en") document.title = t(titleKey);
onLocaleChange(() => {
  document.title = t(titleKey);
});
