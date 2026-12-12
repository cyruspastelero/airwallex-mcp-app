import { createMcpHandler } from "@modelcontextprotocol/server";
import { describe, expect, it } from "vitest";
import { AirwallexClient } from "../src/server/airwallex";
import { widgetUri } from "../src/server/kit";
import { createServer } from "../src/server/mcp";

/** Talk to the real MCP handler in-process; no Airwallex call is made for listing. */
const HTML = "<!doctype html><title>t</title>";
const UI_URI = widgetUri(HTML);

async function rpc(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const airwallex = new AirwallexClient({ clientId: "test", apiKey: "test" });
  const handler = createMcpHandler(() => createServer({ airwallex }, HTML));
  const res = await handler.fetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  const text = await res.text();
  const json = text.startsWith("{")
    ? text
    : (text.split("\n").find((l) => l.startsWith("data: ")) ?? "").slice(6);
  return JSON.parse(json).result as Record<string, unknown>;
}

interface ToolInfo {
  name: string;
  annotations?: { readOnlyHint?: boolean };
  _meta?: { ui?: { resourceUri?: string; visibility?: string[] } };
}

describe("MCP server", () => {
  it("only_lets_the_model_call_read_only_widget_tools", async () => {
    const { tools } = (await rpc("tools/list")) as { tools: ToolInfo[] };
    const modelVisible = tools.filter((t) => !t._meta?.ui?.visibility?.every((v) => v === "app"));
    expect(modelVisible.length).toBeGreaterThan(0);
    for (const tool of modelVisible) expect(tool.annotations?.readOnlyHint, tool.name).toBe(true);
  });

  it("shows_the_model_only_the_widget_openers", async () => {
    // A new tool is button-only unless it is added here on purpose. Every name here must be read-only.
    const allowed = [
      "show_balances",
      "show_fx_quote",
      "show_payment_link_form",
      "show_transfer_form",
      "review_invoice_payment",
      "track_transfer",
      "show_virtual_card",
      "show_cash_flow",
      "review_bulk_payouts",
      "show_invoice_builder",
      "show_invoices",
      "show_plans",
      "show_payments",
      "show_add_payee",
      "show_receiving_accounts",
      "show_spend",
    ];
    const { tools } = (await rpc("tools/list")) as { tools: ToolInfo[] };
    const modelVisible = tools
      .filter((t) => !t._meta?.ui?.visibility?.every((v) => v === "app"))
      .map((t) => t.name);
    expect(modelVisible.sort()).toEqual([...allowed].sort());
  });

  it("keeps_every_write_tool_app_only", async () => {
    const { tools } = (await rpc("tools/list")) as { tools: ToolInfo[] };
    const writes = ["create_fx_quote", "create_conversion", "create_payment_link", "create_transfer"];
    for (const name of writes) {
      expect(tools.find((t) => t.name === name)?._meta?.ui?.visibility, name).toEqual(["app"]);
    }
  });

  it("links_every_tool_to_the_widget_resource", async () => {
    const { tools } = (await rpc("tools/list")) as { tools: ToolInfo[] };
    for (const tool of tools) expect(tool._meta?.ui?.resourceUri, tool.name).toBe(UI_URI);
  });

  it("gives_each_widget_build_its_own_uri_so_hosts_cannot_serve_a_stale_copy", () => {
    expect(widgetUri("<p>a</p>")).not.toBe(widgetUri("<p>b</p>"));
    expect(widgetUri("<p>a</p>")).toBe(widgetUri("<p>a</p>"));
    expect(widgetUri("<p>a</p>")).toMatch(/^ui:\/\/airwallex\/app-[0-9a-z]+\.html$/);
  });

  it("serves_the_current_widget_to_hosts_still_holding_an_older_build_uri", async () => {
    const { contents } = (await rpc("resources/read", { uri: "ui://airwallex/app-oldbuild1.html" })) as {
      contents: { uri: string; mimeType: string; text: string }[];
    };
    expect(contents[0]?.text).toBe(HTML);
    expect(contents[0]?.mimeType).toBe("text/html;profile=mcp-app");
    expect(contents[0]?.uri).toBe("ui://airwallex/app-oldbuild1.html");
  });

  it("serves_the_widget_html_with_clipboard_permission", async () => {
    const { contents } = (await rpc("resources/read", { uri: UI_URI })) as {
      contents: { mimeType: string; text: string; _meta?: { ui?: { permissions?: object } } }[];
    };
    expect(contents[0]?.mimeType).toBe("text/html;profile=mcp-app");
    expect(contents[0]?._meta?.ui?.permissions).toEqual({ clipboardWrite: {} });
  });
});
