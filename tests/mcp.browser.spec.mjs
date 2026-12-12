import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };
const url = process.env.TEST_URL || "http://127.0.0.1:4186";
const screenshots = process.env.MCP_SCREENSHOT_DIR;
const endpoint = "https://pixelartvfx.com/api/mcp";
const exampleTools = [
  ["search_free_assets", data => {
    expect(data.results[0].titleZh).toContain("宝箱");
    expect(data.results[0].viewDownloadUrl).toMatch(/iso-standard-64px\.png$/);
    expect(data.results[0].license).toBe("CC0-1.0");
  }],
  ["get_vfx_recipe", data => {
    expect(data.results[0].id).toBe("melee/sword-slash");
    expect(data.results[0].parameters.frames).toBeGreaterThan(1);
    expect(data.results[0].editorUrl).toContain("fx=melee%2Fsword-slash");
  }],
  ["get_game_feel_recipe", data => {
    expect(data.parameters.hitStop.hitstopMs).toBe(70);
    expect(data.code).toContain("func play_hit");
  }],
  ["search_templates_and_guides", data => {
    expect(data.results[0].pageUrl).toBe("https://pixelartvfx.com/godot-pixel-art-vfx/");
  }],
  ["compose_juice_pack", data => {
    expect(data.assets[0].downloads.sfx).toMatch(/sword-hit\.wav$/);
    expect(data.vfx.id).toBe("melee/sword-slash");
    expect(data.feel.hitstopFrames).toBe(4);
    expect(data.feel.code).toContain("Camera2D");
  }],
  ["clarify_game_juice_brief", data => {
    expect(data.stage).toBe("questions");
    expect(data.questions).toHaveLength(3);
  }],
  ["design_combat_hit_feel", data => {
    expect(data.action).toBe("boss-slam");
    expect(data.timeline[0]).toMatchObject({ frame: 0, triggerSfx: true, freezeSimulation: true });
    expect(data.code).toContain("func play_impact");
  }],
  ["design_ui_hud_juice", data => {
    expect(data.element).toBe("boss-hp-bar");
    expect(data.tracks.damageTrail.at(-1).atMs).toBe(360);
  }],
  ["plan_cohesive_sprite_pack", data => {
    expect(data.perspectives).toHaveLength(6);
    expect(data.matches).toHaveLength(2);
    expect(data.matches[0].spriteUrl).toMatch(/iso-standard-128px\.png$/);
  }],
  ["get_pixel_vfx_craft", data => {
    expect(data.slug).toBe("audio-hitstop-sync");
    expect(data.parameters.leadingSilenceMaxMs).toBe(5);
  }],
];

function observe(page) {
  const issues = [];
  page.on("pageerror", error => issues.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") issues.push(message.text());
  });
  page.on("requestfailed", request => {
    if (request.url().startsWith(url) && !(request.url().endsWith("/favicon.svg") && request.failure()?.errorText === "net::ERR_ABORTED")) {
      issues.push(`${request.method()} ${request.url()} ${request.failure()?.errorText}`);
    }
  });
  page.on("response", response => {
    if (response.url().startsWith(url) && response.status() >= 400) issues.push(`${response.status()} ${response.url()}`);
  });
  return issues;
}

async function load(page, path) {
  expect((await page.goto(path, { waitUntil: "networkidle" })).status()).toBe(200);
  await page.evaluate(() => document.fonts.ready);
}

async function noOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
}

async function oneHeaderRow(page) {
  const geometry = await page.locator(".head-in").evaluate(header => {
    const nodes = header.querySelectorAll(".brand, .nav-channels > a, .nav-channels summary, .cmdk-trigger, .lang, .theme-toggle");
    return [...nodes].map(node => {
      const { top, height, right } = node.getBoundingClientRect();
      return { center: top + height / 2, right };
    });
  });
  const centers = geometry.map(item => item.center);
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(6);
  expect(Math.max(...geometry.map(item => item.right))).toBeLessThan(1440);
}

async function save(page, name) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  await page.screenshot({ path: join(screenshots, name), animations: "disabled" });
}

