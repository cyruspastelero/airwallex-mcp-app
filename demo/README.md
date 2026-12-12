# Demo invoices

Run `npm run seed` once. It adds the supplier these invoices imitate,
**Nordlicht Studio GmbH** (Commerzbank, IBAN ending 3000), to your sandbox.
Then paste an invoice into the chat and say "pay this".

- `invoice-changed-bank.txt`: the IBAN differs from the saved recipient. Invoice
  Guard blocks it and offers **Hold and ask supplier** or **Pay the account on file**.
- `invoice-clean.txt`: the IBAN matches, so the widget goes straight to review.

The IBANs are public example numbers, not real accounts.
