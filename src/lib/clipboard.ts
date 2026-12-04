/**
 * Clipboard with a fallback ladder: the async Clipboard API, then a hidden
 * textarea + the legacy copy command (http previews, older browsers), and
 * finally a manual selection the user can copy with Ctrl/⌘+C.
 */
export async function copyText(text: string, selectOnFailure: HTMLElement | null): Promise<"clipboard" | "legacy" | "manual"> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return "clipboard";
    }
  } catch {
    /* fall through to the legacy path */
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.className = "clipboard-fallback";
  document.body.append(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  if (ok) return "legacy";
  if (selectOnFailure) {
    const range = document.createRange();
    range.selectNodeContents(selectOnFailure);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }
  return "manual";
}
