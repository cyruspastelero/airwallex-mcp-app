/**
 * The small API every feature uses to add tools.
 *
 * Two kinds of tool, and the split is the safety model:
 * - widgetTool: the model calls it to open a widget, pre-filled. Read-only.
 * - actionTool: only the widget can call it (visibility "app"), so anything
 *   that moves money runs on a person's click, never on the model's say-so.
 */
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import type { McpServer, StandardSchemaWithJSON, ToolCallback } from "@modelcontextprotocol/server";
import type { z } from "zod";
import { WIDGET_DATA_KEY } from "../shared/protocol";
import type { AirwallexClient } from "./airwallex";
import { log } from "./log";

/**
 * The URI of the one HTML resource that holds every widget, named after a hash of that HTML.
 * ChatGPT caches the widget by URI, even across "Refresh tools" and new chats, so a new
 * build must get a new URI or people keep seeing the old one.
 */
export function widgetUri(html: string): string {
  let hash = 0x811c9dc5; // FNV-1a: tiny, synchronous, plenty for a cache key
  for (let i = 0; i < html.length; i++) hash = Math.imul(hash ^ html.charCodeAt(i), 0x01000193);
  return `ui://airwallex/app-${(hash >>> 0).toString(36)}.html`;
}

/** Which widget URI each server's tools link to. Set once, before any tool is added. */
const serverUris = new WeakMap<McpServer, string>();

export function bindWidget(server: McpServer, uri: string): void {
  serverUris.set(server, uri);
}

function uriFor(server: McpServer): string {
  const uri = serverUris.get(server);
  if (!uri) throw new Error("Registering a tool: call bindWidget(server, uri) before adding tools");
  return uri;
}

/** What a feature's handlers get. */
export interface ToolContext {
  airwallex: AirwallexClient;
}

/** A feature adds its tools here. See docs/adding-a-widget.md. */
export interface Feature {
  /** Folder name, used in logs. */
  name: string;
  register(server: McpServer, ctx: ToolContext): void;
}

export interface ToolResult {
  [key: string]: unknown;
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

/** `text` and `data` both reach the model; the widget renders `data`. */
export function result(text: string, data: Record<string, unknown>): ToolResult {
  return { content: [{ type: "text", text }], structuredContent: data };
}

/**
 * Like `result`, but `data` goes to the widget only. Use it when the model
 * would otherwise restate what the widget already shows (ChatGPT re-draws
 * tables from structuredContent even when told not to).
 */
export function widgetOnlyResult(text: string, data: Record<string, unknown>): ToolResult {
  return { content: [{ type: "text", text }], _meta: { [WIDGET_DATA_KEY]: data } };
}

/** Run a handler; on failure, return a tool error that names the operation. */
async function attempt(operation: string, run: () => Promise<ToolResult>): Promise<ToolResult> {
  try {
    return await run();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    log.error(operation, { message });
    return { content: [{ type: "text", text: `${operation} failed. ${message}` }], isError: true };
  }
}

/** Any zod schema; zod 4 schemas carry the JSON Schema the SDK needs. */
type Schema = z.ZodType & StandardSchemaWithJSON;

interface ToolSpec<S extends Schema> {
  name: string;
  /** Present tense, e.g. "Loading balances". Shown in errors and logs. */
  operation: string;
  description: string;
  input: S;
  run: (args: z.infer<S>) => Promise<ToolResult>;
}

/** zod has already validated `args` against `spec.input` when this runs. */
function handler<S extends Schema>(spec: ToolSpec<S>): ToolCallback<S> {
  const run = (args: z.infer<S>) => attempt(spec.operation, () => spec.run(args));
  return run as unknown as ToolCallback<S>;
}

/** A tool the model calls to open a widget. It must not change anything. */
export function widgetTool<S extends Schema>(server: McpServer, spec: ToolSpec<S> & { title: string }): void {
  registerAppTool(
    server,
    spec.name,
    {
      title: spec.title,
      description: spec.description,
      inputSchema: spec.input,
      annotations: { readOnlyHint: true },
      _meta: { ui: { resourceUri: uriFor(server) } },
    },
    handler(spec),
  );
}

/** A tool only the widget can call, from a button. Hidden from the model. */
export function actionTool<S extends Schema>(server: McpServer, spec: ToolSpec<S>): void {
  registerAppTool(
    server,
    spec.name,
    {
      description: spec.description,
      inputSchema: spec.input,
      _meta: { ui: { resourceUri: uriFor(server), visibility: ["app"] } },
    },
    handler(spec),
  );
}
