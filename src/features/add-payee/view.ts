import { callTool, errorMessage, tellModel } from "../../ui/bridge";
import { busy, errorBox, h, mount, outcome, title } from "../../ui/dom";
import type { View } from "../../ui/view";
import { describeCheck } from "./check";
import {
  ADD_PAYEE_VIEW,
  type AddPayeePayload,
  type CreatedPayeeDto,
  type EntityType,
  type Option,
  type PayeeConditions,
  type PayeeFormDto,
  type TransferMethod,
  type VerifyDto,
} from "./types";
import { type Drawn, drawField, showProblems, valuesOf } from "./view-fields";
import "./view.css";

const select = (name: string, options: Option[], value: string): HTMLSelectElement =>
  h(
    "select",
    { name, "aria-label": name },
    ...options.map((o) => h("option", { value: o.value, selected: o.value === value }, o.label)),
  );

function render(root: HTMLElement, { prefill }: AddPayeePayload): void {
  const conditions: PayeeConditions = {
    entity_type: prefill.conditions.entity_type ?? "COMPANY",
    bank_country_code: prefill.conditions.bank_country_code ?? "US",
    account_currency: prefill.conditions.account_currency ?? "USD",
    transfer_method: prefill.conditions.transfer_method ?? "LOCAL",
  };
  const typed: Record<string, string> = { ...prefill.values };
  let drawn: Drawn[] = [];
  let validated = false;

  const controls = h("div", { class: "pair" });
  const fieldsBox = h("div", { class: "fields" });
  const status = h("div", { class: "payee-status", role: "status" });
  const problem = h("div", {});
  const check = h("button", { type: "button", class: "btn quiet" }, "Check account");
  const validate = h("button", { type: "button", class: "btn quiet" }, "Validate");
  const save = h("button", { type: "button", class: "btn", disabled: true }, "Save payee");
  const hint = h("p", { class: "hint" }, "Validate first. Nothing is saved until you choose Save payee.");

  const remember = (): void => {
    for (const d of drawn) typed[d.field.key] = d.input.value;
  };
  const touched = (): void => {
    validated = false;
    save.disabled = true;
    hint.hidden = false;
    status.replaceChildren();
  };
  const submitArgs = () => ({ conditions: { ...conditions }, values: valuesOf(drawn) });

  const drawControls = (form: PayeeFormDto): void => {
    const entity = h(
      "div",
      { class: "toggle", role: "radiogroup", "aria-label": "Account holder" },
      ...(["COMPANY", "PERSONAL"] as EntityType[]).map((v) => {
        const input = h("input", {
          type: "radio",
          name: "entity",
          value: v,
          checked: conditions.entity_type === v,
        });
        input.addEventListener("change", () => change(() => (conditions.entity_type = v)));
        return h("label", {}, input, h("span", {}, v === "COMPANY" ? "Company" : "Person"));
      }),
    );
    const country = select("Bank country", form.countries, conditions.bank_country_code);
    const currency = select("Currency", form.currencies, conditions.account_currency);
    const method = select(
      "Transfer method",
      [
        { label: "Local bank transfer", value: "LOCAL" },
        { label: "SWIFT (international)", value: "SWIFT" },
      ],
      conditions.transfer_method,
    );
    country.addEventListener("change", () =>
      change(() => {
        conditions.bank_country_code = country.value;
        conditions.local_clearing_system = undefined;
      }),
    );
    currency.addEventListener("change", () =>
      change(() => {
        conditions.account_currency = currency.value;
      }),
    );
    method.addEventListener("change", () =>
      change(() => {
        conditions.transfer_method = method.value as TransferMethod;
        conditions.local_clearing_system = undefined;
      }),
    );
    const parts: HTMLElement[] = [
      entity,
      h("label", {}, "Bank country", country),
      h("label", {}, "Currency", currency),
      h("label", {}, "Transfer method", method),
    ];
    if (form.clearing_systems.length > 1) {
      const clearing = select(
        "Clearing system",
        form.clearing_systems,
        form.clearing ?? form.clearing_systems[0]?.value ?? "",
      );
      clearing.addEventListener("change", () =>
        change(() => {
          conditions.local_clearing_system = clearing.value;
        }),
      );
      parts.push(h("label", {}, "Clearing system", clearing));
    }
    controls.replaceChildren(...parts);
  };

  async function change(update: () => void): Promise<void> {
    remember();
    update();
    await load();
  }

  async function load(): Promise<void> {
    touched();
    problem.replaceChildren();
    fieldsBox.replaceChildren(
      h("p", { class: "hint", role: "status" }, "Loading the form for this country…"),
    );
    try {
      const { form } = await callTool<{ form: PayeeFormDto }>("payee_form", { conditions });
      drawControls(form);
      const next = form.fields.map((f) => drawField(f, typed[f.key] ?? "", touched));
      drawn = next.map((n) => n.drawn);
      fieldsBox.replaceChildren(...next.filter((n) => !n.drawn.field.fixed).map((n) => n.node));
    } catch (error: unknown) {
      fieldsBox.replaceChildren(errorBox(errorMessage(error)));
    }
  }

  async function ask(button: HTMLButtonElement, doing: string, task: () => Promise<void>): Promise<void> {
    problem.replaceChildren();
    if (!showProblems(drawn))
      return void problem.replaceChildren(errorBox("Fix the fields marked above first."));
    busy(button, doing);
    try {
      await task();
    } catch (error: unknown) {
      problem.replaceChildren(errorBox(errorMessage(error)));
    } finally {
      busy(button, null);
      if (button === save) save.disabled = !validated;
    }
  }

  check.addEventListener("click", () =>
    ask(check, "Checking…", async () => {
      const { check: result } = await callTool<{ check: VerifyDto }>("payee_check", submitArgs());
      const { text, tone } = describeCheck(result);
      status.replaceChildren(h("p", { class: `payee-note ${tone}` }, text));
    }),
  );
  validate.addEventListener("click", () =>
    ask(validate, "Validating…", async () => {
      await callTool("payee_validate", submitArgs());
      validated = true;
      save.disabled = false;
      hint.hidden = true;
      status.replaceChildren(
        h(
          "p",
          { class: "payee-note ok" },
          "Valid: Airwallex accepts these details. Nothing has been saved yet.",
        ),
      );
    }),
  );
  let requestId = crypto.randomUUID();
  save.addEventListener("click", () =>
    ask(save, "Saving…", async () => {
      const { payee } = await callTool<{ payee: CreatedPayeeDto }>("payee_create", {
        request_id: requestId,
        ...submitArgs(),
      }).catch((error: unknown) => {
        requestId = crypto.randomUUID(); // a corrected resubmit is a new request, not a replay
        throw error;
      });
      mount(
        root,
        title("Add a payee"),
        outcome(`Saved ${payee.name}`, `Payee ${payee.id} · ${payee.country} · ${payee.currency}`),
        h("p", { class: "hint" }, "It now appears in the payout and bulk payout widgets."),
      );
      tellModel(
        `The user saved payee "${payee.name}" (${payee.country}, ${payee.currency}) in the Airwallex sandbox.`,
      );
    }),
  );

  mount(
    root,
    title("Add a payee"),
    controls,
    fieldsBox,
    status,
    problem,
    h("div", { class: "actions" }, check, validate, save),
    hint,
  );
  void load();
}

export const addPayeeView: View<AddPayeePayload> = { id: ADD_PAYEE_VIEW, render };
