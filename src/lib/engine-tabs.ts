// Tabs of the engine code panel on an effect landing page (/effects/<slug>/). The static
// HTML already shows the first snippet in its final layout; this only adds the switching.
// Every snippet holds the same cell, so the page below never moves when the tab changes.

const KEYS: Record<string, (index: number, last: number) => number> = {
  ArrowRight: (index, last) => (index + 1) % (last + 1),
  ArrowLeft: (index, last) => (index - 1 + last + 1) % (last + 1),
  Home: () => 0,
  End: (_index, last) => last,
};

export function mountEngineTabs(root: ParentNode = document): void {
  for (const panel of root.querySelectorAll<HTMLElement>("[data-engine-tabs]")) {
    const tabs = Array.from(panel.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const sheets = tabs.map((tab) => document.getElementById(tab.getAttribute("aria-controls") ?? ""));
    const show = (next: number, focus: boolean): void => {
      tabs.forEach((tab, index) => {
        const selected = index === next;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        sheets[index]?.toggleAttribute("data-off", !selected);
      });
      if (focus) tabs[next]?.focus();
    };
    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => show(index, false));
      tab.addEventListener("keydown", (event) => {
        const move = event.key in KEYS ? KEYS[event.key](index, tabs.length - 1) : null;
        if (move === null) return;
        event.preventDefault();
        show(move, true);
      });
    });
  }
}
