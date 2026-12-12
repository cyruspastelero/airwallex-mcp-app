import { statusLabel } from "../../shared/format";
import { callTool, errorMessage, tellModel } from "../../ui/bridge";
import { busy, errorBox, field, h, money, mount, title } from "../../ui/dom";
import type { View } from "../../ui/view";
import {
  CARD_VIEW,
  type CardDto,
  type CardPayload,
  type CardSecretsDto,
  type CardTransactionDto,
  DEMO_MERCHANTS,
  MAX_CARD_LIMIT,
} from "./types";
import { limitsPanel } from "./view-limits";
import { purchaseRow } from "./view-purchase-row";
import "./view.css";

const REVEAL_FOR_S = 30;
const groups = (n: string): string => n.replace(/(\d{4})(?=\d)/g, "$1 ");

/** The card itself. Secrets, when given, replace the masked number for a short while. */
function plastic(card: CardDto, secrets: CardSecretsDto | null): HTMLElement {
  return h(
    "div",
    {
      class: `plastic${card.status === "INACTIVE" ? " frozen" : ""}`,
      role: "img",
      "aria-label": `${card.nickname} card ending ${card.last4}`,
    },
    h(
      "div",
      { class: "row" },
      h("span", { class: "nick" }, card.nickname),
      h("span", { class: "brand" }, card.brand),
    ),
    h("div", { class: "pan num" }, secrets ? groups(secrets.number) : `•••• •••• •••• ${card.last4}`),
    h(
      "div",
      { class: "row small" },
      h("span", {}, secrets ? secrets.name_on_card : "Virtual card"),
      h("span", { class: "num" }, secrets ? `${secrets.expiry}   CVV ${secrets.cvv}` : "••/••   CVV •••"),
    ),
    card.status === "INACTIVE" ? h("span", { class: "frozen-tag" }, "Frozen") : null,
  );
}

