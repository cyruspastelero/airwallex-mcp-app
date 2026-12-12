/** Small pieces shared by the payments tabs. */
import { statusLabel } from "../../shared/format";
import { errorMessage } from "../../ui/bridge";
import { busy, errorBox, h } from "../../ui/dom";

const GOOD = ["SUCCEEDED", "SETTLED", "ACCEPTED", "WON", "REVERSED"];
const BAD = ["FAILED", "LOST", "CANCELLED", "EXPIRED"];

export function chip(status: string): HTMLElement {
  const tone = GOOD.includes(status) ? "ok" : BAD.includes(status) ? "bad" : "wait";
  return h("span", { class: `pay-chip ${tone}` }, statusLabel(status));
}

export const when = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

/** Run an action from a button: busy label, then `done`, or an error line under the button. */
export async function perform(
  button: HTMLButtonElement,
  busyText: string,
  slot: HTMLElement,
  task: () => Promise<void>,
): Promise<void> {
  busy(button, busyText);
  slot.replaceChildren();
  try {
    await task();
  } catch (error: unknown) {
    slot.replaceChildren(errorBox(errorMessage(error)));
    busy(button, null);
  }
}

export function button(label: string, onClick: () => void, quiet = true): HTMLButtonElement {
  const el = h("button", { type: "button", class: quiet ? "btn quiet" : "btn" }, label);
  el.addEventListener("click", onClick);
  return el;
}

export function selectOf(
  label: string,
  options: readonly { code: string; label: string }[],
): HTMLSelectElement {
  return h("select", { "aria-label": label }, ...options.map((o) => h("option", { value: o.code }, o.label)));
}
