import { createMcpHandler } from "@modelcontextprotocol/server";
import appHtml from "../../dist/ui/app.html";
import { AirwallexClient } from "./airwallex";
import { mcpPathAllowed } from "./gate";
import { createServer } from "./tools";

export interface Env {
  AIRWALLEX_CLIENT_ID: string;
  AIRWALLEX_API_KEY: string;
  MCP_PATH_SECRET: string;
}

/**
 * One client per isolate, so the 30-minute token is reused across requests.
 * Safe here because every request uses the same single sandbox credential.
 */
let airwallex: AirwallexClient | null = null;
let handler: ReturnType<typeof createMcpHandler> | null = null;

function getHandler(env: Env): ReturnType<typeof createMcpHandler> {
  if (!env.AIRWALLEX_CLIENT_ID || !env.AIRWALLEX_API_KEY) {
    throw new Error("AIRWALLEX_CLIENT_ID and AIRWALLEX_API_KEY must be set");
  }
  if (!handler) {
    airwallex = new AirwallexClient({
      clientId: env.AIRWALLEX_CLIENT_ID,
      apiKey: env.AIRWALLEX_API_KEY,
    });
    const client = airwallex;
    handler = createMcpHandler(() => createServer(client, appHtml));
  }
  return handler;
}

const notFound = (): Response => new Response("Not found", { status: 404 });

/**
 * CORS for local browser-based hosts only (the ext-apps basic-host).
 * Claude and ChatGPT call from their servers and need none.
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
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") return Response.json({ ok: true, env: "sandbox" });
    if (!mcpPathAllowed(url.pathname, env.MCP_PATH_SECRET)) return notFound();

    const cors = corsHeaders(request);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    return withHeaders(await getHandler(env).fetch(request), cors);
  },
} satisfies ExportedHandler<Env>;
