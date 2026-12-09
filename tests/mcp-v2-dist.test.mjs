import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { TOOLS } from "../src/lib/mcp-contract.ts";
import { callTool } from "../src/lib/mcp-tools.ts";
import { mcpGuideCopy } from "../src/lib/mcp-copy.mjs";
import baseline from "./fixtures/mcp-v1-baseline.json";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const indexes = async key => JSON.parse(await readFile(`dist/api/mcp-${key}.json`, "utf8"));

test.each(Object.entries({ ...baseline.source, ...baseline.build }))(
  "%s is byte-identical to PR #22",
  async (file, expected) => {
    expect(hash(await readFile(file))).toBe(expected);
  },
);

test("the original tool descriptions, input schemas and annotations are unchanged", () => {
  expect(hash(JSON.stringify(TOOLS.slice(0, 5)))).toBe(baseline.toolsSha256);
});

test.each(Object.entries(baseline.outputs))("v1 tool %s preserves its original payload", async (name, { args, sha256 }) => {
  expect(hash(JSON.stringify(await callTool(name, args, indexes)))).toBe(sha256);
});

test.each(Object.entries(mcpGuideCopy))("%s renders the guide and all ten tools in static HTML", async (lang, copy) => {
  const prefix = lang === "en" ? "" : lang + "/";
  const html = await readFile(`dist/${prefix}mcp/index.html`, "utf8");
  expect(html).toContain(copy.title);
  for (const tool of TOOLS) expect(html).toContain(`data-tool="${tool.name}"`);
  expect(html.match(/data-tool="/g)).toHaveLength(10);
});
