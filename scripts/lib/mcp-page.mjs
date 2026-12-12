import { SITE_URL } from "../../src/lib/site-origin.mjs";
import { mcpCopy, mcpGuideCopy } from "../../src/lib/mcp-copy.mjs";
import { briefDefaults, briefOptions } from "../../src/lib/mcp-brief-options.mjs";
import { escapeHtml as esc } from "./site-copy.mjs";
import { mcpSkillCopy } from "./mcp-skill-copy.mjs";

export const skillPath = "skills/pixelartvfx";
const installSkill = "npx skills add knowhyai/pixjuice";
const references = ["game-feel-recipes", "vfx-sfx-pairing", "six-view-sprites"];

const endpoint = SITE_URL + "/api/mcp";
const claude = `claude mcp add --transport http pixelartvfx ${endpoint}`;
const heroCommand = esc(claude).replace("/api/mcp", "<wbr>/api<wbr>/mcp");
const pretty = value => JSON.stringify(value, null, 2);
const clients = [
  ["Claude Code", "Terminal", claude],
  ["Codex CLI", "Terminal", `codex mcp add pixelartvfx --url ${endpoint}`],
  ["Cursor", ".cursor/mcp.json", pretty({ mcpServers: { pixelartvfx: { url: endpoint } } })],
  ["Windsurf", "~/.codeium/windsurf/mcp_config.json", pretty({ mcpServers: { pixelartvfx: { serverUrl: endpoint } } })],
  ["VS Code", ".vscode/mcp.json", pretty({ servers: { pixelartvfx: { type: "http", url: endpoint } } })],
  ["HTTP / JSON-RPC", "Terminal · curl", [
    `curl ${endpoint} -H 'Content-Type: application/json' \\`,
    "  -H 'Accept: application/json, text/event-stream' \\",
    "  -d '{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2025-11-25\",\"capabilities\":{},\"clientInfo\":{\"name\":\"curl\",\"version\":\"1\"}}}'",
    "",
    `curl ${endpoint} -H 'Content-Type: application/json' \\`,
    "  -H 'Accept: application/json, text/event-stream' -H 'MCP-Protocol-Version: 2025-11-25' \\",
    "  -d '{\"jsonrpc\":\"2.0\",\"method\":\"notifications/initialized\"}'",
    "",
    `curl ${endpoint} -H 'Content-Type: application/json' \\`,
    "  -H 'Accept: application/json, text/event-stream' -H 'MCP-Protocol-Version: 2025-11-25' \\",
    "  -d '{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/list\"}'",
  ].join("\n")],
];

const tools = [
  ["search_free_assets", { query: "宝箱", type: "2d", view: "iso-standard", limit: 2 }],
  ["get_vfx_recipe", { query: "sword slash", kind: "effect", engine: "godot", limit: 1 }],
  ["get_game_feel_recipe", { preset: "crisp", engine: "godot" }],
  ["search_templates_and_guides", { query: "godot", type: "guide", limit: 2 }],
  ["compose_juice_pack", { genre: "action-roguelike", event: "melee sword hit", engine: "godot" }],
  ["clarify_game_juice_brief", { brief: "My 2D game combat feels flat" }],
  ["design_combat_hit_feel", { action: "boss-slam", engine: "godot" }],
  ["design_ui_hud_juice", { element: "boss-hp-bar", engine: "phaser" }],
  ["plan_cohesive_sprite_pack", { category: "props", view: "iso-standard", size: "128", limit: 2 }],
  ["get_pixel_vfx_craft", { slug: "audio-hitstop-sync" }],
];

const tab = (id, label, controls, i, extra = "") =>
  `<button type="button" role="tab" id="${id}" aria-controls="${controls}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" ${extra}>${esc(label)}</button>`;
const copyButton = (copy, id) =>
  `<button class="mcp-button" type="button" data-mcp-copy="${id}">${esc(copy.copy)}</button><span class="mcp-copy-status visually-hidden" role="status"></span>`;

const stableCopyButton = (copy, id) => `<div class="mcp-copy-slot">
  ${[copy.copy, copy.copied, copy.manual].map(label =>
    `<span class="mcp-button mcp-copy-size" aria-hidden="true">${esc(label)}</span>`).join("")}
  ${copyButton(copy, id)}
</div>`;

