import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";
import { toolData } from "../shared/protocol";

export const app = new App({ name: "Airwallex sandbox widgets", version: "0.1.0" });

type HostContext = NonNullable<ReturnType<App["getHostContext"]>>;

export function applyHostContext(ctx: Partial<HostContext> | undefined): void {
  if (!ctx) return;
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
}

/**
 * Call one of this server's tools from the widget.
 *
 * Returns the tool's data (see toolData), or throws with the server's own
 * message (which names the operation that failed).
 */
export async function callTool<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const res = await app.callServerTool({ name, arguments: args });
  const text = res.content?.find((c) => c.type === "text");
  const message = text && "text" in text ? String(text.text) : `${name} failed`;
  if (res.isError) throw new Error(message);
  const data = toolData(res);
  if (!data) throw new Error(`${name} returned no data`);
  return data as T;
}

/**
 * Tell the model what the person just did in the widget, so its next reply
 * doesn't still say "the form is ready". Quiet: it doesn't post a message.
 */
export function tellModel(text: string): void {
  app.updateModelContext({ content: [{ type: "text", text }] }).catch((error: unknown) => {
    console.error(
      JSON.stringify({ level: "warn", operation: "updateModelContext", message: errorMessage(error) }),
    );
  });
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong";
}
