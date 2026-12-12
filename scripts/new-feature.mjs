#!/usr/bin/env node
/**
 * Scaffold a new widget feature.
 *
 *   npm run new:feature -- <name>        e.g. npm run new:feature -- global-accounts
 *
 * Creates src/features/<name>/{types,schema,server,view}.ts with a working
 * stub (a model tool that opens the widget, and an app-only action tool the
 * widget calls from a button), then registers it in src/features/server.ts
 * and src/features/views.ts. Run `npm run check` afterwards.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const name = process.argv[2];

if (!name || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)) {
  console.error("Usage: npm run new:feature -- <name>   (kebab-case, e.g. global-accounts)");
  process.exit(1);
}

const dir = join(root, "src/features", name);
if (existsSync(dir)) {
  console.error(`src/features/${name} already exists.`);
  process.exit(1);
}

const camel = name.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const snake = name.replaceAll("-", "_");
const CONST = `${snake.toUpperCase()}_VIEW`;
const Pascal = camel[0].toUpperCase() + camel.slice(1);
const Title = name.replaceAll("-", " ").replace(/^./, (c) => c.toUpperCase());

const files = {
  "types.ts": `/** Shared by the server and the widget: keep it free of imports. */
export const ${CONST} = "${snake}";

export interface ${Pascal}Prefill {
  note?: string;
}

/** What the widget tool sends the widget. */
export interface ${Pascal}Payload {
  view: typeof ${CONST};
  prefill: ${Pascal}Prefill;
}

/** What the action tool returns. Send only the fields the widget shows. */
export interface ${Pascal}Dto {
  checked_at: string;
  currencies: number;
}
`,
  "schema.ts": `import { z } from "zod";
import { EmptyInput } from "../../server/validation";

/** Input of the model-visible tool. Every field optional: the model pre-fills what it knows. */
export const Show${Pascal}Input = z.object({
  note: z.string().max(140).optional().describe("Anything the user said that the widget should show"),
});

/** Input of the app-only action tool. Validate everything: it is a trust boundary. */
export const ${Pascal}ActionInput = EmptyInput;
`,
  "server.ts": `import { actionTool, type Feature, result, widgetTool } from "../../server/kit";
import { ${Pascal}ActionInput, Show${Pascal}Input } from "./schema";
import { ${CONST}, type ${Pascal}Dto, type ${Pascal}Payload } from "./types";

export const ${camel}: Feature = {
  name: "${name}",
  register(server, { airwallex }) {
    // The model calls this to open the widget. It must not change anything.
    widgetTool(server, {
      name: "show_${snake}",
      title: "${Title}",
      operation: "Opening ${Title.toLowerCase()}",
      description: "TODO: say when the model should use this, and that it only opens a widget.",
      input: Show${Pascal}Input,
      run: async (prefill) =>
        result("Opened the ${Title.toLowerCase()} widget.", { view: ${CONST}, prefill } satisfies ${Pascal}Payload),
    });

    // Only the widget can call this (from a button). Put writes here, never in the widget tool.
    actionTool(server, {
      name: "${snake}_action",
      operation: "Running ${Title.toLowerCase()}",
      description: "TODO: what the button does.",
      input: ${Pascal}ActionInput,
      async run() {
        // Replace with the Airwallex call this feature needs, then map the raw
        // body to a small DTO with the readers in src/server/read.ts.
        const raw = await airwallex.get<unknown[]>("/api/v1/balances/current");
        const data: ${Pascal}Dto = { checked_at: new Date().toISOString(), currencies: raw.length };
        return result(\`Checked \${data.currencies} currencies\`, { data });
      },
    });
  },
};
`,
  "view.ts": `import { callTool, errorMessage, tellModel } from "../../ui/bridge";
import { busy, errorBox, h, mount, outcome, title } from "../../ui/dom";
import type { View } from "../../ui/view";
import { ${CONST}, type ${Pascal}Dto, type ${Pascal}Payload, type ${Pascal}Prefill } from "./types";

function render${Pascal}(root: HTMLElement, prefill: ${Pascal}Prefill): void {
  const run = h("button", { type: "button", class: "btn" }, "Run");
  const after = h("div", {});

  run.addEventListener("click", async () => {
    busy(run, "Running…");
    after.replaceChildren();
    try {
      const { data } = await callTool<{ data: ${Pascal}Dto }>("${snake}_action", {});
      busy(run, null);
      after.replaceChildren(outcome(\`\${data.currencies} currencies\`, \`Checked at \${data.checked_at}\`));
      // Tell the model what happened, so its next reply is up to date.
      tellModel(\`The user ran ${Title.toLowerCase()}: \${data.currencies} currencies.\`);
    } catch (error: unknown) {
      busy(run, null);
      after.replaceChildren(errorBox(errorMessage(error)));
    }
  });

  mount(
    root,
    title("${Title}"),
    h("p", { class: "hint" }, prefill.note ?? "TODO: describe what this widget does."),
    h("div", { class: "actions" }, run),
    after,
  );
}

export const ${camel}View: View<${Pascal}Payload> = {
  id: ${CONST},
  render: (root, payload) => render${Pascal}(root, payload.prefill),
};
`,
};

mkdirSync(dir, { recursive: true });
for (const [file, body] of Object.entries(files)) writeFileSync(join(dir, file), body);

/** Add an import after the last import line, and an entry to the exported array. */
function register(path, importLine, entry) {
  let src = readFileSync(path, "utf8");
  const imports = [...src.matchAll(/^import .*;$/gm)];
  const last = imports.at(-1);
  if (!last) throw new Error(`No imports found in ${path}`);
  const at = last.index + last[0].length;
  src = `${src.slice(0, at)}\n${importLine}${src.slice(at)}`;
  const array = /(=\s*\[)([^\]]*)(\];)/s;
  if (!array.test(src)) throw new Error(`No exported array found in ${path}`);
  src = src.replace(
    array,
    (_, open, body, close) => `${open}${body.trimEnd().replace(/,?$/, ",")} ${entry}${close}`,
  );
  writeFileSync(path, src);
}

register(join(root, "src/features/server.ts"), `import { ${camel} } from "./${name}/server";`, camel);
register(
  join(root, "src/features/views.ts"),
  `import { ${camel}View } from "./${name}/view";`,
  `${camel}View`,
);

// Format what was written, so `npm run check` passes without touching it.
const touched = [dir, join(root, "src/features/server.ts"), join(root, "src/features/views.ts")];
const biome = spawnSync(join(root, "node_modules/.bin/biome"), ["check", "--write", ...touched], {
  stdio: "ignore",
});
if (biome.status !== 0) console.warn("Formatting failed; run `npm run format`.");

console.log(`Created src/features/${name}/ and registered it.

Next:
  1. Edit src/features/${name}/server.ts: tool descriptions and the Airwallex call.
  2. Edit src/features/${name}/view.ts: the widget.
  3. npm run check      (format, lint, typecheck, tests)
  4. npm run dev        then open it in a host (see docs/adding-a-widget.md)`);
