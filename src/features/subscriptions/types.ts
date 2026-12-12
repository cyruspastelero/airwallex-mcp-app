export const PLANS_VIEW = "plans";

/** Billing intervals the product form offers. ONE_OFF has no recurrence. */
export const INTERVALS = ["ONE_OFF", "DAY", "WEEK", "MONTH", "YEAR"] as const;
export type Interval = (typeof INTERVALS)[number];

export interface CustomerOption {
  id: string;
  name: string;
  email: string;
}

export interface PriceDto {
  id: string;
  product_id: string;
  currency: string;
  /** Per-unit or flat amount; 0 for tiered prices. */
  amount: number;
  /** "month", "2 weeks", or "" for a one-off price. */
  interval: string;
  recurring: boolean;
  billing_type: string;
  pricing_model: string;
  active: boolean;
}

export interface ProductDto {
  id: string;
  name: string;
  description: string;
  active: boolean;
  prices: PriceDto[];
}

export interface CouponDto {
  id: string;
  name: string;
  /** "10% off" or "5.00 USD off". */
  discount: string;
  duration: string;
  active: boolean;
  times_redeemed: number;
}

export interface MeterDto {
  id: string;
  name: string;
  event_name: string;
  aggregation: string;
  archived: boolean;
}

export interface SubscriptionDto {
  id: string;
  customer_id: string;
  customer_name: string;
  status: string;
  currency: string;
  next_billing_at: string;
  collection_method: string;
}

export interface SubscriptionItemDto {
  id: string;
  name: string;
  quantity: number;
  amount: number;
  currency: string;
  interval: string;
}

export interface CheckoutDto {
  id: string;
  url: string;
  expires_at: string;
}

export interface PlansPayload {
  view: typeof PLANS_VIEW;
  products: ProductDto[];
  coupons: CouponDto[];
  meters: MeterDto[];
  subscriptions: SubscriptionDto[];
  customers: CustomerOption[];
}