function renderSkill(copy, skill) {
  return `
  <section class="mcp-section" id="agent-skill" aria-labelledby="mcp-skill-title">
    <h2 id="mcp-skill-title">${esc(skill.title)}</h2>
    <div class="mcp-surface mcp-skill">
      <p class="mcp-skill-intro">${esc(skill.intro)}</p>
      <div class="mcp-quick mcp-skill-command">
        <code id="mcp-skill-command">${esc(installSkill)}</code>
        ${stableCopyButton(copy, "mcp-skill-command")}
      </div>
      <div class="mcp-skill-detail">
        <ol class="mcp-skill-steps">${skill.workflow.map(step => `<li>${esc(step)}</li>`).join("")}</ol>
        <div>
          <h3>${esc(skill.references)}</h3>
          <ul class="mcp-skill-guides">${references.map((name, i) => `<li>
            <a href="/${skillPath}/references/${name}.md">
              <span>${esc(skill.guides[i][0])} <span aria-hidden="true">→</span></span>
              <span class="mcp-guide-summary">${esc(skill.guides[i][1])}</span>
            </a>
          </li>`).join("")}</ul>
        </div>
      </div>
      <p class="mcp-skill-credit">${esc(skill.credit)} <a href="https://github.com/Xyloforge/claude-game-skills">claude-game-skills</a> (MIT)</p>
    </div>
  </section>
  <section class="mcp-section" id="agent-prompts" aria-labelledby="mcp-agent-prompts-title">
    <h2 id="mcp-agent-prompts-title">${esc(skill.promptsTitle)}</h2>
    <p class="mcp-section-intro">${esc(skill.promptsIntro)}</p>
    <div class="mcp-surface">
      <div class="mcp-tabs" role="tablist" aria-labelledby="mcp-agent-prompts-title">
        ${skill.prompts.map(([label], i) => tab(`agent-tab-${i}`, label, `agent-panel-${i}`, i)).join("")}
      </div>
      <div class="mcp-agent-panels">
        ${skill.prompts.map(([, prompt], i) => `<div class="mcp-agent-panel" id="agent-panel-${i}" role="tabpanel" aria-labelledby="agent-tab-${i}"${i ? " inert" : ""}>
          <p id="agent-prompt-${i}">${esc(prompt)}</p>
          ${stableCopyButton(copy, `agent-prompt-${i}`)}
        </div>`).join("")}
      </div>
    </div>
  </section>`;
}

function renderGuide(g) {
  const labels = [g.views, ["Godot 4", "Unity", "Phaser", "Web Canvas"], g.gaps, g.density];
  const fields = Object.entries(briefOptions).map(([name, options], i) => `<div class="mcp-guide-field">
    <label for="brief-${name}">${esc(g.fields[i])}</label>
    <select id="brief-${name}" name="${name}">
      ${options.map((id, j) => `<option value="${id}"${briefDefaults[name] === id ? " selected" : ""}>${esc(labels[i][j])}</option>`).join("")}
    </select>
  </div>`);
  return `<section class="mcp-section" id="juice-guide" aria-labelledby="juice-guide-title">
    <h2 id="juice-guide-title">${esc(g.title)}</h2>
    <form id="juice-guide-form" class="mcp-surface mcp-guide" aria-labelledby="juice-guide-title">
      <ol class="mcp-guide-progress">
        ${g.steps.map((step, i) => `<li${i ? "" : ' aria-current="step"'}>${esc(step)}</li>`).join("")}
      </ol>
      <fieldset class="mcp-guide-fields">
        <legend class="visually-hidden">${esc(g.steps[0])}</legend>
        ${fields.slice(0, 2).join("")}
      </fieldset>
      <fieldset class="mcp-guide-fields" hidden>
        <legend class="visually-hidden">${esc(g.steps[1])}</legend>
        ${fields.slice(2).join("")}
      </fieldset>
      <div id="juice-guide-plan" hidden>
        <h3 class="visually-hidden" tabindex="-1">${esc(g.steps[2])}</h3>
        <ul></ul>
      </div>
      <div class="mcp-guide-actions">
        <button class="mcp-button" type="button" data-guide-back hidden>${esc(g.back)}</button>
        <button class="mcp-button mcp-run" type="submit" data-guide-next>${esc(g.next)}</button>
        <span id="juice-guide-status" role="status"></span>
      </div>
    </form>
  </section>`;
}

