#!/usr/bin/env node
/**
 * Create the demo supplier that demo/invoice-*.txt imitate, in YOUR sandbox.
 *
 *   npm run seed
 *
 * Reads AIRWALLEX_CLIENT_ID and AIRWALLEX_API_KEY from .dev.vars (or the
 * environment). Sandbox only. Safe to run twice: it skips the recipient if a
 * recipient with the same name already exists.
 */
import { existsSync, readFileSync } from "node:fs";

const SANDBOX = "https://api.sandbox.airwallex.com";

// Public example IBAN (Commerzbank, used in IBAN documentation): not a real account.
const DEMO_RECIPIENT = {
  nickname: "Nordlicht Studio GmbH",
  transfer_methods: ["LOCAL"],
  beneficiary: {
    type: "BANK_ACCOUNT",
    entity_type: "COMPANY",
    company_name: "Nordlicht Studio GmbH",
    address: { country_code: "DE", city: "Berlin", postcode: "10115", street_address: "Invalidenstrasse 12" },
    // Leave local_clearing_system out: the sandbox rejects "SEPA" for DE/EUR.
    bank_details: {
      account_currency: "EUR",
      account_name: "Nordlicht Studio GmbH",
      bank_country_code: "DE",
      iban: "DE89370400440532013000",
    },
  },
};

function readDevVars() {
  if (!existsSync(".dev.vars")) return {};
  const pairs = readFileSync(".dev.vars", "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]);
  return Object.fromEntries(pairs);
}

const vars = { ...readDevVars(), ...process.env };
const clientId = vars.AIRWALLEX_CLIENT_ID;
const apiKey = vars.AIRWALLEX_API_KEY;
if (!clientId || !apiKey) {
  console.error("Set AIRWALLEX_CLIENT_ID and AIRWALLEX_API_KEY in .dev.vars first (see .dev.vars.example).");
  process.exit(1);
}

async function call(method, path, token, body) {
  const res = await fetch(`${SANDBOX}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} failed (${res.status}): ${json.message ?? "no message"}`);
  return json;
}

const login = await fetch(`${SANDBOX}/api/v1/authentication/login`, {
  method: "POST",
  headers: { "x-client-id": clientId, "x-api-key": apiKey },
});
if (!login.ok) {
  console.error(
    `Sandbox login failed (${login.status}). Check the client ID and API key are for the sandbox.`,
  );
  process.exit(1);
}
const { token } = await login.json();

const existing = await call("GET", "/api/v1/beneficiaries?page_size=100", token);
if ((existing.items ?? []).some((item) => item.nickname === DEMO_RECIPIENT.nickname)) {
  console.log(`"${DEMO_RECIPIENT.nickname}" already exists. Nothing to do.`);
} else {
  const created = await call("POST", "/api/v1/beneficiaries/create", token, DEMO_RECIPIENT);
  console.log(
    `Created "${DEMO_RECIPIENT.nickname}" (${created.id ?? created.beneficiary_id}), IBAN ending 3000.`,
  );
}
console.log('Try it: paste demo/invoice-changed-bank.txt into the chat and say "pay this".');
