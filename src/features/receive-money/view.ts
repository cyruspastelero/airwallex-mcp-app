import { statusLabel } from "../../shared/format";
import { callTool, errorMessage } from "../../ui/bridge";
import { busy, errorBox, h, money, mount, title } from "../../ui/dom";
import type { View } from "../../ui/view";
import { detailRows } from "./rows";
import {
  type DepositDto,
  type GlobalAccountDto,
  type IncomingTransactionDto,
  RECEIVE_VIEW,
  type ReceivePayload,
  type ReceivingOverviewDto,
} from "./types";
import { linkedSection, simulateSection } from "./view-topup";
import "./view.css";

/** Clipboard access can be blocked inside a host's iframe; fall back to a selection copy. */
async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // Blocked by the host's permissions policy; try the older route below.
  }
  const area = h("textarea", { style: "position:fixed;opacity:0" });
  area.value = text;
  document.body.append(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  if (!ok) throw new Error("Copy is blocked here. Select the text and copy it.");
}

function copyButton(label: string, value: string): HTMLButtonElement {
  const button = h(
    "button",
    { type: "button", class: "btn quiet recv-copy", "aria-label": `Copy ${label}` },
    "Copy",
  );
  button.addEventListener("click", async () => {
    try {
      await copyText(value);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Select and copy";
    }
    setTimeout(() => {
      button.textContent = "Copy";
    }, 1500);
  });
  return button;
}

function detailList(account: GlobalAccountDto, currency: string): HTMLElement {
  const rows = detailRows(account, currency);
  return h(
    "ul",
    { class: "recv-details", "aria-label": "Bank details" },
    ...rows.map((r) =>
      h(
        "li",
        {},
        h("span", { class: "what" }, h("span", {}, r.label), h("span", {}, r.value)),
        copyButton(r.label, r.value),
      ),
    ),
  );
}

const when = (iso: string): string => (iso ? new Date(iso).toLocaleDateString() : "");

function moneyRow(name: string, amount: number, currency: string, status: string, at: string): HTMLElement {
  return h(
    "li",
    {},
    h("span", {}, h("strong", {}, name), h("span", { class: "hint" }, when(at))),
    h("span", { class: "num" }, `+${money(amount, currency)}`),
    h("span", { class: `recv-chip${status === "SETTLED" ? " ok" : ""}` }, statusLabel(status || "unknown")),
  );
}

const emptyRow = (text: string): HTMLElement => h("li", { class: "hint" }, text);

export function renderReceive(
  root: HTMLElement,
  data: ReceivePayload | ReceivingOverviewDto,
  wanted = "",
): void {
  const { accounts, linked, deposits } = data;
  const problem = h("div", {});
  const refresh = h("button", { type: "button", class: "btn link" }, "Refresh");
  refresh.addEventListener("click", async () => {
    busy(refresh, "Refreshing…");
    try {
      renderReceive(root, await callTool<ReceivingOverviewDto>("refresh_receiving_accounts", {}), wanted);
    } catch (error: unknown) {
      busy(refresh, null);
      problem.replaceChildren(errorBox(`Couldn't refresh. ${errorMessage(error)}`));
    }
  });
  const reload = (): void => refresh.click();

  if (accounts.length === 0) {
    mount(
      root,
      title("Receive money", refresh),
      h("p", { class: "hint" }, "No global accounts yet. Open one in Airwallex to get local bank details."),
      linkedSection(linked, reload),
      problem,
    );
    return;
  }

  const accountPick = h(
    "select",
    { "aria-label": "Global account" },
    ...accounts.map((a, i) => h("option", { value: String(i) }, a.nickname)),
  );
  const currencyPick = h("select", { "aria-label": "Currency" });
  const details = h("div", {});
  const incoming = h("ul", { class: "recv-rows" });
  const simulate = h("div", {});
  let account = accounts[0] as GlobalAccountDto;

  const drawDetails = (): void => {
    const code = currencyPick.value;
    const note =
      account.status !== "ACTIVE"
        ? h(
            "p",
            { class: "hint recv-note" },
            `Status: ${statusLabel(account.status)}. Some details can be missing until the account is active.`,
          )
        : null;
    details.replaceChildren(...[detailList(account, code), note].filter((n): n is HTMLElement => n !== null));
  };

  const loadIncoming = async (): Promise<void> => {
    incoming.replaceChildren(emptyRow("Loading…"));
    try {
      const { transactions } = await callTool<{ transactions: IncomingTransactionDto[] }>(
        "list_global_account_transactions",
        { global_account_id: account.id },
      );
      incoming.replaceChildren(
        ...(transactions.length
          ? transactions.map((t) =>
              moneyRow(t.payer || "Incoming transfer", t.amount, t.currency, t.status, t.at),
            )
          : [emptyRow("No incoming transfers yet.")]),
      );
    } catch (error: unknown) {
      incoming.replaceChildren(errorBox(errorMessage(error)));
    }
  };

  const pickAccount = (): void => {
    account = accounts[Number(accountPick.value)] ?? account;
    const options = account.currencies.length ? account.currencies : [""];
    const start = options.includes(wanted)
      ? wanted
      : (account.routing.find((r) => r.method === "LOCAL")?.currency ?? options[0] ?? "");
    currencyPick.replaceChildren(
      ...options.map((c) => h("option", { value: c, selected: c === start }, c ? `${c}` : "Any currency")),
    );
    simulate.replaceChildren(simulateSection(account.id, reload));
    drawDetails();
    void loadIncoming();
  };
  accountPick.addEventListener("change", pickAccount);
  currencyPick.addEventListener("change", drawDetails);

  mount(
    root,
    title("Receive money", refresh),
    h(
      "div",
      { class: "recv-picks" },
      h("label", {}, "Account", accountPick),
      h("label", {}, "Currency", currencyPick),
    ),
    details,
    simulate,
    h("h2", { class: "sub" }, "Recent incoming transfers"),
    incoming,
    h("h2", { class: "sub" }, "Recent deposits"),
    h(
      "ul",
      { class: "recv-rows" },
      ...(deposits.length
        ? deposits.map((d: DepositDto) =>
            moneyRow(d.type ? statusLabel(d.type) : "Deposit", d.amount, d.currency, d.status, d.at),
          )
        : [emptyRow("No deposits yet.")]),
    ),
    linkedSection(linked, reload),
    problem,
  );
  pickAccount();
}

export const receiveMoneyView: View<ReceivePayload> = {
  id: RECEIVE_VIEW,
  render: (root, payload) => renderReceive(root, payload, payload.currency),
};
