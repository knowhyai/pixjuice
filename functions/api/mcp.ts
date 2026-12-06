import { ENDPOINT, INSTALL, PROMPTS, PROTOCOL_VERSIONS, SERVER_INFO, TOOLS } from "../../src/lib/mcp-contract.ts";
import { callTool, type ReadIndex } from "../../src/lib/mcp-tools.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Accept, Content-Type, MCP-Protocol-Version, Mcp-Session-Id, Last-Event-ID",
  "Access-Control-Expose-Headers": "MCP-Protocol-Version, Mcp-Session-Id",
};
const responseHeaders = { ...cors, "Cache-Control": "no-store" };
const maxBodyBytes = 16_384;
type Id = string | number | null;
type Context = { request: Request; env: { ASSETS: { fetch(request: Request): Promise<Response> } } };

function failure(id: Id, code: number, message: string, status = 200) {
  return Response.json({ jsonrpc: "2.0", id, error: { code, message } }, { status, headers: responseHeaders });
}

function supported(value: unknown): value is typeof PROTOCOL_VERSIONS[number] {
  return PROTOCOL_VERSIONS.some(version => version === value);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function readBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError("Empty request");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let body = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > maxBodyBytes) {
        await reader.cancel();
        throw new RangeError("Request body exceeds 16 KiB");
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

export async function onRequest({ request, env }: Context): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: responseHeaders });
  const requestUrl = new URL(request.url);
  const origin = request.headers.get("Origin");
  const preview = requestUrl.hostname.endsWith(".pages.dev") || ["localhost", "127.0.0.1", "[::1]"].includes(requestUrl.hostname);
  if (origin && origin !== new URL(ENDPOINT).origin && !(preview && origin === requestUrl.origin)) {
    return failure(null, -32600, "Origin is not allowed", 403);
  }
  if (request.method === "GET" && !request.headers.get("Accept")?.split(",")
    .some(value => value.split(";")[0].trim().toLowerCase() === "text/event-stream")) {
    return Response.json({ ...SERVER_INFO, endpoint: ENDPOINT, install: INSTALL, tools: TOOLS }, { headers: responseHeaders });
  }
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { ...responseHeaders, Allow: "GET, POST, OPTIONS" } });
  }

  const versionHeader = request.headers.get("MCP-Protocol-Version");
  if (versionHeader !== null && !supported(versionHeader)) return failure(null, -32600, "Unsupported MCP protocol version", 400);
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return failure(null, -32600, "Use application/json", 415);
  }
  let body: unknown;
  try {
    body = await readBody(request);
  } catch (error) {
    return error instanceof RangeError
      ? failure(null, -32600, "Request body exceeds 16 KiB", 413)
      : failure(null, -32700, "Parse error", 400);
  }
  if (!isObject(body) || body.jsonrpc !== "2.0" || typeof body.method !== "string" ||
    (Object.hasOwn(body, "id") && body.id !== null && typeof body.id !== "string" && typeof body.id !== "number")) {
    return failure(null, -32600, "Invalid request", 400);
  }
  if (!Object.hasOwn(body, "id")) return new Response(null, { status: 202, headers: responseHeaders });
  const id = body.id as Id;
  if (body.params !== undefined && !isObject(body.params)) return failure(id, -32602, "params must be an object");
  const params = body.params ?? {};
  const reply = (result: unknown, version = versionHeader ?? "2025-03-26") =>
    Response.json({ jsonrpc: "2.0", id, result }, { headers: { ...responseHeaders, "MCP-Protocol-Version": version } });

  switch (body.method) {
    case "initialize": {
      const requested = params.protocolVersion ?? versionHeader;
      const version = supported(requested) ? requested : PROTOCOL_VERSIONS[0];
      return reply({
        protocolVersion: version,
        capabilities: { tools: { listChanged: false }, prompts: { listChanged: false }, resources: {} },
        serverInfo: SERVER_INFO,
        instructions: "Search published CC0 assets, pixel effects, Game Feel recipes, and game-dev guides. See https://pixelartvfx.com/mcp/ for examples.",
      }, version);
    }
    case "ping": return reply({});
    case "tools/list": return reply({ tools: TOOLS });
    case "resources/list": return reply({ resources: [] });
    case "resources/templates/list": return reply({ resourceTemplates: [] });
    case "prompts/list": return reply({ prompts: PROMPTS.map(({ name, title, description }) => ({
      name, title, description, arguments: [{ name: "engine", description: "godot, unity, phaser, or canvas", required: false }],
    })) });
    case "prompts/get": {
      const prompt = PROMPTS.find(item => item.name === params.name);
      if (!prompt) return failure(id, -32602, "Unknown prompt");
      const engine = isObject(params.arguments) ? params.arguments.engine ?? "godot" : "godot";
      if (typeof engine !== "string" || !["godot", "unity", "phaser", "canvas"].includes(engine)) {
        return failure(id, -32602, "Unknown engine");
      }
      return reply({ description: prompt.description, messages: [{ role: "user", content: {
        type: "text",
        text: `Use PixelArtVFX’s compose_juice_pack for "${prompt.event}" in my ${engine} game. Use the real asset links and show where to attach the engine code in my project.`,
      } }] });
    }
    case "tools/call": {
      const name = params.name;
      if (typeof name !== "string" || !TOOLS.some(tool => tool.name === name)) return failure(id, -32602, "Unknown tool");
      const read: ReadIndex = async key => {
        try {
          const url = new URL(`/api/mcp-${key}.json`, requestUrl);
          const response = await env.ASSETS.fetch(new Request(url));
          if (!response.ok) throw new Error(`Asset binding returned ${response.status}`);
          return await response.json();
        } catch {
          throw new Error("Catalog data is temporarily unavailable");
        }
      };
      try {
        const data = await callTool(name, params.arguments, read);
        return reply({ content: [{ type: "text", text: JSON.stringify(data) }] });
      } catch (error) {
        return reply({ isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : "Tool failed" }] });
      }
    }
    default: return failure(id, -32601, "Method not found");
  }
}
