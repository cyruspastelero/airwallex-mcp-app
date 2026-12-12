/** A URL shown with Copy and Open buttons. Shared by the invoice and subscription widgets. */
import { app } from "../../ui/bridge";
import { h } from "../../ui/dom";

/** Clipboard API first, then the older copy command on the selected field. */
async function copyText(text: string, field: HTMLInputElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    field.focus();
    field.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}

export function linkRow(label: string, url: string, openLabel: string): HTMLElement {
  const field = h("input", { class: "url", type: "text", readonly: true, value: url, "aria-label": label });
  const copy = h("button", { type: "button", class: "btn quiet" }, "Copy link");
  const open = h("button", { type: "button", class: "btn quiet" }, openLabel);
  const note = h("p", { class: "hint", role: "status" });
  field.addEventListener("focus", () => field.select());

  copy.addEventListener("click", async () => {
    note.textContent = "";
    if (await copyText(url, field)) {
      copy.textContent = "Copied";
      setTimeout(() => {
        copy.textContent = "Copy link";
      }, 2000);
      return;
    }
    field.focus();
    field.select();
    note.textContent = `Link selected. Press ${/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘C" : "Ctrl+C"} to copy it.`;
  });
  open.addEventListener("click", () => {
    app.openLink({ url }).catch(() => {
      note.textContent = "This app didn't open the link. Copy it instead.";
    });
  });
  return h("div", { class: "linkrow" }, h("div", { class: "linkbar" }, field, copy, open), note);
}
