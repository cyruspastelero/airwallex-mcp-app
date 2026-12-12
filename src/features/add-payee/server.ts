import { actionTool, type Feature, result, widgetOnlyResult, widgetTool } from "../../server/kit";
import { obj, str } from "../../server/read";
import { beneficiaryBody, verifyBody } from "./build";
import { toForm } from "./form";
import { CheckInput, FormInput, SaveInput, ShowAddPayeeInput } from "./schema";
import {
  ADD_PAYEE_VIEW,
  type AddPayeePayload,
  type CreatedPayeeDto,
  SHOW_ADD_PAYEE_TOOL,
  type VerifyDto,
} from "./types";

const SCHEMA_PATH = "/api/v1/beneficiary_form_schemas/generate";

export const addPayee: Feature = {
  name: "add-payee",
  register(server, { airwallex }) {
    widgetTool(server, {
      name: SHOW_ADD_PAYEE_TOOL,
      title: "Add a payee",
      operation: "Opening the payee form",
      description:
        "Open a form to add a payee (beneficiary) to the Airwallex sandbox, pre-filled with what the user said: name, country, currency, LOCAL or SWIFT, entity type, and bank details. Fields come from Airwallex's own schema for that country and currency. This tool never saves anything: the user checks, validates and saves in the widget.",
      input: ShowAddPayeeInput,
      async run(input) {
        const { name, iban, account_number, routing_number, swift_code, ...conditions } = input;
        const values: Record<string, string> = {};
        if (name) values.account_name = name;
        if (iban) values.iban = iban;
        if (account_number) values.account_number = account_number;
        if (routing_number) values.account_routing_value1 = routing_number;
        if (swift_code) values.swift_code = swift_code;
        const where = [name, conditions.bank_country_code, conditions.account_currency]
          .filter(Boolean)
          .join(", ");
        // Bank details go to the widget only; the text names the payee, country and currency at most.
        return widgetOnlyResult(
          `The add-payee form is open${where ? ` for ${where}` : ""}: reply in one short sentence and do not list the fields yourself. The user checks, validates and saves in the widget.`,
          { view: ADD_PAYEE_VIEW, prefill: { conditions, values } } satisfies AddPayeePayload,
        );
      },
    });

    const generate = (c: Record<string, unknown>) => airwallex.post(SCHEMA_PATH, c);

    actionTool(server, {
      name: "payee_form",
      operation: "Loading the payee form",
      description: "Widget only: the form fields Airwallex needs for this country, currency and method.",
      input: FormInput,
      async run({ conditions }) {
        const base = await generate({ ...conditions, local_clearing_system: undefined });
        const form = toForm(base);
        const clearing = conditions.local_clearing_system ?? form.clearing_systems[0]?.value;
        if (!clearing) return result("Loaded the payee form.", { form });
        const withClearing = await generate({ ...conditions, local_clearing_system: clearing });
        return result("Loaded the payee form.", { form: { ...toForm(base, withClearing), clearing } });
      },
    });

    actionTool(server, {
      name: "payee_check",
      operation: "Checking the bank account",
      description: "Widget only: ask Airwallex whether the bank account exists.",
      input: CheckInput,
      async run({ conditions, values }) {
        const raw = obj(
          await airwallex.post("/api/v1/beneficiaries/verify_account", verifyBody(conditions, values)),
        );
        const details = obj(raw.details);
        const check: VerifyDto = {
          code: str(raw.code),
          message: str(raw.message),
          name_match: str(details.account_name_match_result),
          resolved_account_name: str(details.resolved_account_name),
        };
        return result(`Account check: ${check.code}.`, { check });
      },
    });

    actionTool(server, {
      name: "payee_validate",
      operation: "Validating the payee",
      description: "Widget only: dry run. Airwallex checks the payee without creating it.",
      input: CheckInput,
      async run({ conditions, values }) {
        await airwallex.post("/api/v1/beneficiaries/validate", beneficiaryBody(conditions, values));
        return result("The payee details are valid.", { valid: true });
      },
    });

    actionTool(server, {
      name: "payee_create",
      operation: "Saving the payee",
      description: "Widget only: create the payee.",
      input: SaveInput,
      async run({ request_id, conditions, values }) {
        const raw = obj(
          await airwallex.post("/api/v1/beneficiaries/create", {
            request_id,
            ...beneficiaryBody(conditions, values),
          }),
        );
        const bank = obj(obj(raw.beneficiary).bank_details);
        const payee: CreatedPayeeDto = {
          id: str(raw.id),
          name: str(raw.nickname) || str(bank.account_name),
          country: str(bank.bank_country_code),
          currency: str(bank.account_currency),
          method: conditions.transfer_method,
        };
        return result(`Saved payee ${payee.name}.`, { payee });
      },
    });
  },
};