export function renderMcpPage(lang) {
  const c = mcpCopy[lang];
  const skill = mcpSkillCopy[lang];
  const guide = mcpGuideCopy[lang];
  const toolLabels = [...c.tools, ...guide.tools];
  return `
  <section class="mcp-hero" aria-labelledby="mcp-title">
    <div>
      <p class="mcp-endpoint"><span></span> v2.0 <span aria-hidden="true">·</span> /api/mcp</p>
      <h1 id="mcp-title">PixelArt<span>VFX</span> MCP</h1>
      <p class="mcp-lead">${esc(c.lead)}</p>
      <div class="mcp-quick"><code id="mcp-quick-command">${heroCommand}</code>${copyButton(c, "mcp-quick-command")}</div>
      <div class="mcp-links"><a href="#inspector">${esc(c.try)} <span aria-hidden="true">↓</span></a><a href="#agent-skill">${esc(skill.jump)} <span aria-hidden="true">↓</span></a><a href="/server.json">${esc(c.manifest)} <span aria-hidden="true">↗</span></a></div>
    </div>
    <div class="mcp-art" aria-hidden="true">
      <div class="mcp-art-tile mcp-art-slash"><img src="/previews/home/slash.webp" width="480" height="270" alt=""></div>
      <div class="mcp-art-tile mcp-art-chest"><img src="/free-assets/chest-wood/realistic/views/iso-standard-128px.png" width="128" height="128" alt=""></div>
      <div class="mcp-art-tile mcp-art-fire"><img src="/previews/home/fire.webp" width="480" height="270" alt=""></div>
    </div>
  </section>
  ${renderGuide(guide)}
  <section class="mcp-section" id="inspector" aria-labelledby="mcp-inspector-title">
    <div class="mcp-inspector-heading"><h2 id="mcp-inspector-title">${esc(c.inspector)}</h2><p>${esc(guide.readOnly)}</p></div>
    <p class="mcp-section-intro">${esc(c.inspectorLead)}</p>
    <div class="mcp-surface">
      <div class="mcp-tabs" role="tablist" aria-labelledby="mcp-inspector-title">
        ${tools.map(([name, args], i) => tab(`tool-tab-${i}`, toolLabels[i], "mcp-tool-panel", i,
          `data-tool="${name}" data-args="${esc(pretty(args))}"`)).join("")}
      </div>
      <div id="mcp-tool-panel" role="tabpanel" aria-labelledby="tool-tab-0" class="mcp-inspector">
        <p class="mcp-tool-name"><code>${tools[0][0]}</code></p>
        <form class="mcp-editor">
          <div class="mcp-pane">
            <label for="mcp-args">${esc(c.args)}</label>
            <textarea id="mcp-args" autocomplete="off" spellcheck="false" maxlength="12000">${esc(pretty(tools[0][1]))}</textarea>
          </div>
          <div class="mcp-pane">
            <span id="mcp-response-label">${esc(c.response)}</span>
            <pre id="mcp-output" tabindex="0" aria-labelledby="mcp-response-label">${esc(c.idle)}</pre>
          </div>
          <div class="mcp-run-row">
            <button class="mcp-button mcp-run" type="submit"><span aria-hidden="true">▶</span> <span>${esc(c.run)}</span></button>
            <span id="mcp-status" role="status"></span>
          </div>
        </form>
      </div>
    </div>
  </section>
  <section class="mcp-section" aria-labelledby="mcp-setup">
    <h2 id="mcp-setup">${esc(c.setup)}</h2>
    <div class="mcp-surface">
      <div class="mcp-tabs" role="tablist" aria-labelledby="mcp-setup">
        ${clients.map(([name], i) => tab(`setup-tab-${i}`, name, `setup-panel-${i}`, i)).join("")}
      </div>
      ${clients.map(([, file, snippet], i) => `<div class="mcp-config" id="setup-panel-${i}" role="tabpanel" aria-labelledby="setup-tab-${i}"${i ? " hidden" : ""}>
        <div class="mcp-label-row"><p>${esc(file)}</p>${copyButton(c, `setup-code-${i}`)}</div>
        <pre tabindex="0"><code id="setup-code-${i}">${esc(snippet)}</code></pre>
      </div>`).join("")}
    </div>
  </section>
  ${renderSkill(c, skill)}
  <section class="mcp-section mcp-examples" aria-labelledby="mcp-examples">
    <h2 id="mcp-examples">${esc(c.examples)}</h2>
    <ul>${c.prompts.map((prompt, i) => `<li><p id="mcp-prompt-${i}">${esc(prompt)}</p>${copyButton(c, `mcp-prompt-${i}`)}</li>`).join("")}</ul>
  </section>`;
}
