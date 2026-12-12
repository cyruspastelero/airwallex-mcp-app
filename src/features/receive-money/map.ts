import { items, num, obj, str } from "../../server/read";
import type {
  DepositDto,
  GlobalAccountDto,
  IncomingTransactionDto,
  LinkedAccountDto,
  RoutingCodeDto,
  RoutingDto,
} from "./types";

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const toCodes = (v: unknown): RoutingCodeDto[] =>
  list(v)
    .map(obj)
    .map((c) => ({ type: str(c.type), value: str(c.value) }))
    .filter((c) => c.type !== "" && c.value !== "");

/** The API sends "-" while an account is still being set up. */
const realValue = (v: unknown): string => {
  const s = str(v).trim();
  return s === "-" ? "" : s;
};

export function toGlobalAccount(raw: unknown): GlobalAccountDto {
  const a = obj(raw);
  const inst = obj(a.institution);
  const features = list(a.supported_features)
    .map(obj)
    .filter((f) => str(f.type) === "" || str(f.type) === "DEPOSIT");
  const routing: RoutingDto[] = features.map((f) => ({
    currency: str(f.currency),
    method: str(f.transfer_method),
    clearing: str(f.local_clearing_system),
    codes: toCodes(f.routing_codes),
  }));
  // Older account shape: one routing value on the account itself.
  const legacy: RoutingCodeDto[] = [
    { type: str(a.account_routing_type), value: str(a.account_routing_value) },
    { type: "branch_code", value: str(a.branch_code) },
  ].filter((c) => c.type !== "" && c.value !== "");
  const currencies = [...new Set([str(a.currency), ...routing.map((r) => r.currency)].filter(Boolean))];
  return {
    id: str(a.id),
    name: str(a.account_name),
    nickname: str(a.nick_name) || str(a.account_name) || "Global account",
    status: str(a.status),
    country: str(a.country_code),
    bank_name: str(inst.name) || str(a.institution_name),
    bank_address: [str(inst.address), str(inst.city), str(inst.zip_code)].filter(Boolean).join(", "),
    swift: str(a.swift_code),
    account_number: realValue(a.account_number),
    iban: realValue(a.iban),
    codes: legacy,
    routing,
    currencies,
  };
}

export function toIncomingTransaction(raw: unknown): IncomingTransactionDto {
  const t = obj(raw);
  return {
    id: str(t.id),
    amount: num(t.amount),
    currency: str(t.currency),
    status: str(t.status),
    payer: str(t.payer_name),
    at: str(t.create_time) || str(t.created_at),
  };
}

export function toDeposit(raw: unknown): DepositDto {
  const d = obj(raw);
  return {
    id: str(d.deposit_id) || str(d.id),
    amount: num(d.amount),
    currency: str(d.currency),
    status: str(d.status),
    type: str(d.type) || str(d.deposit_type),
    at: str(d.created_at) || str(d.create_time),
  };
}

/** Linked accounts keep their bank details under a region key such as `us_bank`. */
export function toLinkedAccount(raw: unknown): LinkedAccountDto {
  const l = obj(raw);
  const bankKey = Object.keys(l).find((k) => k.endsWith("_bank") && typeof l[k] === "object" && l[k]);
  const bank = obj(bankKey ? l[bankKey] : undefined);
  const caps = obj(l.capabilities);
  return {
    id: str(l.id),
    name: str(bank.account_name) || "Linked bank account",
    last4: str(bank.account_number).slice(-4),
    type: str(l.type),
    status: str(l.status),
    currencies: list(l.supported_currencies).map(str).filter(Boolean),
    can_debit: caps.direct_debit_deposit !== false,
  };
}

export const mapAll = <T>(raw: unknown, fn: (v: unknown) => T): T[] => items(raw).map(fn);