export function renderCard(root: HTMLElement, initial: CardDto): void {
  let card = initial;
  let secrets: CardSecretsDto | null = null;
  let hideTimer: ReturnType<typeof setInterval> | undefined;
  const face = h("div", {});
  const holder = h("p", { class: "hint holder" });
  const limitsHost = h("div", {});
  const drawLimits = (): void =>
    limitsHost.replaceChildren(
      limitsPanel(card, (updated) => {
        card = updated;
        draw();
      }),
    );
  const row = (t: CardTransactionDto): HTMLElement => {
    const li = purchaseRow(t, card, (next) => {
      li.replaceWith(row(next));
      drawLimits();
    });
    return li;
  };
  const reveal = h("button", { type: "button", class: "btn quiet" }, "Show details");
  const freeze = h("button", { type: "button", class: "btn quiet" }, "");
  const note = h("p", { class: "hint", role: "status" });
  const problem = h("div", {});
  const list = h("ul", { class: "purchases" });
  const merchant = h(
    "select",
    { name: "merchant", "aria-label": "Merchant" },
    ...DEMO_MERCHANTS.map((m) => h("option", { value: m }, m)),
  );
  const hold = h("input", { name: "hold", type: "checkbox" });
  const charge = h("button", { type: "submit", class: "btn" }, "Charge card");
  const buy = h(
    "form",
    { class: "buy" },
    merchant,
    h("input", {
      name: "amount",
      type: "number",
      min: "0.01",
      max: MAX_CARD_LIMIT,
      step: "0.01",
      value: "42.50",
      required: true,
      "aria-label": "Amount in USD",
    }),
    h("label", { class: "hold-opt" }, hold, "Hold for capture"),
    charge,
  );

  const draw = (): void => {
    face.replaceChildren(plastic(card, secrets));
    holder.textContent = card.cardholder_name
      ? `Cardholder: ${card.cardholder_name}${card.cardholder_status ? ` (${statusLabel(card.cardholder_status)})` : ""}`
      : "";
    freeze.textContent = card.status === "INACTIVE" ? "Unfreeze" : "Freeze card";
    reveal.textContent = secrets ? "Hide details" : "Show details";
  };

  const hide = (): void => {
    clearInterval(hideTimer);
    secrets = null;
    note.textContent = "";
    draw();
  };

  const loadPurchases = async (): Promise<void> => {
    const { transactions } = await callTool<{ transactions: CardTransactionDto[] }>(
      "list_card_transactions",
      { card_id: card.id },
    );
    list.replaceChildren(
      ...(transactions.length ? transactions.map(row) : [h("li", { class: "hint" }, "No purchases yet.")]),
    );
  };

  reveal.addEventListener("click", async () => {
    if (secrets) return hide();
    busy(reveal, "Revealing…");
    try {
      secrets = (await callTool<{ secrets: CardSecretsDto }>("reveal_card_details", { card_id: card.id }))
        .secrets;
      let left = REVEAL_FOR_S;
      note.textContent = `Only you can see this. Hiding in ${left}s.`;
      hideTimer = setInterval(() => {
        left -= 1;
        if (left <= 0) hide();
        else note.textContent = `Only you can see this. Hiding in ${left}s.`;
      }, 1000);
    } catch (error: unknown) {
      problem.replaceChildren(errorBox(errorMessage(error)));
    } finally {
      busy(reveal, null);
      draw();
    }
  });

  freeze.addEventListener("click", async () => {
    const frozen = card.status !== "INACTIVE";
    busy(freeze, frozen ? "Freezing…" : "Unfreezing…");
    problem.replaceChildren();
    try {
      card = (await callTool<{ card: CardDto }>("set_card_frozen", { card_id: card.id, frozen })).card;
      tellModel(`The user ${frozen ? "froze" : "unfroze"} the card "${card.nickname}" ending ${card.last4}.`);
    } catch (error: unknown) {
      problem.replaceChildren(errorBox(errorMessage(error)));
    } finally {
      busy(freeze, null);
      draw();
    }
  });

  buy.addEventListener("submit", async (event) => {
    event.preventDefault();
    busy(charge, "Charging…");
    problem.replaceChildren();
    const at = field(buy, "merchant");
    const amount = Number(field(buy, "amount"));
    try {
      const { transaction } = await callTool<{ transaction: CardTransactionDto }>("simulate_card_purchase", {
        card_id: card.id,
        merchant: at,
        amount,
        hold: hold.checked,
      });
      // The transactions list lags a few seconds behind, so show this result straight away.
      list.querySelector("li.hint")?.remove();
      list.prepend(row({ ...transaction, at: transaction.at || new Date().toISOString() }));
      drawLimits();
      const outcome =
        transaction.state === "pending"
          ? "authorized and is on hold"
          : transaction.approved
            ? "approved"
            : "declined";
      tellModel(
        `A simulated ${money(amount, "USD")} purchase at ${at} was ${outcome} on card ending ${card.last4}.`,
      );
    } catch (error: unknown) {
      problem.replaceChildren(errorBox(errorMessage(error)));
    } finally {
      busy(charge, null);
    }
  });

  mount(
    root,
    title("Virtual card"),
    face,
    holder,
    h("div", { class: "actions" }, reveal, freeze),
    note,
    problem,
    limitsHost,
    h("h2", { class: "sub" }, "Try a purchase"),
    buy,
    h("h2", { class: "sub" }, "Recent purchases"),
    list,
  );
  draw();
  drawLimits();
  loadPurchases().catch((error: unknown) => problem.replaceChildren(errorBox(errorMessage(error))));
}

function renderCreate(root: HTMLElement): void {
  let requestId = crypto.randomUUID();
  const create = h("button", { type: "submit", class: "btn" }, "Create card");
  const problem = h("div", {});
  const form = h(
    "form",
    { class: "fields" },
    h(
      "label",
      {},
      "Name",
      h("input", { name: "nickname", required: true, maxlength: 40, value: "Team software" }),
    ),
    h(
      "label",
      {},
      "Limit per purchase (USD)",
      h("input", {
        name: "limit",
        type: "number",
        min: "1",
        max: MAX_CARD_LIMIT,
        step: "0.01",
        value: "500",
        required: true,
      }),
    ),
    h("div", { class: "actions" }, create),
    problem,
  );
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    busy(create, "Creating…");
    try {
      const { card } = await callTool<{ card: CardDto }>("create_virtual_card", {
        nickname: field(form, "nickname"),
        limit: Number(field(form, "limit")),
        request_id: requestId,
      });
      tellModel(`The user created a virtual card "${card.nickname}" ending ${card.last4}.`);
      renderCard(root, card);
    } catch (error: unknown) {
      requestId = crypto.randomUUID(); // a corrected resubmit is a new request, not a replay
      busy(create, null);
      problem.replaceChildren(errorBox(errorMessage(error)));
    }
  });
  mount(
    root,
    title("New virtual card"),
    h("p", { class: "hint" }, "No card yet. Create one for your team's software spend."),
    form,
  );
}

export const virtualCardView: View<CardPayload> = {
  id: CARD_VIEW,
  render: (root, payload) => (payload.card ? renderCard(root, payload.card) : renderCreate(root)),
};
