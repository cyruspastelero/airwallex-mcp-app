import { actionTool, type Feature, result, widgetOnlyResult, widgetTool } from "../../server/kit";
import { log } from "../../server/log";
import { items, num, obj, str } from "../../server/read";
import { toCardLimits } from "./limits";
import { pickCard } from "./pick";
import {
  CardIdInput,
  CreateCardInput,
  FreezeInput,
  PurchaseInput,
  RefundInput,
  ShowCardInput,
  TransactionIdInput,
  UpdateLimitsInput,
} from "./schema";
import { txnState } from "./txn";
import {
  CARD_VIEW,
  type CardDto,
  type CardPayload,
  type CardSecretsDto,
  type CardTransactionDto,
} from "./types";

const USABLE = ["ACTIVE", "INACTIVE", "PENDING"];

export function toCard(raw: unknown): CardDto {
  const c = obj(raw);
  const limits = obj(obj(c.authorization_controls).transaction_limits);
  const first = obj(Array.isArray(limits.limits) ? limits.limits[0] : undefined);
  return {
    id: str(c.card_id),
    nickname: str(c.nick_name) || "Virtual card",
    // The API masks the number already; keep only the last four either way.
    last4: str(c.card_number).slice(-4),
    brand: str(c.brand) || "VISA",
    status: str(c.card_status),
    limit: num(first.amount),
    limit_currency: str(limits.currency) || "USD",
    cardholder_name: "",
    cardholder_status: "",
  };
}

/** Name and status of the cardholder, or blanks: the card works without them. */
export function toCardholderLine(raw: unknown): { name: string; status: string } {
  const h = obj(raw);
  const name = obj(obj(h.individual).name);
  const full =
    str(name.name_on_card) || [str(name.first_name), str(name.last_name)].filter(Boolean).join(" ");
  return { name: full, status: str(h.status) };
}

export function toCardTransaction(raw: unknown): CardTransactionDto {
  const t = obj(raw);
  const merchant = str(obj(t.merchant).name).replace(/_+$/, "").trim();
  const result = str(t.status) || str(t.process_result);
  return {
    id: str(t.transaction_id) || str(t.card_transaction_id),
    merchant: merchant || "Card purchase",
    amount: Math.abs(num(t.billing_amount) || num(t.transaction_amount)),
    currency: str(t.billing_currency) || str(t.transaction_currency),
    approved: result !== "DECLINED" && result !== "FAILED",
    failure_reason: str(t.failure_reason),
    at: str(t.transaction_date) || str(t.transacted_at),
    state: txnState(str(t.transaction_type), str(t.status)),
  };
}

