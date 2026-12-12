# Widget reference

Every widget, the tool the model calls to open it, the button-only tools behind it, and the
Airwallex endpoints they reach. There are 16 model tools and 65 tools in all.

**Model tool** means the model can call it; it's read-only and opens the widget pre-filled.
**Action tools** are app-only (`visibility: ["app"]`): only the widget calls them, from a button.
See [tools-and-safety.md](tools-and-safety.md) for why.

## Paying out

### Invoice Guard (`invoice-guard`)

Checks a pasted invoice's bank details against the saved recipient before anything is paid.

- **Model tool:** `review_invoice_payment` (input streams in while the model writes)
- **Action tools:** `create_transfer` (from Payout)
- **Airwallex:** `GET /api/v1/beneficiaries`, `POST /api/v1/transfers/create`

### Bulk payouts (`bulk-payouts`)

Turns a pasted list into a table matched to saved recipients, flags rows that need attention, and
pays the rows that are ready.

- **Model tool:** `review_bulk_payouts` (rows stream in)
- **Action tools:** `create_transfer` (from Payout)
- **Airwallex:** `GET /api/v1/beneficiaries`, `POST /api/v1/transfers/create`

### Payout (`payout`)

- **Model tool:** `show_transfer_form`
- **Action tools:** `list_beneficiaries`, `create_transfer`
- **Airwallex:** `GET /api/v1/beneficiaries`, `POST /api/v1/transfers/create`

### Transfer tracker (`transfer-tracker`)

- **Model tool:** `track_transfer`
- **Action tools:** `get_transfer`, `simulate_transfer_step`
- **Airwallex:** `GET /api/v1/transfers`, `GET /api/v1/transfers/{id}`,
  `POST /api/v1/simulation/transfers/{id}/transition`

### Add a payee (`add-payee`)

The form is built from Airwallex's schema for the chosen bank country, currency and method.

- **Model tool:** `show_add_payee`
- **Action tools:** `payee_form`, `payee_check`, `payee_validate`, `payee_create`
- **Airwallex:** `POST /api/v1/beneficiary_form_schemas/generate`,
  `POST /api/v1/beneficiaries/verify_account`, `POST /api/v1/beneficiaries/validate`,
  `POST /api/v1/beneficiaries/create`

## Money and FX

### Balances (`balances`)

- **Model tool:** `show_balances`
- **Action tools:** `refresh_balances`
- **Airwallex:** `GET /api/v1/account`, `GET /api/v1/balances/current`

### FX (`fx`)

- **Model tool:** `show_fx_quote`
- **Action tools:** `create_fx_quote`, `create_conversion`, `list_recent_conversions`
- **Airwallex:** `POST /api/v1/fx/quotes/create`, `POST /api/v1/fx/conversions/create`,
  `GET /api/v1/fx/conversions`

### Cash flow (`cash-flow`)

- **Model tool:** `show_cash_flow`
- **Action tools:** `load_cash_flow`
- **Airwallex:** `GET /api/v1/balances/history`

### Receive money (`receive-money`)

- **Model tool:** `show_receiving_accounts`
- **Action tools:** `refresh_receiving_accounts`, `list_global_account_transactions`,
  `create_direct_debit_deposit`, `simulate_incoming_transfer`
- **Airwallex:** `GET /api/v1/global_accounts`, `GET /api/v1/global_accounts/{id}/transactions`,
  `GET /api/v1/deposits`, `POST /api/v1/deposits/create`, `GET /api/v1/linked_accounts`,
  `POST /api/v1/simulation/deposit/create`

## Getting paid

### Payment link (`payment-link`)

- **Model tool:** `show_payment_link_form`
- **Action tools:** `create_payment_link`, `get_payment_link` (polled every 4 s until Paid)
- **Airwallex:** `POST /api/v1/pa/payment_links/create`, `GET /api/v1/pa/payment_links/{id}`

### Payments (`payments`)

- **Model tool:** `show_payments`
- **Action tools:** `payments_list`, `payments_customers`, `payments_refunds`,
  `payments_refund_create`, `payments_disputes`, `payments_dispute_accept`,
  `payments_dispute_challenge`, `payments_sim_dispute`, `payments_sim_escalate`,
  `payments_sim_resolve`
- **Airwallex:** `GET /api/v1/pa/payment_intents`, `GET /api/v1/pa/customers`,
  `GET /api/v1/pa/refunds`, `POST /api/v1/pa/refunds/create`, `GET /api/v1/pa/payment_disputes`,
  `POST /api/v1/pa/payment_disputes/{id}/accept|challenge`,
  `POST /api/v1/simulation/pa/payment_disputes/...`

### Invoice builder (`invoice-builder`)

- **Model tools:** `show_invoice_builder`, `show_invoices`
- **Action tools:** `create_billing_customer`, `create_draft_invoice`, `get_invoice`
- **Airwallex:** `GET|POST /api/v1/billing_customers`, `POST /api/v1/invoices/create`,
  `GET /api/v1/invoices`, `POST /api/v1/invoices/{id}/...` (finalize, mark paid, void),
  `GET /api/v1/billing_transactions`

### Plans (`subscriptions`)

- **Model tool:** `show_plans`
- **Action tools:** `create_product_with_price`, `create_coupon`, `start_subscription`,
  `list_subscription_items`
- **Airwallex:** `GET|POST /api/v1/products`, `/prices`, `/coupons`, `GET /api/v1/meters`,
  `GET /api/v1/subscriptions`, `POST /api/v1/billing_checkouts/create`

## Cards and spend

### Virtual card (`virtual-card`)

Card number and CVV come from a button-only tool straight to the widget. The model never gets them,
and they hide again after 30 seconds.

- **Model tool:** `show_virtual_card`
- **Action tools:** `create_virtual_card`, `reveal_card_details`, `set_card_frozen`,
  `get_card_limits`, `update_card_limits`, `list_card_transactions`, `simulate_card_purchase`,
  `simulate_capture_card_transaction`, `simulate_reverse_card_transaction`,
  `simulate_refund_card_transaction`
- **Airwallex:** `/api/v1/issuing/cards`, `/api/v1/issuing/cardholders`,
  `/api/v1/issuing/transactions`, `/api/v1/simulation/issuing/...`

### Spend (`spend`)

Read-only. A fresh sandbox has no bills or vendors, and the API can't create them.

- **Model tool:** `show_spend`
- **Airwallex:** `GET /api/v1/spend/bills`, `GET /api/v1/spend/vendors`,
  `GET /api/v1/spend/expenses`, `GET /api/v1/issuing/cards`

## Keeping this page true

`test/mcp.test.ts` (`shows_the_model_only_the_widget_openers`) pins the 16 model tools, and
`npm run smoke` checks the total. If you add a widget, add it here too.

## Sources

- [Airwallex API reference](https://www.airwallex.com/docs/api), with links per area in [references.md](references.md#airwallex-api)
