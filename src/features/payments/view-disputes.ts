/** The Disputes tab: accept, challenge, and the sandbox-only simulation buttons. */
import { callTool, tellModel } from "../../ui/bridge";
import { errorBox, h, money } from "../../ui/dom";
import { canRespondToDispute, isFinalDispute } from "./map";
import { CHALLENGE_REASONS, type DisputeDto, PRODUCT_TYPES } from "./types";
import { button, chip, perform, selectOf, when } from "./view-parts";

type Replace = (dispute: DisputeDto) => void;

async function run(tool: string, args: Record<string, unknown>): Promise<DisputeDto> {
  return (await callTool<{ dispute: DisputeDto }>(tool, args)).dispute;
}

function acceptPanel(d: DisputeDto, replace: Replace): HTMLElement {
  const slot = h("div", {});
  let requestId = crypto.randomUUID();
  const confirm = h("div", { class: "pay-inline", hidden: true });
  const yes = button(
    "Yes, accept dispute",
    () =>
      perform(yes, "Accepting…", slot, async () => {
        const next = await run("payments_dispute_accept", { request_id: requestId, dispute_id: d.id }).catch(
          (error: unknown) => {
            requestId = crypto.randomUUID();
            throw error;
          },
        );
        tellModel(`The user accepted dispute ${d.id}; it is now ${next.status}.`);
        replace(next);
      }),
    false,
  );
  confirm.append(
    h("p", {}, `Accept this ${money(d.amount, d.currency)} dispute? The customer keeps the money.`),
    h(
      "div",
      { class: "actions" },
      yes,
      button("Keep it open", () => (confirm.hidden = true)),
    ),
  );
  const open = button("Accept dispute", () => (confirm.hidden = false));
  return h("div", {}, open, confirm, slot);
}

function challengePanel(d: DisputeDto, replace: Replace): HTMLElement {
  const slot = h("div", {});
  let requestId = crypto.randomUUID();
  const note = h("textarea", {
    rows: 3,
    maxlength: 500,
    "aria-label": "Evidence note",
    placeholder: "What shows the payment was valid?",
  });
  const reason = selectOf("Why you are challenging", CHALLENGE_REASONS);
  const product = selectOf("What was sold", PRODUCT_TYPES);
  const form = h("div", { class: "pay-inline", hidden: true });
  const send = button(
    "Send challenge",
    () => {
      if (note.value.trim().length < 3)
        return void slot.replaceChildren(errorBox("Write a short evidence note first."));
      return perform(send, "Sending…", slot, async () => {
        const next = await run("payments_dispute_challenge", {
          request_id: requestId,
          dispute_id: d.id,
          note: note.value.trim(),
          reason: reason.value,
          product_type: product.value,
        }).catch((error: unknown) => {
          requestId = crypto.randomUUID();
          throw error;
        });
        tellModel(`The user challenged dispute ${d.id}; it is now ${next.status}.`);
        replace(next);
      });
    },
    false,
  );
  form.append(
    h("label", {}, "Why you are challenging", reason),
    h("label", {}, "What was sold", product),
    h("label", {}, "Evidence note", note),
    h(
      "p",
      { class: "hint" },
      "Airwallex also needs an evidence file attached to a challenge. Files can't be uploaded from this widget yet, so the sandbox may refuse it.",
    ),
    h("div", { class: "actions" }, send),
  );
  const open = button("Challenge dispute", () => (form.hidden = !form.hidden));
  return h("div", {}, open, form, slot);
}

function sandboxPanel(d: DisputeDto, replace: Replace): HTMLElement {
  const slot = h("div", {});
  const act = (
    label: string,
    tool: string,
    args: Record<string, unknown>,
    busyText: string,
    sentence: string,
    yes: string,
  ) => {
    const confirm = h("div", { class: "pay-inline", hidden: true });
    const sure = button(
      yes,
      () =>
        perform(sure, busyText, slot, async () => {
          const next = await run(tool, { dispute_id: d.id, ...args });
          tellModel(`In the sandbox, dispute ${d.id} moved to ${next.status}.`);
          replace(next);
        }),
      false,
    );
    confirm.append(
      h("p", {}, sentence),
      h(
        "div",
        { class: "actions" },
        sure,
        button("Cancel", () => (confirm.hidden = true)),
      ),
    );
    return h(
      "div",
      {},
      button(label, () => (confirm.hidden = false)),
      confirm,
    );
  };
  return h(
    "div",
    { class: "pay-sandbox" },
    act(
      "Sandbox: bank rejects challenge",
      "payments_sim_escalate",
      {},
      "Escalating…",
      "The bank will reject the challenge and this can't be undone.",
      "Yes, escalate",
    ),
    act(
      "Sandbox: decide for merchant",
      "payments_sim_resolve",
      { in_favor_of: "MERCHANT" },
      "Deciding…",
      "The dispute will be decided for you and this can't be undone.",
      "Yes, decide for merchant",
    ),
    act(
      "Sandbox: decide for customer",
      "payments_sim_resolve",
      { in_favor_of: "CUSTOMER" },
      "Deciding…",
      "The dispute will be decided for the customer and this can't be undone.",
      "Yes, decide for customer",
    ),
    slot,
  );
}

function row(d: DisputeDto, replace: Replace): HTMLElement {
  const parts: HTMLElement[] = [];
  if (canRespondToDispute(d.status))
    parts.push(h("div", { class: "actions" }, acceptPanel(d, replace), challengePanel(d, replace)));
  if (!isFinalDispute(d.status)) parts.push(sandboxPanel(d, replace));
  return h(
    "li",
    { class: "pay-row static" },
    h(
      "div",
      { class: "pay-main" },
      h("strong", {}, money(d.amount, d.currency)),
      h("span", { class: "hint" }, `${d.reason || "Dispute"}${d.customer ? `, ${d.customer}` : ""}`),
      h(
        "span",
        { class: "hint" },
        `${d.stage.replaceAll("_", " ").toLowerCase()}${d.due_at ? `, due ${when(d.due_at)}` : ""}`,
      ),
    ),
    chip(d.status),
    ...parts,
  );
}

export async function renderDisputes(body: HTMLElement): Promise<void> {
  body.replaceChildren(h("p", { class: "hint", role: "status" }, "Loading disputes…"));
  let disputes: DisputeDto[];
  try {
    ({ disputes } = await callTool<{ disputes: DisputeDto[] }>("payments_disputes", {}));
  } catch (error: unknown) {
    return body.replaceChildren(errorBox(error instanceof Error ? error.message : "Could not load disputes"));
  }
  const draw = (): void => {
    const replace: Replace = (next) => {
      disputes = disputes.map((x) => (x.id === next.id ? next : x));
      draw();
    };
    body.replaceChildren(
      disputes.length
        ? h("ul", { class: "pay-list" }, ...disputes.map((d) => row(d, replace)))
        : h(
            "p",
            { class: "hint" },
            "No disputes yet. Open a succeeded payment to raise a sandbox test dispute.",
          ),
    );
  };
  draw();
}
