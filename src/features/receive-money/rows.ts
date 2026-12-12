import type { DetailRow, GlobalAccountDto, RoutingCodeDto, RoutingDto } from "./types";

const CODE_LABELS: Record<string, string> = {
  bank_code: "Bank code",
  branch_code: "Branch code",
  sort_code: "Sort code",
  bsb: "BSB",
  routing_number: "Routing number",
  aba: "ABA routing number",
  institution_number: "Institution number",
  transit_number: "Transit number",
  swift: "SWIFT code",
};

const labelFor = (type: string): string => {
  const known = CODE_LABELS[type.toLowerCase()];
  if (known) return known;
  const words = type.toLowerCase().replaceAll("_", " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The routing entry people should use for `currency`: local rails first, SWIFT as the fallback. */
export function routingFor(account: GlobalAccountDto, currency: string): RoutingDto | undefined {
  const forCurrency = account.routing.filter((r) => r.currency === currency);
  return forCurrency.find((r) => r.method === "LOCAL") ?? forCurrency[0];
}

/** Bank details to show and copy, in reading order. Empty values are left out. */
export function detailRows(account: GlobalAccountDto, currency: string): DetailRow[] {
  const route = routingFor(account, currency);
  const codes: RoutingCodeDto[] = [...account.codes, ...(route?.codes ?? [])].filter(
    (c) => c.type.toLowerCase() !== "swift",
  );
  const seen = new Set<string>();
  const unique = codes.filter((c) => {
    const key = `${c.type}:${c.value}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const swift = account.swift || route?.codes.find((c) => c.type.toLowerCase() === "swift")?.value || "";
  const rows: DetailRow[] = [
    { label: "Account name", value: account.name },
    { label: "Account number", value: account.account_number },
    { label: "IBAN", value: account.iban },
    ...unique.map((c) => ({ label: labelFor(c.type), value: c.value })),
    { label: "SWIFT code", value: swift },
    { label: "Bank name", value: account.bank_name },
    { label: "Bank address", value: account.bank_address },
    { label: "Country", value: account.country },
    { label: "Currency", value: currency },
    {
      label: "Method",
      value: route
        ? `${route.method === "LOCAL" ? "Local transfer" : "SWIFT"}${route.clearing ? ` (${route.clearing})` : ""}`
        : "",
    },
  ];
  return rows.filter((r) => r.value !== "");
}
