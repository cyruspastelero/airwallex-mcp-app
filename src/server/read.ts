/**
 * Read raw Airwallex responses field by field.
 *
 * Bodies arrive as `unknown`; a missing or renamed field becomes an empty
 * value instead of a crash, and raw objects never reach the widget or model.
 */
export type Raw = Record<string, unknown>;

export const obj = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});
export const str = (v: unknown): string => (typeof v === "string" ? v : "");
export const num = (v: unknown): number => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : 0;
};
export const items = (v: unknown): Raw[] => {
  const list = obj(v).items;
  return Array.isArray(list) ? list.map(obj) : [];
};
