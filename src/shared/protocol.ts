/** Conventions shared by the server and the widget. No dependencies. */

/** `_meta` key for data only the widget sees (hosts don't pass `_meta` to the model). */
export const WIDGET_DATA_KEY = "airwallex/widget";

interface ToolResultLike {
  structuredContent?: unknown;
  _meta?: unknown;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** The data a tool result carries for the widget: structuredContent, else the widget-only `_meta` entry. */
export function toolData(result: ToolResultLike): Record<string, unknown> | undefined {
  if (isRecord(result.structuredContent)) return result.structuredContent;
  const data = isRecord(result._meta) ? result._meta[WIDGET_DATA_KEY] : undefined;
  return isRecord(data) ? data : undefined;
}