async function runTool(page, name, check) {
  const tab = page.locator(`[data-tool="${name}"]`);
  await tab.click();
  const returned = page.waitForResponse(res =>
    res.url() === `${url}/api/mcp` && res.request().postDataJSON()?.method === "tools/call" &&
    res.request().postDataJSON().params.name === name);
  await page.locator("#inspector .mcp-run").click();
  expect((await returned).status()).toBe(200);
  await expect(page.locator("#mcp-status")).toHaveAttribute("data-state", "ok");
  const output = JSON.parse(await page.locator("#mcp-output").textContent());
  check(output);
  await noOverflow(page);
}

test("desktop setup, clipboard, keyboard tabs and all ten live tools", async ({ page, context }) => {
  await page.setViewportSize(desktop);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const issues = observe(page);
  const methods = [];
  page.on("request", request => {
    if (request.url() === `${url}/api/mcp` && request.method() === "POST") methods.push(request.postDataJSON().method);
  });
  await load(page, "/mcp/");
  await expect(page.getByRole("heading", { name: "PixelArtVFX MCP" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Registry manifest" })).toHaveAttribute("href", "/server.json");
  await oneHeaderRow(page);
  await noOverflow(page);
  await save(page, "mcp-desktop.png");
  const quickCopy = page.locator('[data-mcp-copy="mcp-quick-command"]');
  await quickCopy.click();
  await expect(quickCopy).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`claude mcp add --transport http pixelartvfx ${endpoint}`);

  const setup = page.getByRole("tablist", { name: "Connect a client" });
  await setup.getByRole("tab", { name: "Claude Code" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(setup.getByRole("tab", { name: "Codex CLI" })).toHaveAttribute("aria-selected", "true");
  const expected = [
    ["Codex CLI", /codex mcp add pixelartvfx --url/],
    ["Cursor", /"url":/],
    ["Windsurf", /"serverUrl":/],
    ["VS Code", /"type": "http"/],
    ["HTTP / JSON-RPC", /notifications\/initialized/],
  ];
  for (const [name, code] of expected) {
    await setup.getByRole("tab", { name, exact: true }).click();
    await expect(page.getByRole("tabpanel", { name, exact: true })).toContainText(code);
    await expect(page.getByRole("tabpanel", { name, exact: true })).toContainText(endpoint);
  }
  await setup.getByRole("tab", { name: "Claude Code" }).click();

  const args = page.locator("#mcp-args");
  await args.fill("{");
  await page.locator("#inspector .mcp-run").click();
  await expect(args).toHaveAttribute("aria-invalid", "true");
  expect(methods).toHaveLength(0);
  await args.fill(JSON.stringify({ query: "宝箱", type: "2d", view: "iso-standard", limit: 2 }, null, 2));

  for (const [name, check] of exampleTools) await runTool(page, name, check);
  expect(methods).toEqual(["initialize", "notifications/initialized", ...exampleTools.map(() => "tools/call")]);
  await page.locator("#inspector").evaluate(node => node.scrollIntoView({ block: "start" }));
  await save(page, "mcp-inspector-desktop.png");
  await page.locator('[data-tool="search_free_assets"]').click();
  await expect(args).toHaveValue(/宝箱/);
  await expect(page.locator("#mcp-output")).toContainText("iso-standard");
  await args.fill(JSON.stringify({ query: "torch" }));
  await expect(page.locator("#mcp-status")).toHaveText("Parameters changed — click Run again");
  await expect(page.locator("#mcp-output")).not.toContainText("chest-wood");
  expect(issues).toEqual([]);
});

test("390px mobile runs all tools and keeps localization, theme, and layout working", async ({ page }) => {
  await page.setViewportSize(mobile);
  const issues = observe(page);
  await load(page, "/mcp/");
  await noOverflow(page);
  await save(page, "mcp-mobile.png");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(page.getByRole("link", { name: "Home", exact: true }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator(".theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await noOverflow(page);
  for (const [name, check] of exampleTools) await runTool(page, name, check);
  await page.getByLabel("Language", { exact: true }).selectOption("zh");
  await expect(page).toHaveURL(/\/zh\/mcp\/$/);
  await expect(page.getByRole("heading", { name: "工具检查器" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://pixelartvfx.com/zh/mcp/");
  await page.setViewportSize({ width: 320, height: 680 });
  await noOverflow(page);
  expect(issues).toEqual([]);
});

for (const [device, viewport] of [["desktop", desktop], ["mobile", mobile]]) {
  test(`${device} homepage and free asset shelf load and retain view controls`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const issues = observe(page);
    await load(page, "/");
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator(".home-stage")).toBeVisible();
    await expect(page.locator(".home-facts")).toContainText("120 CC0 sounds");
    await expect(page.locator("footer").getByRole("link", { name: "MCP", exact: true })).toHaveAttribute("href", "/mcp/");
    await noOverflow(page);
    if (device === "desktop") {
      await oneHeaderRow(page);
      await save(page, "home-regression-desktop.png");
    }
    await load(page, "/free-assets/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/free game asset library/i);
    await expect(page.locator(".studio-offer")).toHaveAttribute("href", "/pricing/");
    await expect(page.locator(".studio-offer")).toContainText("Studio Pack · $15");
    await expect(page.locator("[data-prop-id]")).toHaveCount(12);
    const shelf = page.locator("[data-prop-shelf]");
    const filterToggle = page.locator("[data-catalog-filter-toggle]");
    if (device === "mobile") {
      await expect(filterToggle).toBeVisible();
      await expect(filterToggle).toHaveAttribute("aria-expanded", "false");
      await expect(page.locator("[data-catalog-formats]")).toBeHidden();
      await expect(shelf.locator(".prop-shelf-sidebar")).toBeHidden();
      const firstCardBox = await shelf.locator(".prop-card").first().boundingBox();
      expect(firstCardBox.y).toBeLessThan(540);
      expect(viewport.height - firstCardBox.y).toBeGreaterThan(280);
      await filterToggle.click();
      await expect(filterToggle).toHaveAttribute("aria-expanded", "true");
    } else {
      await expect(filterToggle).toBeHidden();
      await expect(page.locator("[data-catalog-formats]")).toBeVisible();
      await expect(shelf.locator(".prop-shelf-sidebar")).toBeVisible();
    }
    await shelf.locator('[data-prop-view="front-ortho"]').click();
    await expect(shelf.locator('[data-prop-view="front-ortho"]')).toHaveAttribute("aria-pressed", "true");
    await noOverflow(page);
    if (device === "desktop") await oneHeaderRow(page);
    expect(issues).toEqual([]);
  });
}

test("free-assets syncs filters to URL, restores on reload, and 5 locales expose 120 CC0 sounds and Studio Pack bridge", async ({ page, request }) => {
  await page.setViewportSize(desktop);
  await page.addInitScript(() => localStorage.setItem("pixjuice-locale", "en"));
  const issues = observe(page);
  for (const [locale, prefix, soundFact] of [
    ["en", "", "120 CC0 sounds"],
    ["zh", "/zh", "120 条 CC0 音效"],
    ["ja", "/ja", "CC0 効果音 120 点"],
    ["ko", "/ko", "CC0 효과음 120종"],
    ["es", "/es", "120 sonidos CC0"],
  ]) {
    const homeRes = await request.get(`${prefix}/`);
    expect(homeRes.status(), locale).toBe(200);
    expect(await homeRes.text(), locale).toContain(`<li>${soundFact}</li>`);
    const assetsRes = await request.get(`${prefix}/free-assets/`);
    expect(assetsRes.status(), locale).toBe(200);
    const assetsHtml = await assetsRes.text();
    expect(assetsHtml, locale).toContain(`href="${prefix}/pricing/" class="studio-offer catalog-studio-offer"`);
    expect(assetsHtml, locale).toContain("Studio Pack · $15");
  }

  await load(page, "/free-assets/?utm_source=bench#catalog-top");
  await expect(page.locator(".studio-offer")).toBeVisible();
  await page.locator('[data-filter="props"]').click();
  expect(page.url()).toContain("?utm_source=bench&type=props#catalog-top");
  await page.locator('[data-format-filter="glb"]').click();
  expect(page.url()).toContain("?utm_source=bench&type=props&format=glb#catalog-top");
  await page.waitForLoadState("networkidle");
  await page.reload({ waitUntil: "networkidle" });
  expect(page.url()).toContain("?utm_source=bench&type=props&format=glb#catalog-top");
  await expect(page.locator('[data-filter="props"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-format-filter="glb"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-asset-category]:visible")).toHaveCount(8);

  await page.locator('[data-filter="sounds"]').click();
  expect(page.url()).toContain("?utm_source=bench&type=sounds#catalog-top");
  expect(page.url()).not.toContain("format=");
  await expect(page.locator("[data-catalog-formats]")).toBeHidden();
  await page.waitForLoadState("networkidle");
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator('[data-filter="sounds"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-catalog-formats]")).toBeHidden();
  await expect(page.locator('[data-asset-category="sounds"]')).toBeVisible();
  await expect(page.locator("[data-prop-shelf]")).toBeHidden();

  await page.locator('[data-filter="all"]').click();
  expect(new URL(page.url()).search).toBe("?utm_source=bench");
  expect(new URL(page.url()).hash).toBe("#catalog-top");
  expect(issues).toEqual([]);
});

for (const [locale, path, copied] of [["en", "/mcp/", "Copied"], ["zh", "/zh/mcp/", "已复制"]]) {
  for (const [device, viewport] of [["desktop", desktop], ["mobile", { width: 375, height: 812 }]]) {
    for (const theme of ["light", "dark"]) {
      test(`Agent Skill ${locale} ${device} ${theme} copies every prompt and preserves the live Inspector`, async ({ page, context }) => {
        await page.setViewportSize(viewport);
        await context.grantPermissions(["clipboard-read", "clipboard-write"]);
        await page.addInitScript(theme => {
          localStorage.setItem("pixjuice-theme", theme);
          window.layoutShifts = [];
          new PerformanceObserver(list => {
            window.layoutShifts.push(...list.getEntries().map(entry => [entry.value, entry.hadRecentInput]));
          }).observe({ type: "layout-shift", buffered: true });
        }, theme);
        const issues = observe(page);
        await load(page, path);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

        const skill = page.locator("#agent-skill");
        const prompts = page.locator("#agent-prompts");
        await expect(skill.locator("ol li")).toHaveCount(4);
        const references = skill.locator(".mcp-skill-guides a");
        await expect(references).toHaveCount(3);
        for (const link of await references.all()) {
          const response = await context.request.get(await link.getAttribute("href"));
          expect(response.status()).toBe(200);
          expect(await response.text()).toMatch(/^# /);
        }
        const install = skill.locator('[data-mcp-copy="mcp-skill-command"]');
        const command = skill.locator("#mcp-skill-command");
        const initialCommand = await command.boundingBox();
        await install.click();
        await expect(install).toHaveText(copied);
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("npx skills add knowhyai/pixjuice");
        expect((await command.boundingBox()).width).toBe(initialCommand.width);
        expect((await command.boundingBox()).height).toBe(initialCommand.height);

        const tabs = prompts.getByRole("tab");
        const originalHeight = (await prompts.boundingBox()).height;
        await expect(tabs).toHaveCount(3);
        for (let i = 0; i < 3; i++) {
          const tab = tabs.nth(i);
          if (i === 1) {
            await tabs.first().focus();
            await page.keyboard.press("ArrowRight");
            await expect(tab).toBeFocused();
          } else {
            await tab.click();
          }
          await expect(tab).toHaveAttribute("aria-selected", "true");
          await expect(prompts.getByRole("tabpanel")).toHaveCount(1);
          const body = await prompts.locator(`#agent-prompt-${i}`).textContent();
          const button = prompts.getByRole("tabpanel").getByRole("button");
          await button.click();
          await expect(button).toHaveText(copied);
          expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(body);
          expect((await prompts.boundingBox()).height).toBe(originalHeight);
          await noOverflow(page);
        }
        await tabs.first().click();
        await expect(install).not.toHaveText(copied);
        await expect(prompts.getByRole("tabpanel").getByRole("button")).not.toHaveText(copied);
        if (screenshots) {
          await mkdir(screenshots, { recursive: true });
          const prefix = `skill-${locale}-${device}-${theme}`;
          await page.screenshot({ path: join(screenshots, `${prefix}-full.png`), fullPage: true, animations: "disabled" });
          await skill.evaluate(node => node.scrollIntoView({ block: "start" }));
          await save(page, `${prefix}.png`);
        }
        for (const [name, check] of exampleTools) await runTool(page, name, check);
        await noOverflow(page);
        const shifts = await page.evaluate(() => window.layoutShifts.filter(([, recentInput]) => !recentInput));
        expect(shifts).toEqual([]);
        expect(issues).toEqual([]);
      });
    }
  }
}

for (const [locale, viewport, image] of [
  ["en", desktop, "mcp-v2-desktop.png"],
  ["en", mobile, "mcp-v2-mobile.png"],
  ["zh", desktop, "mcp-v2-zh-desktop.png"],
  ["zh", mobile],
  ["ja", mobile],
  ["ko", mobile],
  ["es", mobile],
]) {
  test(`three-step live guide in ${locale} at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const issues = observe(page);
    await load(page, locale === "en" ? "/mcp/" : `/${locale}/mcp/`);
    const guide = page.locator("#juice-guide");
    await expect(guide.getByRole("heading", { level: 2 })).toBeVisible();
    await expect(guide.locator('[aria-current="step"]')).toHaveCount(1);
    await noOverflow(page);
    const destination = process.env.MCP_V2_SCREENSHOT_DIR;
    if (image && destination) {
      await mkdir(destination, { recursive: true });
      await page.screenshot({ path: join(destination, image), animations: "disabled" });
    }

    await guide.locator("#brief-perspective").selectOption("isometric");
    await guide.locator("#brief-engine").selectOption("phaser");
    await guide.locator("[data-guide-next]").click();
    await expect(guide.locator("#brief-gap")).toBeFocused();
    await guide.locator("#brief-gap").selectOption("sprites");
    await guide.locator("#brief-density").selectOption("dark-fantasy");
    await guide.locator("[data-guide-back]").click();
    await expect(guide.locator("#brief-perspective")).toHaveValue("isometric");
    await expect(guide.locator("#brief-engine")).toHaveValue("phaser");
    await guide.locator("[data-guide-next]").click();
    await expect(guide.locator("#brief-density")).toHaveValue("dark-fantasy");

    const routing = page.waitForResponse(response => response.url() === `${url}/api/mcp` &&
      response.request().postDataJSON()?.params?.name === "clarify_game_juice_brief");
    await guide.locator("[data-guide-next]").click();
    expect((await routing).status()).toBe(200);
    const calls = guide.locator(".mcp-guide-call");
    await expect(calls).toHaveCount(2);
    await expect(calls.first().locator("code")).toHaveText("plan_cohesive_sprite_pack");
    await expect(guide.locator('li[aria-current="step"]')).toHaveText(await guide.locator(".mcp-guide-progress li").last().textContent());
    await noOverflow(page);

    await calls.first().getByRole("button").click();
    const args = page.locator("#mcp-args");
    await expect(args).toBeFocused();
    expect(JSON.parse(await args.inputValue())).toEqual({ category: "props", view: "iso-standard", size: "128" });
    await page.locator("#inspector .mcp-run").click();
    await expect(page.locator("#mcp-status")).toHaveAttribute("data-state", "ok");
    const result = JSON.parse(await page.locator("#mcp-output").textContent());
    await calls.first().getByRole("button").click();
    await expect(page.locator("#mcp-status")).toHaveAttribute("data-state", "stale");
    await expect(page.locator("#mcp-output")).not.toContainText("spriteUrl");
    expect(result.matches[0].spriteUrl).toMatch(/iso-standard-128px\.png$/);
    await noOverflow(page);
    expect(issues).toEqual([]);
  });
}

test("local Pages dispatches all four Functions and serves static MCP indexes", async ({ request }) => {
  test.skip(!["localhost", "127.0.0.1"].includes(new URL(url).hostname), "Local Pages only");
  // Empty payloads reach validation without creating a checkout or contacting a merchant.
  for (const [path, status, error] of [
    ["mcp", 400, { code: -32600, message: "Invalid request" }],
    ["waffo/checkout", 400, "invalid_request"],
    ["waffo/webhook", 401, "invalid_signature"],
    ["waffo/download", 400, "invalid_request"],
  ]) {
    const response = await request.post(`/api/${path}`, { data: {}, headers: { Origin: url } });
    expect(response.status()).toBe(status);
    expect((await response.json()).error).toEqual(error);
  }
  for (const index of ["assets", "feel", "pages", "vfx"]) {
    const path = `/api/mcp-${index}.json`;
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect((await response.body()).equals(await readFile("dist" + path))).toBe(true);
  }
});
