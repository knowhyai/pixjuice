import { defaultGameView, gameViews } from "./game-views.mjs";
import type { mountPropPreview, PropView } from "./prop-preview";

type Preview = Awaited<ReturnType<typeof mountPropPreview>>;

export function mountPropWorkbenches() {
  for (const root of document.querySelectorAll<HTMLElement>("[data-workbench]")) mountWorkbench(root);
}

function mountWorkbench(root: HTMLElement) {
  const host = root.querySelector<HTMLElement>("[data-prop-model]")!;
  const poster = host.querySelector<HTMLImageElement>("img")!;
  const modes = [...root.querySelectorAll<HTMLButtonElement>("[data-view-mode]")];
  const tiles = [...root.querySelectorAll<HTMLButtonElement>("[data-view]")];
  const style = root.querySelector<HTMLSelectElement>("[data-view-style]")!;
  const direction = root.querySelector<HTMLSelectElement>("[data-view-direction]")!;
  const projection = root.querySelector<HTMLSelectElement>("[data-view-projection]")!;
  const elevation = root.querySelector<HTMLElement>("[data-view-elevation]")!;
  const azimuth = root.querySelector<HTMLElement>("[data-view-azimuth]")!;
  const png = root.querySelector<HTMLAnchorElement>("[data-view-png]")!;
  const sheets = [...root.querySelectorAll<HTMLButtonElement>("[data-view-sheet]")];
  const status = root.querySelector<HTMLElement>("[data-view-status]")!;
  const messages = JSON.parse(status.dataset.messages!) as Record<string, string>;
  const prompt = root.querySelector<HTMLElement>("[data-view-prompt]")!;
  const copyStatus = root.querySelector<HTMLElement>("[data-copy-status]")!;
  const format = new Intl.NumberFormat(document.documentElement.lang, { maximumFractionDigits: 1 });

  let preset: PropView & { id: string } = defaultGameView;
  let orbit = false;
  let revision = 0;
  let exporting = false;
  let preview: Preview | undefined;
  let pending: Promise<Preview> | undefined;

  const readout = (horizontal: number, vertical: number) => {
    const degrees = (angle: number) => `${format.format(Math.abs(angle) < .05 ? 0 : angle)}°`;
    const bearing = (horizontal % 360 + 360) % 360;
    azimuth.textContent = degrees(bearing >= 359.95 ? 0 : bearing);
    elevation.textContent = degrees(vertical);
  };
  const currentPreset = () => ({ ...preset, azimuth: preset.azimuth + Number(direction.value) });
  const source = (tile: HTMLButtonElement, size: number) => tile.getAttribute(`data-png-${size === 512 ? 256 : size}`)!;
  const size = () => Number(style.value);
  const staticView = () => !orbit && direction.value === "0" && size() !== 512;
  const basename = () => `${root.dataset.workbench}-${orbit ? "free-orbit" : preset.id}${!orbit && direction.value !== "0" ? `-${direction.value}deg` : ""}-${size()}px`;
  const reference = (lang: string) => root.querySelector<HTMLTemplateElement>(`[data-view-reference="${preset.id}"]`)!
    .content.querySelector<HTMLElement>(`[data-prompt="${lang}"]`)!.textContent!;

  async function getPreview() {
    if (!pending) {
      pending = import("./prop-preview").then(({ mountPropPreview }) => mountPropPreview(host, readout, () => {
        pending = undefined;
        preview = undefined;
        status.textContent = messages.error;
      }));
    }
    try {
      preview = await pending;
      return preview;
    } catch (error) {
      pending = undefined;
      throw error;
    }
  }

  async function refresh({ keepCamera = false, angles }: { keepCamera?: boolean; angles?: ReturnType<Preview["angles"]> } = {}) {
    const count = ++revision;
    const view = currentPreset();
    const tile = tiles.find(button => button.dataset.view === preset.id)!;
    for (const button of tiles) {
      button.setAttribute("aria-pressed", String(button === tile && !orbit));
      const img = button.querySelector("img")!;
      const path = source(button, size());
      if (img.getAttribute("src") !== path) img.src = path;
    }
    for (const button of modes) button.setAttribute("aria-pressed", String(orbit === (button.dataset.viewMode === "orbit")));
    root.dataset.pixelPreview = String(size() < 256);
    root.querySelector<HTMLElement>("[data-direction-wrap]")!.hidden = orbit;
    root.querySelector<HTMLElement>("[data-projection-wrap]")!.hidden = !orbit;
    root.querySelector<HTMLElement>("[data-orbit-hint]")!.hidden = !orbit;
    poster.src = source(tile, size());
    poster.alt = tile.querySelector(".game-view-name")!.textContent!;
    prompt.textContent = reference("local");
    copyStatus.textContent = "";

    if (staticView()) {
      png.removeAttribute("role");
      png.removeAttribute("tabindex");
      png.href = source(tile, size());
      png.download = `${basename()}.png`;
      preview?.hide();
      readout(view.azimuth, view.elevation);
      status.textContent = "";
      return;
    }

    png.removeAttribute("href");
    png.setAttribute("role", "button");
    png.tabIndex = 0;
    if (!preview) status.textContent = messages.loading;
    try {
      const rendered = await getPreview();
      if (count !== revision) return;
      const shot = orbit ? { ...view, ...angles, projection: projection.value } : view;
      rendered.show(shot, size(), orbit, orbit && keepCamera, orbit && Boolean(angles));
      status.textContent = "";
    } catch {
      if (count === revision) status.textContent = messages.error;
    }
  }

  async function exportPng(directions: number) {
    if (exporting) return;
    const count = revision;
    const name = `${basename()}${directions > 1 ? `-${directions}dir` : ""}.png`;
    const resolution = size();
    const shot = orbit ? undefined : currentPreset();
    exporting = true;
    for (const button of sheets) button.disabled = true;
    status.textContent = messages.downloading;
    try {
      const rendered = await getPreview();
      if (count !== revision) return;
      const blob = await rendered.capture(resolution, directions, shot);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (count === revision) status.textContent = messages.ready;
    } catch {
      if (count === revision) status.textContent = messages.error;
    } finally {
      exporting = false;
      for (const button of sheets) button.disabled = false;
    }
  }

  for (const tile of tiles) tile.addEventListener("click", () => {
    preset = gameViews.find(view => view.id === tile.dataset.view)!;
    orbit = false;
    direction.value = "0";
    void refresh();
  });
  for (const mode of modes) mode.addEventListener("click", () => {
    const target = mode.dataset.viewMode === "orbit";
    if (orbit === target) return;
    orbit = target;
    if (orbit) projection.value = preset.projection;
    void refresh();
  });
  direction.addEventListener("change", () => void refresh());
  style.addEventListener("change", () => void refresh({ keepCamera: orbit && Boolean(preview) }));
  projection.addEventListener("change", () => void refresh({ angles: preview?.angles() }));
  png.addEventListener("click", event => {
    if (staticView()) return;
    event.preventDefault();
    void exportPng(1);
  });
  png.addEventListener("keydown", event => {
    if (staticView() || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    void exportPng(1);
  });
  for (const button of sheets) {
    button.disabled = false;
    button.addEventListener("click", () => void exportPng(Number(button.dataset.viewSheet)));
  }
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-copy-prompt]")) {
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(reference(button.dataset.copyPrompt!));
        copyStatus.textContent = messages.copied;
      } catch {
        copyStatus.textContent = messages.copyError;
      }
    });
  }
}
