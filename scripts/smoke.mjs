#!/usr/bin/env node
/**
 * Over-the-wire smoke test for the MCP endpoint.
 *
 *   node scripts/smoke.mjs <base-url> <path-secret>
 *
 * Read-only: lists tools, reads the UI resource, calls show_balances and
 * list_beneficiaries, and checks that a wrong path is refused. It never
 * creates quotes, conversions, links or transfers.
 */
const [base, secret] = process.argv.slice(2);
if (!base || !secret) {
  console.error("usage: node scripts/smoke.mjs <base-url> <path-secret>");
  process.exit(2);
}
const endpoint = `${base.replace(/\/$/, "")}/mcp/${secret}`;

let id = 0;
async function rpc(method, params = {}) {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2025-06-18",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
  });
  const text = await res.text();
  // Streamable HTTP may answer as SSE; take the last data line.
  const json = text.startsWith("{")
    ? JSON.parse(text)
    : JSON.parse(
        text
          .split("\n")
          .filter((l) => l.startsWith("data:"))
          .pop()
          .slice(5),
      );
  if (json.error) throw new Error(`${method}: ${json.error.message}`);
  return json.result;
}

const checks = [];
const check = (name, ok, detail = "") => {
  checks.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const health = await fetch(`${base}/health`).then((r) => r.json());
check("health says sandbox", health.env === "sandbox");

const wrong = await fetch(`${base}/mcp/not-the-secret-000000`, { method: "POST" });
check("wrong path is refused", wrong.status === 404, String(wrong.status));

await rpc("initialize", {
  protocolVersion: "2025-06-18",
  capabilities: {
    extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } },
  },
  clientInfo: { name: "smoke", version: "0" },
});

const { tools } = await rpc("tools/list");
const names = tools.map((t) => t.name).sort();
check("65 tools registered", names.length === 65, names.join(", "));
const modelVisible = tools
  .filter((t) => !t._meta?.ui?.visibility?.every((v) => v === "app"))
  .map((t) => t.name);
check("16 tools visible to the model", modelVisible.length === 16, modelVisible.join(", "));
const appOnly = tools.filter(
  (t) => t._meta?.ui?.visibility?.includes("app") && !t._meta.ui.visibility.includes("model"),
);
check(
  "all writes are app-only",
  [
    "create_conversion",
    "create_fx_quote",
    "create_payment_link",
    "create_transfer",
    "list_beneficiaries",
  ].every((n) => appOnly.some((t) => t.name === n)),
  appOnly.map((t) => t.name).join(", "),
);
check(
  "every tool links the UI",
  tools.every(
    (t) =>
      /^ui:\/\/airwallex\/app-[0-9a-z]+\.html$/.test(t._meta?.ui?.resourceUri ?? "") &&
      t._meta.ui.resourceUri === tools[0]._meta.ui.resourceUri,
  ),
);

const resource = await rpc("resources/read", { uri: tools[0]._meta.ui.resourceUri });
const html = resource.contents?.[0];
check(
  "UI resource is an MCP App HTML page",
  html?.mimeType === "text/html;profile=mcp-app" && html.text.includes("<html"),
  `${html?.text?.length ?? 0} chars`,
);

const balances = await rpc("tools/call", { name: "show_balances", arguments: {} });
check(
  "show_balances sends figures to the widget only",
  !balances.isError &&
    Array.isArray(balances._meta?.["airwallex/widget"]?.balances) &&
    !balances.structuredContent,
  balances.content?.[0]?.text?.slice(0, 120),
);

const bens = await rpc("tools/call", { name: "list_beneficiaries", arguments: {} });
check("list_beneficiaries returns data", !bens.isError, bens.content?.[0]?.text);

const bad = await rpc("tools/call", {
  name: "create_payment_link",
  arguments: { title: "x", amount: -1, currency: "usd", reusable: false },
});
check("invalid input is rejected before Airwallex", bad.isError === true);

const failed = checks.filter((ok) => !ok).length;
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
