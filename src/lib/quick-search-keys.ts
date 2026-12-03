/** Modal keyboard behavior. Return undefined for keys the browser should handle. */
export function searchKeyAction(
  key: string, focused: number, count: number, shift: boolean,
): "close" | "open" | "previous" | "next" | "first-focus" | "last-focus" | undefined {
  if (key === "Escape") return "close";
  if (key === "Tab" && shift && focused === 0) return "last-focus";
  if (key === "Tab" && !shift && focused === count - 1) return "first-focus";
  if (focused !== 0) return;
  if (key === "ArrowUp") return "previous";
  if (key === "ArrowDown") return "next";
  if (key === "Enter") return "open";
}
