import { actionTool, type Feature, result, widgetOnlyResult, widgetTool } from "../../server/kit";
import { items, obj, str } from "../../server/read";
import { toBillingCustomer } from "../invoice-builder/map";
import { couponDuration } from "./logic";
import { toCheckout, toCoupon, toMeter, toProducts, toSubscription, toSubscriptionItem } from "./map";
import {
  CreateCouponInput,
  CreateProductPriceInput,
  ProductId,
  ShowPlansInput,
  StartSubscriptionInput,
  SubscriptionIdInput,
} from "./schema";
import { PLANS_VIEW, type PlansPayload } from "./types";

/** Where hosted checkout sends the customer afterwards. A sandbox placeholder; no page is served there. */
const SUCCESS_URL = "https://example.com/billing/success";

export const subscriptions: Feature = {
  name: "subscriptions",
  register(server, { airwallex }) {
    widgetTool(server, {
      name: "show_plans",
      title: "Show plans and subscriptions",
      operation: "Loading plans",
      description:
        "Show the sandbox's billing products with their prices, coupons, meters and subscriptions in one widget. The user creates products, coupons and checkouts there.",
      input: ShowPlansInput,
      async run() {
        const [products, prices, coupons, meters, subs, customers] = await Promise.all([
          airwallex.get("/api/v1/products?page_size=100"),
          airwallex.get("/api/v1/prices?page_size=100"),
          airwallex.get("/api/v1/coupons?page_size=100"),
          airwallex.get("/api/v1/meters?page_size=100"),
          airwallex.get("/api/v1/subscriptions?page_size=50"),
          airwallex.get("/api/v1/billing_customers?page_size=100"),
        ]);
        const options = items(customers).map(toBillingCustomer);
        const payload: PlansPayload = {
          view: PLANS_VIEW,
          products: toProducts(products, prices),
          coupons: items(coupons).map(toCoupon),
          meters: items(meters).map(toMeter),
          subscriptions: items(subs).map((s) => toSubscription(s, options)),
          customers: options,
        };
        return widgetOnlyResult(
          "The plans view is open: reply in one short sentence and do not list products, prices or coupons yourself. The user creates things in the widget.",
          payload as unknown as Record<string, unknown>,
        );
      },
    });

    actionTool(server, {
      name: "create_product_with_price",
      operation: "Creating the product and price",
      description: "Create a billing product and one price for it.",
      input: CreateProductPriceInput,
      async run({ request_id, name, description, currency, amount, interval }) {
        const product = obj(
          await airwallex.post("/api/v1/products/create", {
            request_id,
            name,
            ...(description ? { description } : {}),
          }),
        );
        const parsedId = ProductId.safeParse(str(product.id));
        if (!parsedId.success)
          throw new Error("Creating the product failed: Airwallex returned an unexpected product id");
        const productId = parsedId.data;
        let price: unknown;
        try {
          price = await airwallex.post("/api/v1/prices/create", {
            request_id: `${request_id}-price`,
            product_id: productId,
            currency,
            pricing_model: "PER_UNIT",
            unit_amount: amount,
            ...(interval === "ONE_OFF" ? {} : { recurring: { period: 1, period_unit: interval } }),
          });
        } catch (error: unknown) {
          const why = error instanceof Error ? error.message : "Unexpected error";
          throw new Error(`The product ${productId} was created but its price was not. ${why}`);
        }
        const [created] = toProducts({ items: [product] }, { items: [price] });
        return result(`Created ${name}`, { product: created });
      },
    });

    actionTool(server, {
      name: "create_coupon",
      operation: "Creating the coupon",
      description: "Create a percent-off or fixed-amount coupon.",
      input: CreateCouponInput,
      async run(a) {
        const duration = couponDuration(a.duration_type, a.duration_months);
        const raw = await airwallex.post("/api/v1/coupons/create", {
          request_id: a.request_id,
          name: a.name,
          discount_model: a.discount_model,
          duration_type: a.duration_type,
          ...(a.discount_model === "PERCENTAGE"
            ? { percentage_off: a.percentage_off }
            : { amount_off: a.amount_off, currency: a.currency }),
          ...(duration ? { duration } : {}),
        });
        return result(`Created coupon ${a.name}`, { coupon: toCoupon(raw) });
      },
    });

    actionTool(server, {
      name: "start_subscription",
      operation: "Creating the subscription checkout",
      description:
        "Create a hosted checkout in SUBSCRIPTION mode for a customer and a recurring price, with an optional coupon.",
      input: StartSubscriptionInput,
      async run({ request_id, price_id, customer_id, coupon_id, quantity }) {
        const raw = await airwallex.post("/api/v1/billing_checkouts/create", {
          request_id,
          mode: "SUBSCRIPTION",
          billing_customer_id: customer_id,
          success_url: SUCCESS_URL,
          line_items: [{ price_id, quantity }],
          subscription_data: {},
          ...(coupon_id ? { discounts: [{ type: "COUPON", coupon: { id: coupon_id } }] } : {}),
        });
        const checkout = toCheckout(raw);
        if (!checkout.url) throw new Error("Airwallex returned no checkout link");
        return result("Created the subscription checkout", { checkout });
      },
    });

    actionTool(server, {
      name: "list_subscription_items",
      operation: "Loading the subscription items",
      description: "List the items of one subscription.",
      input: SubscriptionIdInput,
      async run({ subscription_id }) {
        const raw = await airwallex.get(`/api/v1/subscriptions/${subscription_id}/items?page_size=50`);
        const lines = items(raw).map(toSubscriptionItem);
        return result(`${lines.length} items`, { items: lines });
      },
    });
  },
};
