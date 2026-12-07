import "../style.css";
import "./mcp.css";
import { copyText } from "../lib/clipboard";
import { syncHeaderOffset } from "../lib/header-offset";
import { PROTOCOL_VERSIONS } from "../lib/mcp-contract";
import { mcpCopy } from "../lib/mcp-copy.mjs";
import { mountSiteControls } from "../lib/site-controls";
import { SITE_LOCALES } from "../lib/site-header";

const lang = document.documentElement.lang as keyof typeof mcpCopy;
const copy = mcpCopy[lang] ?? mcpCopy.en;
const header = document.querySelector<HTMLElement>(".head")!;
mountSiteControls(header, next => {
  if (!SITE_LOCALES.some(locale => locale.code === next)) return;
  try { localStorage.setItem("pixjuice-lang", next); } catch { /* optional preference */ }
  location.assign(`${next === "en" ? "" : "/" + next}/mcp/${location.search}${location.hash}`);
});
syncHeaderOffset();

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-mcp-copy]")) {
  const source = document.getElementById(button.dataset.mcpCopy!)!;
  const status = button.nextElementSibling!;
  let timer = 0;
  button.addEventListener("click", async () => {
    clearTimeout(timer);
    const result = await copyText(source.textContent ?? "", source);
    button.textContent = result === "manual" ? copy.manual : copy.copied;
    status.textContent = button.textContent;
    timer = window.setTimeout(() => {
      button.textContent = copy.copy;
      status.textContent = "";
    }, 2000);
  });
}

function mountTabs(list: HTMLElement, onSelect: (tab: HTMLButtonElement) => void) {
  const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  function select(tab: HTMLButtonElement) {
    for (const candidate of tabs) {
      candidate.setAttribute("aria-selected", String(candidate === tab));
      candidate.tabIndex = candidate === tab ? 0 : -1;
    }
    onSelect(tab);
  }

  for (const tab of tabs) tab.addEventListener("click", () => select(tab));
  list.addEventListener("keydown", event => {
    if (!(event.target instanceof HTMLButtonElement)) return;
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    const last = tabs.length - 1;
    const next = { ArrowLeft: index === 0 ? last : index - 1, ArrowRight: index === last ? 0 : index + 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    tabs[next].focus();
    select(tabs[next]);
  });
}
for (const [heading, inactive] of [["mcp-setup", "hidden"], ["mcp-agent-prompts-title", "inert"]]) {
  const list = document.querySelector<HTMLElement>(`[role="tablist"][aria-labelledby="${heading}"]`)!;
  const panes = list.parentElement!.querySelectorAll<HTMLElement>('[role="tabpanel"]');
  mountTabs(list, tab => {
    for (const pane of panes) pane.toggleAttribute(inactive, pane.id !== tab.getAttribute("aria-controls"));
  });
}

const toolTabs = document.querySelector<HTMLElement>('[role="tablist"][aria-labelledby="mcp-inspector-title"]')!;
const panel = document.querySelector<HTMLElement>("#mcp-tool-panel")!;
const form = panel.querySelector<HTMLFormElement>("form")!;
const args = panel.querySelector<HTMLTextAreaElement>("#mcp-args")!;
const output = panel.querySelector<HTMLElement>("#mcp-output")!;
const status = panel.querySelector<HTMLElement>("#mcp-status")!;
const run = panel.querySelector<HTMLButtonElement>(".mcp-run")!;
const toolName = panel.querySelector<HTMLElement>(".mcp-tool-name code")!;
const drafts = new Map<string, string>();
const results = new Map<string, { text: string; error: boolean }>();
let active = toolTabs.querySelector<HTMLButtonElement>('[aria-selected="true"]')!;
let controller: AbortController | undefined;
let requestId = 0;

function renderResult() {
  const result = results.get(active.dataset.tool!);
  output.textContent = result?.text ?? copy.idle;
  output.scrollTop = 0;
  status.textContent = result ? (result.error ? copy.failed : copy.ok) : "";
  status.dataset.state = result?.error ? "error" : result ? "ok" : "";
}

mountTabs(toolTabs, tab => {
  if (tab === active) return;
  drafts.set(active.dataset.tool!, args.value);
  controller?.abort();
  controller = undefined;
  active = tab;
  panel.setAttribute("aria-labelledby", tab.id);
  args.value = drafts.get(tab.dataset.tool!) ?? tab.dataset.args!;
  args.removeAttribute("aria-invalid");
  toolName.textContent = tab.dataset.tool!;
  run.disabled = false;
  renderResult();
});
args.addEventListener("input", () => args.removeAttribute("aria-invalid"));

async function rpc(method: string, params: unknown, signal: AbortSignal, version: string, notification = false) {
  const id = notification ? undefined : ++requestId;
  const response = await fetch("/api/mcp", {
    method: "POST", signal,
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": version },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  if (notification && response.status === 202) return;
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const message = await response.json();
  if (message.id !== id || (message.error && typeof message.error.message !== "string")) throw new Error("Invalid JSON-RPC response");
  if (message.error) throw new Error(message.error.message);
  return message.result;
}

let protocol: string | undefined;
form.addEventListener("submit", async event => {
  event.preventDefault();
  if (controller) return;
  const name = active.dataset.tool!;
  let input: unknown;
  try {
    input = JSON.parse(args.value);
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError();
  } catch {
    args.setAttribute("aria-invalid", "true");
    status.textContent = copy.invalid;
    status.dataset.state = "error";
    args.focus();
    return;
  }

  const request = new AbortController();
  controller = request;
  const timeout = window.setTimeout(() => request.abort("timeout"), 10000);
  run.disabled = true;
  status.dataset.state = "";
  status.textContent = copy.running;
  try {
    if (!protocol) {
      const requested = PROTOCOL_VERSIONS[0];
      const init = await rpc("initialize", {
        protocolVersion: requested, capabilities: {}, clientInfo: { name: "PixelArtVFX Inspector", version: "1.0.0" },
      }, request.signal, requested);
      const negotiated = init?.protocolVersion as typeof PROTOCOL_VERSIONS[number];
      if (!PROTOCOL_VERSIONS.includes(negotiated)) throw new Error("Unsupported MCP protocol version");
      await rpc("notifications/initialized", undefined, request.signal, negotiated, true);
      protocol = negotiated;
    }
    const result = await rpc("tools/call", { name, arguments: input }, request.signal, protocol);
    const text = result?.content?.[0]?.text;
    if (typeof text !== "string") throw new Error("Invalid MCP tool response");
    if (controller === request) results.set(name, {
      text: result.isError ? text : JSON.stringify(JSON.parse(text), null, 2),
      error: Boolean(result.isError),
    });
  } catch (error) {
    if (controller === request) {
      results.set(name, { text: request.signal.reason === "timeout" ? "HTTP request timed out" : String(error), error: true });
    }
  } finally {
    clearTimeout(timeout);
    if (controller === request) {
      controller = undefined;
      run.disabled = false;
      renderResult();
    }
  }
});
