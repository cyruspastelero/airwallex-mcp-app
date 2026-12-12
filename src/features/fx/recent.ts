import { num, obj, str } from "../../server/read";
import type { RecentConversionDto } from "./types";

export function toRecentConversion(raw: unknown): RecentConversionDto {
  const c = obj(raw);
  return {
    conversion_id: str(c.conversion_id) || str(c.id),
    short_reference_id: str(c.short_reference_id),
    status: str(c.status),
    sell_amount: num(c.sell_amount),
    sell_currency: str(c.sell_currency),
    buy_amount: num(c.buy_amount),
    buy_currency: str(c.buy_currency),
    client_rate: num(c.client_rate),
    created_at: str(c.created_at),
  };
}
