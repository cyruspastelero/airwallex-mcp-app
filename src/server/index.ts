/**
 * Cloudflare Worker entry.
 *
 *   GET  /health               liveness, no secrets
 *   *    /mcp/<MCP_PATH_SECRET> the MCP endpoint (Streamable HTTP, stateless)
 *   anything else              404
 */
import { createMcpHandler } from "@modelcontextprotocol/server";
import appHtml from "../../dist/ui/app.html";
import { AirwallexClient } from "./airwallex";
import { parseEnv } from "./env";
import { mcpPathAllowed } from "./gate";
import { log } from "./log";
import { createServer } from "./mcp";

type Handler = ReturnType<typeof createMcpHandler>;

/**
 * One handler per isolate, so the Airwallex token (30 minutes) is reused
 * across requests. Safe because every request uses the same sandbox
 * credential; per-user OAuth would need one client per user instead.
 */
let handler: Handler | null = null;

function getHandler(rawEnv: unknown): Handler {
  if (handler) return handler;
  const env = parseEnv(rawEnv);
  const airwallex = new AirwallexClient({ clientId: env.AIRWALLEX_CLIENT_ID, apiKey: env.AIRWALLEX_API_KEY });
  handler = createMcpHandler(() => createServer({ airwallex }, appHtml));
  return handler;
}

/**
 * CORS for local browser-based hosts only (the ext-apps basic-host on
 * localhost). Claude and ChatGPT call from their servers and need none.
 */
const LOCAL_ORIGIN = /^http:\/\/localhost:\d+$/;

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin");
  if (!origin || !LOCAL_ORIGIN.test(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers":
      request.headers.get("Access-Control-Request-Headers") ?? "Content-Type, Accept",
    "Access-Control-Expose-Headers": "mcp-session-id, mcp-protocol-version",
    Vary: "Origin",
  };
}

function withHeaders(response: Response, headers: Record<string, string>): Response {
  if (Object.keys(headers).length === 0) return response;
  const out = new Response(response.body, response);
  for (const [key, value] of Object.entries(headers)) out.headers.set(key, value);
  return out;
}

export default {
  async fetch(request: Request, env: Record<string, unknown>): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/health") return Response.json({ ok: true, env: "sandbox" });

    const secret = typeof env.MCP_PATH_SECRET === "string" ? env.MCP_PATH_SECRET : undefined;
    if (!mcpPathAllowed(url.pathname, secret)) return new Response("Not found", { status: 404 });

    const cors = corsHeaders(request);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    try {
      return withHeaders(await getHandler(env).fetch(request), cors);
    } catch (error: unknown) {
      // Configuration errors land here. The detail goes to the log, not the caller.
      log.error("request_failed", { message: error instanceof Error ? error.message : String(error) });
      return new Response("Server error", { status: 500, headers: cors });
    }
  },
} satisfies ExportedHandler<Record<string, unknown>>;