export const virtualCard: Feature = {
  name: "virtual-card",
  register(server, { airwallex }) {
    const withCardholder = async (card: CardDto, cardholderId: string): Promise<CardDto> => {
      if (!cardholderId) return card;
      try {
        const line = toCardholderLine(await airwallex.get(`/api/v1/issuing/cardholders/${cardholderId}`));
        return { ...card, cardholder_name: line.name, cardholder_status: line.status };
      } catch (error: unknown) {
        // The cardholder line is extra; the card itself still shows.
        log.warn("Loading the cardholder line failed", {
          message: error instanceof Error ? error.message : "Unexpected error",
        });
        return card;
      }
    };

    const getCard = async (id: string): Promise<CardDto> => {
      const raw = await airwallex.get(`/api/v1/issuing/cards/${id}`);
      return withCardholder(toCard(raw), str(obj(raw).cardholder_id));
    };

    widgetTool(server, {
      name: "show_virtual_card",
      title: "Show a virtual card",
      operation: "Loading the card",
      description:
        "Show an Airwallex sandbox virtual card: freeze or unfreeze it, see recent purchases, simulate a purchase, and let the user reveal the card number. The card number and CVV are shown only to the user, never to you.",
      input: ShowCardInput,
      async run({ nickname }) {
        const rawCards = items(await airwallex.get("/api/v1/issuing/cards?page_size=50"));
        const cards = rawCards.map(toCard).filter((c) => USABLE.includes(c.status));
        const picked = pickCard(cards, nickname);
        const holderId = str(rawCards.find((c) => str(c.card_id) === picked?.id)?.cardholder_id);
        const card = picked ? await withCardholder(picked, holderId) : null;
        const text = card
          ? `Showing "${card.nickname}" ending ${card.last4} (${card.status}). You never see its full number or CVV; reply in one short sentence.`
          : "No virtual card yet. The widget offers to create one; reply in one short sentence.";
        return widgetOnlyResult(text, { view: CARD_VIEW, card } satisfies CardPayload);
      },
    });

    actionTool(server, {
      name: "create_virtual_card",
      operation: "Creating the card",
      description: "Issue a new virtual card with a per-purchase limit.",
      input: CreateCardInput,
      async run({ nickname, limit, request_id }) {
        const holder = items(await airwallex.get("/api/v1/issuing/cardholders?page_size=10"))[0];
        if (!holder) throw new Error("Create a cardholder in the sandbox first");
        const created = obj(
          await airwallex.post("/api/v1/issuing/cards/create", {
            request_id,
            cardholder_id: str(holder.cardholder_id),
            created_by: "Airwallex MCP Apps",
            form_factor: "VIRTUAL",
            is_personalized: false,
            nick_name: nickname,
            program: { purpose: "COMMERCIAL" },
            authorization_controls: {
              allowed_transaction_count: "MULTIPLE",
              transaction_limits: {
                currency: "USD",
                limits: [{ amount: limit, interval: "PER_TRANSACTION" }],
              },
            },
          }),
        );
        const card = await getCard(str(created.card_id));
        return result(`Created card ending ${card.last4}`, { card });
      },
    });

    // App-only, and the values never go in the text part: the widget shows them to the person only.
    actionTool(server, {
      name: "reveal_card_details",
      operation: "Revealing the card details",
      description: "Return the card number, CVV and expiry for the widget to show to the user.",
      input: CardIdInput,
      async run({ card_id }) {
        const d = obj(await airwallex.get(`/api/v1/issuing/cards/${card_id}/details`));
        const secrets: CardSecretsDto = {
          number: str(d.card_number),
          cvv: str(d.cvv),
          expiry: `${String(num(d.expiry_month)).padStart(2, "0")}/${String(num(d.expiry_year)).slice(-2)}`,
          name_on_card: str(d.name_on_card),
        };
        // Widget-only channel as well as an app-only tool: if a host ever forwarded this result to
        // the model, structuredContent would go with it, _meta would not. Fails closed if _meta is dropped.
        return widgetOnlyResult("Card details shown to the user.", { secrets });
      },
    });

    actionTool(server, {
      name: "set_card_frozen",
      operation: "Updating the card",
      description: "Freeze (INACTIVE) or unfreeze (ACTIVE) a card.",
      input: FreezeInput,
      async run({ card_id, frozen }) {
        await airwallex.post(`/api/v1/issuing/cards/${card_id}/update`, {
          card_status: frozen ? "INACTIVE" : "ACTIVE",
        });
        const card = await getCard(card_id);
        return result(`Card ending ${card.last4} is ${card.status}`, { card });
      },
    });

    actionTool(server, {
      name: "list_card_transactions",
      operation: "Loading card purchases",
      description: "Recent purchases on a card.",
      input: CardIdInput,
      async run({ card_id }) {
        const transactions = items(
          await airwallex.get(`/api/v1/issuing/transactions?card_id=${card_id}&page_size=10`),
        )
          .map(toCardTransaction)
          // The API lists oldest first; people expect the latest purchase on top.
          .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
        return result(`${transactions.length} purchases`, { transactions });
      },
    });

    // Sandbox only: a merchant charges the card, approved or declined by the card's own rules.
    actionTool(server, {
      name: "simulate_card_purchase",
      operation: "Simulating a purchase",
      description: "Sandbox simulation: charge the card at a demo merchant.",
      input: PurchaseInput,
      async run({ card_id, merchant, amount, hold }) {
        const raw = await airwallex.post("/api/v1/simulation/issuing/create", {
          card_id,
          transaction_amount: amount,
          transaction_currency: "USD",
          merchant_info: merchant,
          single_phase: !hold,
        });
        const transaction = { ...toCardTransaction(raw), merchant };
        const verb =
          transaction.state === "pending"
            ? "authorized, on hold"
            : transaction.approved
              ? "approved"
              : "declined";
        return result(`${merchant} ${verb}`, { transaction });
      },
    });

    actionTool(server, {
      name: "get_card_limits",
      operation: "Loading card limits",
      description: "Total and remaining spending limits of a card, per interval.",
      input: CardIdInput,
      async run({ card_id }) {
        const limits = toCardLimits(await airwallex.get(`/api/v1/issuing/cards/${card_id}/limits`));
        return result("Card limits loaded", { limits });
      },
    });

    actionTool(server, {
      name: "update_card_limits",
      operation: "Updating card limits",
      description: "Replace a card's spending limits (per purchase, day, week or month).",
      input: UpdateLimitsInput,
      async run({ card_id, currency, limits }) {
        await airwallex.post(`/api/v1/issuing/cards/${card_id}/update`, {
          authorization_controls: { transaction_limits: { currency, limits } },
        });
        const fresh = toCardLimits(await airwallex.get(`/api/v1/issuing/cards/${card_id}/limits`));
        return result("Card limits updated", { limits: fresh, card: await getCard(card_id) });
      },
    });

    // Sandbox simulations on a purchase. The simulation paths take the transaction id.
    actionTool(server, {
      name: "simulate_capture_card_transaction",
      operation: "Capturing the purchase",
      description: "Sandbox simulation: capture a pending authorization in full.",
      input: TransactionIdInput,
      async run({ transaction_id, merchant }) {
        const raw = await airwallex.post(
          `/api/v1/simulation/issuing/${transaction_id}/capture`,
          merchant ? { merchant_info: merchant } : {},
        );
        return result("Purchase captured", { transaction: toCardTransaction(raw) });
      },
    });

    actionTool(server, {
      name: "simulate_reverse_card_transaction",
      operation: "Reversing the authorization",
      description: "Sandbox simulation: reverse a pending authorization in full.",
      input: TransactionIdInput,
      async run({ transaction_id }) {
        const raw = await airwallex.post(`/api/v1/simulation/issuing/${transaction_id}/reverse`, {});
        return result("Authorization reversed", { transaction: toCardTransaction(raw) });
      },
    });

    actionTool(server, {
      name: "simulate_refund_card_transaction",
      operation: "Refunding the purchase",
      description: "Sandbox simulation: refund a captured purchase.",
      input: RefundInput,
      async run({ card_id, transaction_id, amount, currency, merchant }) {
        const raw = await airwallex.post("/api/v1/simulation/issuing/refund", {
          card_id,
          transaction_id,
          transaction_amount: amount,
          transaction_currency: currency,
          ...(merchant ? { merchant_info: merchant } : {}),
        });
        return result("Purchase refunded", { transaction: toCardTransaction(raw) });
      },
    });
  },
};
