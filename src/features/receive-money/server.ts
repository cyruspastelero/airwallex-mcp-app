import type { AirwallexClient } from "../../server/airwallex";
import { actionTool, type Feature, result, widgetOnlyResult, widgetTool } from "../../server/kit";
import { obj, str } from "../../server/read";
import { mapAll, toDeposit, toGlobalAccount, toIncomingTransaction, toLinkedAccount } from "./map";
import { DirectDebitInput, GlobalAccountIdInput, ShowReceivingInput, SimulateDepositInput } from "./schema";
import { RECEIVE_VIEW, type ReceivePayload, type ReceivingOverviewDto } from "./types";

async function loadOverview(airwallex: AirwallexClient): Promise<ReceivingOverviewDto> {
  const [accounts, linked, deposits] = await Promise.all([
    airwallex.get("/api/v1/global_accounts?page_size=50"),
    airwallex.get("/api/v1/linked_accounts?page_size=50"),
    airwallex.get("/api/v1/deposits?page_num=0&page_size=10"),
  ]);
  return {
    accounts: mapAll(accounts, toGlobalAccount),
    linked: mapAll(linked, toLinkedAccount),
    deposits: mapAll(deposits, toDeposit),
  };
}

export const receiveMoney: Feature = {
  name: "receive-money",
  register(server, { airwallex }) {
    widgetTool(server, {
      name: "show_receiving_accounts",
      title: "Show receiving accounts",
      operation: "Loading receiving accounts",
      description:
        "Show the sandbox account's Global Accounts (local bank details to receive money, with copy buttons), incoming transfers, deposits and linked banks. Read-only. Pass a currency to open on the details for that currency.",
      input: ShowReceivingInput,
      async run({ currency }) {
        const overview = await loadOverview(airwallex);
        const payload: ReceivePayload = { view: RECEIVE_VIEW, currency: currency ?? "", ...overview };
        return widgetOnlyResult(
          `The receiving accounts widget is open with ${overview.accounts.length} global accounts, ${overview.linked.length} linked banks and ${overview.deposits.length} recent deposits. Reply in one short sentence and do not list bank details or tables yourself; the user can see and copy them in the widget.`,
          payload as unknown as Record<string, unknown>,
        );
      },
    });

    actionTool(server, {
      name: "refresh_receiving_accounts",
      operation: "Refreshing receiving accounts",
      description: "Reload global accounts, linked banks and deposits for the widget.",
      input: ShowReceivingInput,
      async run() {
        const overview = await loadOverview(airwallex);
        return widgetOnlyResult("Receiving accounts refreshed.", { ...overview });
      },
    });

    actionTool(server, {
      name: "list_global_account_transactions",
      operation: "Loading incoming transfers",
      description: "Recent incoming transfers for one global account.",
      input: GlobalAccountIdInput,
      async run({ global_account_id }) {
        const raw = await airwallex.get(
          `/api/v1/global_accounts/${global_account_id}/transactions?page_num=0&page_size=10`,
        );
        const transactions = mapAll(raw, toIncomingTransaction).sort(
          (a, b) => Date.parse(b.at) - Date.parse(a.at),
        );
        return result(`${transactions.length} incoming transfers`, { transactions });
      },
    });

    actionTool(server, {
      name: "create_direct_debit_deposit",
      operation: "Topping up from the linked bank",
      description: "Pull money from a verified linked bank account into the wallet by direct debit.",
      input: DirectDebitInput,
      async run({ funding_source_id, amount, currency, request_id }) {
        const raw = obj(
          await airwallex.post("/api/v1/deposits/create", {
            request_id,
            funding_source_id,
            amount,
            currency,
            deposit_type: "DIRECT_DEBIT",
          }),
        );
        const status = str(raw.status) || "PENDING";
        return result(`Top up ${status}`, { deposit: toDeposit(raw) });
      },
    });

    // Sandbox only. A simulated deposit is permanent, so the widget asks first.
    actionTool(server, {
      name: "simulate_incoming_transfer",
      operation: "Simulating an incoming transfer",
      description:
        "Sandbox simulation: add money to a global account as if a bank transfer arrived. Permanent.",
      input: SimulateDepositInput,
      async run({ global_account_id, amount }) {
        const raw = obj(
          await airwallex.post("/api/v1/simulation/deposit/create", {
            global_account_id,
            amount,
            payer_name: "Sandbox payer",
            reference: "Sandbox simulation",
            status: "SETTLED",
          }),
        );
        return result("Simulated transfer added", { deposit: toDeposit(raw) });
      },
    });
  },
};
