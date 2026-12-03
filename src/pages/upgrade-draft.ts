import "./catalog";
import "./upgrade-draft.css";
import { getLocale, t } from "../lib/i18n";

const frame = document.querySelector<HTMLIFrameElement>("[data-draft-frame]")!;
const download = document.querySelector<HTMLAnchorElement>("[data-draft-download]")!;
const file = `/downloads/upgrade-draft.${getLocale()}.html`;
frame.title = t("r2.draftH");
if (!frame.hasAttribute("src")) frame.src = file;
download.href = file;

document.addEventListener("keydown", event => {
  if (!/^[1-3]$/.test(event.key) || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  if (document.documentElement.classList.contains("cmdk-open")) return;
  if ((event.target as HTMLElement).closest("input,textarea,select,[contenteditable]")) return;
  frame.contentDocument?.querySelectorAll<HTMLButtonElement>(".pick")[Number(event.key) - 1]?.click();
});
