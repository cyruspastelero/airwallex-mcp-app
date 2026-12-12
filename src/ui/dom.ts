/** Tiny DOM helpers. Text always goes in via textContent, never innerHTML. */

type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | boolean | number | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    if (key === "class") el.className = String(value);
    else if (value === true) el.setAttribute(key, "");
    else el.setAttribute(key, String(value));
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    el.append(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return el;
}

export function mount(root: HTMLElement, ...children: Child[]): void {
  root.replaceChildren(...children.filter((c): c is Node | string => Boolean(c)));
}

export function money(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export function header(title: string, subtitle?: string): HTMLElement {
  return h(
    "header",
    { class: "head" },
    h("div", {}, h("h1", {}, title), subtitle ? h("p", { class: "muted" }, subtitle) : null),
    h("span", { class: "badge", title: "Calls go to the Airwallex sandbox only" }, "Sandbox"),
  );
}

export function errorBox(message: string): HTMLElement {
  return h("p", { class: "error", role: "alert" }, message);
}

/** Read a labelled form field as text. */
export function field(form: HTMLFormElement, name: string): string {
  const value = new FormData(form).get(name);
  return typeof value === "string" ? value.trim() : "";
}

export const CURRENCIES = ["USD", "EUR", "GBP", "AUD", "HKD", "SGD", "JPY", "CNY", "CAD", "NZD"];

export function currencySelect(name: string, selected = "USD", label = "Currency"): HTMLElement {
  const options = CURRENCIES.includes(selected) ? CURRENCIES : [selected, ...CURRENCIES];
  return h(
    "label",
    {},
    label,
    h(
      "select",
      { name, required: true },
      ...options.map((c) => h("option", { value: c, selected: c === selected }, c)),
    ),
  );
}
