/** Keep the explicit touch/keyboard selection separate from transient mouse hover. */
export function mountPropCards(root: ParentNode = document, onToggle?: (button: HTMLButtonElement, active: boolean) => void): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>(".prop-card-switch")) {
    button.addEventListener("click", () => {
      const active = button.getAttribute("aria-pressed") !== "true";
      if (onToggle) return onToggle(button, active);
      button.setAttribute("aria-pressed", String(active));
      button.closest(".prop-card")?.classList.toggle("is-pixel", active);
    });
  }
}
