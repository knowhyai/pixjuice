import { onLocaleChange, t } from "./i18n";
import { takeToolHandoff, type HandoffImage, type HandoffTarget } from "./tool-handoff";

export function mountIncomingHandoff(
  target: HandoffTarget,
  notice: HTMLElement,
  load: (file: File, image: HandoffImage) => Promise<boolean>,
): void {
  const url = new URL(location.href);
  const id = url.searchParams.get("handoff");
  if (id === null) return;

  let status = "handoff.loading";
  let image: HandoffImage | null = null;
  function renderStatus(): void {
    notice.textContent = t(status, image ? {
      name: image.effectName, cols: image.cols, rows: image.rows,
      w: image.cellW, h: image.cellH, count: image.frameCount,
    } : undefined);
  }
  notice.hidden = false;
  renderStatus();
  onLocaleChange(() => { if (!notice.hidden) renderStatus(); });
  // The token is single-use. Remove it from the current history entry once claimed.
  void (async () => {
    try {
      const data = await takeToolHandoff(target, id);
      if (!data) {
        status = "handoff.expired";
      } else if (await load(new File([data.blob], data.filename, { type: data.blob.type }), data)) {
        image = data;
        status = "handoff.ready";
      } else {
        status = "handoff.failed";
      }
    } catch {
      status = "handoff.failed";
    }
    if (!notice.hidden) renderStatus();
    url.searchParams.delete("handoff");
    url.searchParams.delete("handoff-lang");
    try { history.replaceState(history.state, "", url); } catch { /* the consumed token cannot load twice */ }
  })();
}
