import { items, num, obj, str } from "../../server/read";
import { httpsUrl } from "../https-url";
import { discountLabel, durationLabel, intervalLabel } from "./logic";
import type {
  CheckoutDto,
  CouponDto,
  CustomerOption,
  MeterDto,
  PriceDto,
  ProductDto,
  SubscriptionDto,
  SubscriptionItemDto,
} from "./types";

export function toPrice(raw: unknown): PriceDto {
  const p = obj(raw);
  const recurring = obj(p.recurring);
  const interval = intervalLabel(num(recurring.period), str(recurring.period_unit));
  return {
    id: str(p.id),
    product_id: str(p.product_id),
    currency: str(p.currency),
    amount: num(p.unit_amount) || num(p.flat_amount),
    interval,
    recurring: interval !== "",
    billing_type: str(p.billing_type),
    pricing_model: str(p.pricing_model),
    active: p.active !== false,
  };
}

export function toProducts(rawProducts: unknown, rawPrices: unknown): ProductDto[] {
  const prices = items(rawPrices).map(toPrice);
  return items(rawProducts).map((raw) => {
    const p = obj(raw);
    const id = str(p.id);
    return {
      id,
      name: str(p.name),
      description: str(p.description),
      active: p.active !== false,
      prices: prices.filter((x) => x.product_id === id),
    };
  });
}

export function toCoupon(raw: unknown): CouponDto {
  const c = obj(raw);
  const duration = obj(c.duration);
  return {
    id: str(c.id),
    name: str(c.name),
    discount: discountLabel(str(c.discount_model), num(c.percentage_off), num(c.amount_off), str(c.currency)),
    duration: durationLabel(str(c.duration_type), num(duration.period), str(duration.period_unit)),
    active: c.active !== false,
    times_redeemed: num(c.times_redeemed),
  };
}

export function toMeter(raw: unknown): MeterDto {
  const m = obj(raw);
  return {
    id: str(m.id),
    name: str(m.name),
    event_name: str(m.event_name),
    aggregation: str(m.aggregation_method),
    archived: m.archived === true,
  };
}

export function toSubscription(raw: unknown, customers: CustomerOption[]): SubscriptionDto {
  const s = obj(raw);
  const customerId = str(s.billing_customer_id);
  return {
    id: str(s.id),
    customer_id: customerId,
    customer_name: customers.find((c) => c.id === customerId)?.name ?? "",
    status: str(s.status),
    currency: str(s.currency),
    next_billing_at: str(s.next_billing_at),
    collection_method: str(s.collection_method),
  };
}

export function toSubscriptionItem(raw: unknown): SubscriptionItemDto {
  const i = obj(raw);
  const price = toPrice(i.price);
  return {
    id: str(i.id),
    name: str(obj(obj(i.price).product).name) || price.id,
    quantity: num(i.quantity) || 1,
    amount: price.amount,
    currency: price.currency,
    interval: price.interval,
  };
}

export function toCheckout(raw: unknown): CheckoutDto {
  const c = obj(raw);
  return { id: str(c.id), url: httpsUrl(str(c.url)), expires_at: str(c.expires_at) };
}
