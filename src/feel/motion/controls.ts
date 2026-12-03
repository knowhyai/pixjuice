const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

export function renderMotionControls(
  mode: "damage" | "dash",
  specs: readonly (readonly [string, number, number, number])[],
  defaults: Record<string, string | number>,
  translate: (key: string) => string,
) {
  const t = (key: string) => escape(translate(`r2.${key}`));
  const color = mode === "damage" ? "critColor" : "ghostColor";
  const presets = ["light", "default", "heavy", "reset"].map(id =>
    `<button type="button" class="btn" data-motion-preset="${id}"${id === "reset" ? "" : ` aria-pressed="${id === "default"}"`}>${t(id)}</button>`).join("");
  const sliders = specs.map(([name, min, max, step]) => `<div class="lab-field">
    <label for="lab-${name}">${t(name)}</label><output for="lab-${name}">${defaults[name]}</output>
    <input type="range" min="${min}" max="${max}" step="${step}" value="${defaults[name]}" id="lab-${name}">
  </div>`).join("") + `<div class="lab-field lab-color"><label for="lab-color">${t(color)}</label><input type="color" id="lab-color" value="${defaults[color]}"></div>`;
  return { presets, sliders };
}
