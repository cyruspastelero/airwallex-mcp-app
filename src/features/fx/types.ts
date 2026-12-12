export const FX_VIEW = "fx";

export interface FxPrefill {
  sell_currency?: string;
  buy_currency?: string;
  sell_amount?: number;
}

export interface FxPayload {
  view: typeof FX_VIEW;
  prefill: FxPrefill;
}

export interface QuoteDto {
  quote_id: string;
  sell_currency: string;
  buy_currency: string;
  sell_amount: number;
  buy_amount: number;
  client_rate: number;
  valid_to_at: string;
}

export interface ConversionDto {
  conversion_id: string;
  short_reference_id: string;
  status: string;
  sell_amount: number;
  sell_currency: string;
  buy_amount: number;
  buy_currency: string;
  client_rate: number;
}

export interface RecentConversionDto extends ConversionDto {
  created_at: string;
}
