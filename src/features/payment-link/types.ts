export const PAYMENT_LINK_VIEW = "payment_link";

export interface PaymentLinkPrefill {
  title?: string;
  amount?: number;
  currency?: string;
}

export interface PaymentLinkPayload {
  view: typeof PAYMENT_LINK_VIEW;
  prefill: PaymentLinkPrefill;
}

export interface PaymentLinkDto {
  id: string;
  url: string;
  title: string;
  amount: number;
  currency: string;
  reusable: boolean;
}
