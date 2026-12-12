export const SPEND_VIEW = "spend";

export interface BillLineDto {
  description: string;
  quantity: string;
  total: number;
}

export interface BillDto {
  id: string;
  vendor: string;
  invoice_number: string;
  description: string;
  amount: number;
  currency: string;
  status: string;
  sync_status: string;
  issued_date: string;
  due_date: string;
  lines: BillLineDto[];
}

export interface ContactDto {
  name: string;
  email: string;
  phone: string;
}

export interface VendorDto {
  id: string;
  name: string;
  business_name: string;
  status: string;
  country: string;
  address: string;
  owner_email: string;
  contacts: ContactDto[];
}

export interface CardExpenseDto {
  id: string;
  merchant: string;
  amount: number;
  currency: string;
  card: string;
  date: string;
  status: string;
  description: string;
}

/** One tab's data. `error` is set when only that tab could not load. */
export interface SectionDto<T> {
  items: T[];
  error: string;
}

export interface SpendPayload {
  view: typeof SPEND_VIEW;
  bills: SectionDto<BillDto>;
  vendors: SectionDto<VendorDto>;
  expenses: SectionDto<CardExpenseDto>;
}
