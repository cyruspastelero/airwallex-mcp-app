import { RESOURCE_MIME_TYPE, registerAppResource } from "@modelcontextprotocol/ext-apps/server";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/server";
import { features } from "../features/server";
import { bindWidget, type ToolContext, widgetUri } from "./kit";

export const SERVER_NAME = "airwallex-sandbox-apps";
export const SERVER_VERSION = "1.0.0";

/** Ask the host to allow clipboard writes in the widget frame ("Copy link"). */
const widgetMeta = { ui: { permissions: { clipboardWrite: {} } } };

/** One MCP server: every feature's tools plus the single widget resource they render in. */
export function createServer(ctx: ToolContext, appHtml: string): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  const uri = widgetUri(appHtml);
  bindWidget(server, uri);

  for (const feature of features) feature.register(server, ctx);

  registerAppResource(
    server,
    "Airwallex sandbox widgets",
    uri,
    { mimeType: RESOURCE_MIME_TYPE, _meta: widgetMeta },
    async () => ({
      contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: appHtml, _meta: widgetMeta }],
    }),
  );

  // Hosts keep the URI from their last tool refresh, and older chats keep theirs for good.
  // Answer any earlier build's URI with the current widget so neither breaks after a deploy.
  server.registerResource(
    "Airwallex sandbox widgets (earlier builds)",
    new ResourceTemplate("ui://airwallex/app-{version}.html", { list: undefined }),
    { mimeType: RESOURCE_MIME_TYPE, _meta: widgetMeta },
    async (requested) => ({
      contents: [{ uri: requested.href, mimeType: RESOURCE_MIME_TYPE, text: appHtml, _meta: widgetMeta }],
    }),
  );

  return server;
}
