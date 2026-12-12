/** Saved recipients ("beneficiaries"), shared by the payout and invoice-guard features. */

import type { RecipientRecord } from "../features/invoice-guard/check";
import type { BeneficiaryDto } from "../features/payout/types";
import type { AirwallexClient } from "./airwallex";
import { items, obj, type Raw, str } from "./read";

function displayName(item: Raw): string {
  const b = obj(item.beneficiary);
  const bank = obj(b.bank_details);
  const person = [str(b.first_name), str(b.last_name)].filter(Boolean).join(" ");
  return (
    str(item.nickname) || str(b.company_name) || person || str(bank.account_name) || "Unnamed beneficiary"
  );
}

/** Full records, bank identifiers included. Server-side only: never send these to the widget. */
export async function listRecipients(airwallex: AirwallexClient): Promise<RecipientRecord[]> {
  const raw = await airwallex.get("/api/v1/beneficiaries?page_size=100");
  return items(raw).map((item) => {
    const bank = obj(obj(item.beneficiary).bank_details);
    const methods = Array.isArray(item.transfer_methods) ? item.transfer_methods : [];
    return {
      id: str(item.id) || str(item.beneficiary_id),
      name: displayName(item),
      currency: str(bank.account_currency),
      country: str(bank.bank_country_code),
      methods: methods.map(str).filter(Boolean),
      bank_name: str(bank.bank_name),
      iban: str(bank.iban),
      account_number: str(bank.account_number),
    };
  });
}

/** What the payout picker needs: no account numbers. */
export function toBeneficiaryDto(r: RecipientRecord): BeneficiaryDto {
  return { id: r.id, name: r.name, currency: r.currency, country: r.country, methods: r.methods };
}
