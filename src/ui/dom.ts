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

export const CURRENCIES = ["USD", "EUR", "GBP", "AUD", "HKD", "SGD", "JPY", "CNY", "CAD", "NZD"];

const currencyNames = new Intl.DisplayNames(undefined, { type: "currency" });
export const currencyName = (code: string): string => {
  try {
    return currencyNames.of(code) ?? code;
  } catch {
    return code;
  }
};

/** Country flag for a currency, as a round chip. Falls back to letters where emoji flags don't render. */
export function flagEmoji(currency: string): string {
  const region = currency === "EUR" ? "EU" : currency.slice(0, 2);
  if (!/^[A-Z]{2}$/.test(region)) return "";
  return String.fromCodePoint(...[...region].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

export function flag(currency: string): HTMLElement {
  return h("span", { class: "flag", "aria-hidden": "true" }, flagEmoji(currency));
}

/** "$10,000,221.56" */
export function money(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** "10,000,221.56" with the currency's own number of decimals. */
export function figure(amount: number, currency: string): string {
  try {
    const digits = new Intl.NumberFormat(undefined, { style: "currency", currency }).resolvedOptions()
      .maximumFractionDigits;
    return new Intl.NumberFormat(undefined, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(amount);
  } catch {
    return amount.toFixed(2);
  }
}

/** Title line: heading on the left, quiet status on the right. */
export function title(text: string, ...aside: Child[]): HTMLElement {
  return h(
    "header",
    { class: "title" },
    h("h1", {}, text),
    h(
      "div",
      { class: "aside" },
      ...aside,
      h("span", { class: "env", title: "Calls go to the Airwallex sandbox only" }, "Sandbox"),
    ),
  );
}

export function errorBox(message: string): HTMLElement {
  return h("p", { class: "error", role: "alert" }, message);
}

export function outcome(headline: string, detail: string): HTMLElement {
  return h(
    "div",
    { class: "outcome", role: "status" },
    h("span", { class: "mark", "aria-hidden": "true" }, "✓"),
    h("strong", {}, headline),
    h("p", { class: "num" }, detail),
  );
}

/** Read a form field as trimmed text. */
export function field(form: HTMLFormElement, name: string): string {
  const value = new FormData(form).get(name);
  return typeof value === "string" ? value.trim() : "";
}

export function currencySelect(
  name: string,
  selected: string,
  label: string,
  className = "",
): HTMLSelectElement {
  const options = CURRENCIES.includes(selected) ? CURRENCIES : [selected, ...CURRENCIES];
  return h(
    "select",
    { name, required: true, class: className || undefined, "aria-label": label },
    ...options.map((c) => h("option", { value: c, selected: c === selected }, `${flagEmoji(c)} ${c}`)),
  );
}

/** One field for amount + currency, the way people say it ("120 USD"). */
export function moneyField(opts: {
  label: string;
  amountName: string;
  currencyName: string;
  amount?: number;
  currency: string;
  max?: number;
}): HTMLElement {
  return h(
    "label",
    {},
    opts.label,
    h(
      "span",
      { class: "money" },
      h("input", {
        name: opts.amountName,
        type: "number",
        inputmode: "decimal",
        min: "0.01",
        max: opts.max,
        step: "0.01",
        required: true,
        value: opts.amount ?? "",
        placeholder: "0.00",
      }),
      currencySelect(opts.currencyName, opts.currency, `${opts.label} currency`),
    ),
  );
}

/** Set a button to busy with a verb, and back. */
export function busy(button: HTMLButtonElement, text: string | null, idleText?: string): void {
  if (text) {
    button.dataset.idle = button.textContent ?? "";
    button.textContent = text;
    button.disabled = true;
  } else {
    button.textContent = idleText ?? button.dataset.idle ?? "";
    button.disabled = false;
  }
}

export function timeNow(): string {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date());
}
