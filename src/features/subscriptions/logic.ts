/** Labels for prices and coupons. Pure, shared by the server mapping and the widget. */

/** "month", "2 weeks"; empty for a one-off price. */
export function intervalLabel(period: number, unit: string): string {
  const u = unit.toLowerCase();
  if (!u || period < 1) return "";
  return period === 1 ? u : `${period} ${u}s`;
}

export function discountLabel(model: string, percentage: number, amount: number, currency: string): string {
  if (model === "PERCENTAGE") return `${percentage}% off`;
  return `${amount.toFixed(2)} ${currency} off`;
}

export function durationLabel(type: string, period: number, unit: string): string {
  if (type === "ONCE") return "First charge only";
  if (type === "INDEFINITELY") return "Every charge";
  const u = unit.toLowerCase();
  return period > 0 && u ? `${period} ${u}${period === 1 ? "" : "s"}` : "Limited time";
}

/** Body for the coupon's `duration` field when the type is CUSTOM; undefined otherwise. */
export function couponDuration(type: string, months: number | undefined) {
  return type === "CUSTOM" && months ? { period: months, period_unit: "MONTH" } : undefined;
}
