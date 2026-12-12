import "../style.css";
import "./mcp.css";
import { copyText } from "../lib/clipboard";
import { syncHeaderOffset } from "../lib/header-offset";
import { PROTOCOL_VERSIONS, SERVER_INFO } from "../lib/mcp-contract";
import { mcpCopy, mcpGuideCopy } from "../lib/mcp-copy.mjs";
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
function parametersChanged() {
  args.removeAttribute("aria-invalid");
  if (!results.delete(active.dataset.tool!) && !controller) return;
  controller?.abort();
  controller = undefined;
  run.disabled = false;
  output.textContent = copy.idle;
  status.textContent = copy.stale;
  status.dataset.state = "stale";
}
args.addEventListener("input", parametersChanged);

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

async function invokeTool(name: string, input: unknown, signal: AbortSignal) {
  if (!protocol) {
    const requested = PROTOCOL_VERSIONS[0];
    const init = await rpc("initialize", {
      protocolVersion: requested, capabilities: {}, clientInfo: { name: "PixelArtVFX Inspector", version: SERVER_INFO.version },
    }, signal, requested);
    const negotiated = init?.protocolVersion as typeof PROTOCOL_VERSIONS[number];
    if (!PROTOCOL_VERSIONS.includes(negotiated)) throw new Error("Unsupported MCP protocol version");
    await rpc("notifications/initialized", undefined, signal, negotiated, true);
    protocol = negotiated;
  }
  const result = await rpc("tools/call", { name, arguments: input }, signal, protocol);
  const text = result?.content?.[0]?.text;
  if (typeof text !== "string") throw new Error("Invalid MCP tool response");
  return { text, isError: Boolean(result.isError) };
}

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
    const result = await invokeTool(name, input, request.signal);
    const { text } = result;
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

const guideCopy = mcpGuideCopy[lang] ?? mcpGuideCopy.en;
const guideForm = document.querySelector<HTMLFormElement>("#juice-guide-form")!;
const guideFields = [...guideForm.querySelectorAll("fieldset")];
const guideProgress = [...guideForm.querySelectorAll(".mcp-guide-progress li")];
const guideNext = guideForm.querySelector<HTMLButtonElement>("[data-guide-next]")!;
const guideBack = guideForm.querySelector<HTMLButtonElement>("[data-guide-back]")!;
const guidePlan = guideForm.querySelector<HTMLElement>("#juice-guide-plan")!;
const guideList = guidePlan.querySelector("ul")!;
const guideStatus = guideForm.querySelector<HTMLElement>("#juice-guide-status")!;
let guideStep = 0;

function showGuideStep(step: number) {
  guideStep = step;
  guideFields.forEach((fieldset, index) => { fieldset.hidden = step !== index; });
  guideProgress.forEach((item, index) => {
    if (step === index) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  });
  guidePlan.hidden = step !== 2;
  guideBack.hidden = step === 0;
  guideNext.hidden = step === 2;
  guideNext.textContent = step === 0 ? guideCopy.next : guideCopy.plan;
  guideStatus.textContent = "";
  if (step === 2) guidePlan.querySelector("h3")!.focus();
  else guideFields[step].querySelector("select")!.focus();
}

guideBack.addEventListener("click", () => showGuideStep(guideStep - 1));
guideForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (guideStep === 0) return showGuideStep(1);
  if (guideStep !== 1 || guideNext.disabled) return;
  guideNext.disabled = guideBack.disabled = true;
  guideStatus.textContent = copy.running;
  try {
    const input = { answers: Object.fromEntries(new FormData(guideForm)) };
    const result = await invokeTool("clarify_game_juice_brief", input, AbortSignal.timeout(10000));
    if (result.isError) throw new Error(result.text);
    const plan = JSON.parse(result.text);
    if (plan.stage !== "plan" || !Array.isArray(plan.calls) || !plan.calls.length) throw new Error("Invalid routing plan");
    const entries = [];
    for (const call of plan.calls) {
      const tab = Array.from(toolTabs.querySelectorAll<HTMLButtonElement>("[data-tool]"))
        .find(option => option.dataset.tool === call.name);
      if (!tab) throw new Error("Unknown tool in routing plan");
      const json = JSON.stringify(call.arguments, null, 2);
      const item = document.createElement("li");
      item.className = "mcp-guide-call";
      const content = document.createElement("div");
      const name = document.createElement("code");
      name.textContent = call.name;
      const params = document.createElement("pre");
      params.textContent = json;
      const open = document.createElement("button");
      open.type = "button";
      open.className = "mcp-button";
      open.textContent = guideCopy.open;
      open.addEventListener("click", () => {
        tab.click();
        args.value = json;
        parametersChanged();
        document.getElementById("inspector")!.scrollIntoView({ block: "start" });
        args.focus({ preventScroll: true });
      });
      content.append(name, params);
      item.append(content, open);
      entries.push(item);
    }
    guideList.replaceChildren(...entries);
    showGuideStep(2);
  } catch {
    guideStatus.textContent = copy.failed;
  } finally {
    guideNext.disabled = guideBack.disabled = false;
  }
});
