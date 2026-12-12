import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";
import { toolData } from "../shared/protocol";

export const app = new App(
  { name: "Airwallex sandbox widgets", version: "0.1.0" },
  // Hosts only offer fullscreen / picture-in-picture to apps that say they support them.
  { availableDisplayModes: ["inline", "fullscreen", "pip"] },
);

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

type DisplayMode = "inline" | "fullscreen" | "pip";

/** True when the host lets this widget switch to `mode`. */
export function hostOffers(mode: DisplayMode): boolean {
  return app.getHostContext()?.availableDisplayModes?.includes(mode) ?? false;
}

/**
 * A button that moves the widget into `mode` (fullscreen, picture-in-picture)
 * and back. Returns null when the host doesn't offer that mode, so callers
 * can drop it in a list of children as-is.
 */
export function displayModeButton(
  mode: Exclude<DisplayMode, "inline">,
  label: string,
): HTMLButtonElement | null {
  if (!hostOffers(mode)) return null;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn quiet";
  button.textContent = label;
  button.addEventListener("click", async () => {
    const current = app.getHostContext()?.displayMode ?? "inline";
    try {
      const { mode: now } = await app.requestDisplayMode({ mode: current === mode ? "inline" : mode });
      button.textContent = now === mode ? "Back to chat" : label;
    } catch (error: unknown) {
      console.error(
        JSON.stringify({ level: "warn", operation: "requestDisplayMode", message: errorMessage(error) }),
      );
    }
  });
  return button;
}

/**
 * Run `task` every `everyMs` until it returns true (done), the widget is
 * removed from the page, or `maxMs` passes. Returns a stop function.
 * Errors are reported to `onError` and polling carries on.
 */
export function poll(
  task: () => Promise<boolean>,
  opts: { everyMs: number; maxMs: number; onError?: (error: unknown) => void; alive?: () => boolean },
): () => void {
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const stop = (): void => {
    stopped = true;
    clearTimeout(timer);
  };
  const tick = async (): Promise<void> => {
    if (stopped || (opts.alive && !opts.alive()) || Date.now() - started > opts.maxMs) return stop();
    try {
      if (await task()) return stop();
    } catch (error: unknown) {
      opts.onError?.(error);
    }
    if (!stopped) timer = setTimeout(tick, opts.everyMs);
  };
  timer = setTimeout(tick, opts.everyMs);
  return stop;
}

/** Ask the model something on the person's behalf, as if they had typed it. */
/** ChatGPT's own widget API. Only the part used here. */
interface OpenAiWidgetApi {
  sendFollowUpMessage?: (args: { prompt: string }) => Promise<void>;
}

export async function askModel(text: string): Promise<void> {
  // ChatGPT accepts the MCP Apps ui/message request but posts nothing; its own API does.
  const openai = (window as unknown as { openai?: OpenAiWidgetApi }).openai;
  if (openai?.sendFollowUpMessage) {
    await openai.sendFollowUpMessage({ prompt: text });
    return;
  }
  await app.sendMessage({ role: "user", content: [{ type: "text", text }] });
}
