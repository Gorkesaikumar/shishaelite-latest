export type InvoiceStatus =
  | "DRAFT"
  | "GENERATED"
  | "SENT"
  | "PARTIALLY_PAID"
  | "PAID"
  | "OVERDUE"
  | "CANCELLED";

export type InvoiceType =
  | "TAX_INVOICE"
  | "BILL_OF_SUPPLY"
  | "PROFORMA"
  | "CONSULTANCY"
  | "CREDIT_NOTE";

export type TaxTreatment = "EXCLUSIVE" | "INCLUSIVE" | "EXEMPT" | "ZERO_RATED";
export type SupplyType = "INTRA_STATE" | "INTER_STATE";
export type ConsultancyMethod = "FIXED" | "PERCENTAGE" | "PER_DAY" | "CUSTOM";
export type DiscountType = "FIXED" | "PERCENT";
export type PaymentMethod =
  | "BANK_TRANSFER"
  | "UPI"
  | "CHEQUE"
  | "CASH"
  | "CARD"
  | "OTHER";

export interface BusinessProfile {
  id: string;
  brand_name: string;
  legal_name: string;
  gstin: string;
  pan: string;
  address_line: string;
  city: string;
  district: string;
  state: string;
  state_code: string;
  pin_code: string;
  country: string;
  email: string;
  phone: string;
  website: string;
  logo_url?: string | null;
  signatory_name: string;
  signatory_designation: string;
  tagline: string;
  default_declaration: string;
  default_invoice_prefix: string;
  is_default: boolean;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface InvoiceClient {
  id: string;
  organisation_name: string;
  legal_name: string;
  contact_person: string;
  gstin: string;
  email: string;
  phone: string;
  billing_address: string;
  city: string;
  district: string;
  state: string;
  state_code: string;
  pin_code: string;
  country: string;
  affiliation_number: string;
  organization_type: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface BankAccount {
  id: string;
  business_profile: string | null;
  label: string;
  account_holder_name: string;
  account_number: string;
  bank_name: string;
  branch: string;
  ifsc_code: string;
  account_type: "CURRENT" | "SAVINGS" | "OD" | "OTHER";
  upi_id: string;
  payment_instructions: string;
  is_default: boolean;
  is_active: boolean;
}

export interface InvoiceLineItem {
  id?: string;
  sort_order: number;
  service_category: string;
  description: string;
  candidate_name: string;
  position: string;
  experience: string;
  date_of_joining: string | null;
  standard_salary: string | number | null;
  sac_hsn_code: string;
  quantity: string | number;
  unit_price: string | number;
  discount_amount: string | number;
  tax_rate: string | number;
  base_value?: string | number;
  tax_amount?: string | number;
  total_amount?: string | number;
}

export interface InvoicePayment {
  id: string;
  invoice: string;
  amount: string;
  payment_date: string;
  payment_method: PaymentMethod;
  reference_number: string;
  notes: string;
  recorded_by_name: string;
  created_at: string;
}

export interface SupplierSnapshot {
  id?: string;
  brand_name: string;
  legal_name: string;
  gstin: string;
  pan: string;
  address_line: string;
  city: string;
  district: string;
  state: string;
  state_code: string;
  pin_code: string;
  country: string;
  email: string;
  phone: string;
  website: string;
  logo_path?: string;
  logo_url?: string | null;
  signatory_name: string;
  signatory_designation: string;
  tagline: string;
}

export interface ClientSnapshot {
  id?: string;
  organisation_name: string;
  legal_name: string;
  contact_person: string;
  gstin: string;
  email: string;
  phone: string;
  billing_address: string;
  city: string;
  district: string;
  state: string;
  state_code: string;
  pin_code: string;
  country: string;
  affiliation_number: string;
  organization_type: string;
}

export interface BankSnapshot {
  id?: string;
  account_holder_name: string;
  account_number: string;
  bank_name: string;
  branch: string;
  ifsc_code: string;
  account_type: string;
  upi_id: string;
  payment_instructions: string;
}

export interface InvoiceDocumentSummary {
  id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string | null;
  financial_year: string;
  invoice_type: InvoiceType;
  currency: string;
  client_name: string;
  client_organisation: string;
  subtotal: string;
  total_discount: string;
  taxable_value: string;
  total_tax: string;
  grand_total: string;
  amount_paid: string;
  balance_due: string;
  status: InvoiceStatus;
  is_locked: boolean;
  has_pdf: boolean;
  created_at: string;
  updated_at: string;
}

export interface InvoiceDocument {
  id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string | null;
  financial_year: string;
  invoice_type: InvoiceType;
  place_of_supply: string;
  place_of_supply_state_code: string;
  currency: string;
  reverse_charge: boolean;
  reference_number: string;
  business_profile: string | null;
  client: string | null;
  bank_account: string | null;
  template: string | null;
  supplier_snapshot: SupplierSnapshot;
  client_snapshot: ClientSnapshot;
  bank_snapshot: BankSnapshot;
  supplier_logo_url?: string | null;
  tax_treatment: TaxTreatment;
  supply_type: SupplyType;
  invoice_discount_type: DiscountType;
  invoice_discount_value: string;
  other_charges: string;
  other_charges_label: string;
  apply_round_off: boolean;
  consultancy_enabled: boolean;
  consultancy_label: string;
  consultancy_method: ConsultancyMethod;
  standard_salary_total: string;
  consultancy_fee_value: string;
  consultancy_percentage: string;
  consultancy_applicable_days: number | null;
  consultancy_billing_period_days: number;
  consultancy_billing_period_label: string;
  consultancy_other_charges: string;
  consultancy_calculated_fee: string;
  consultancy_include_in_total: boolean;
  subtotal: string;
  item_discount_total: string;
  invoice_discount_amount: string;
  total_discount: string;
  taxable_value: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  total_tax: string;
  round_off: string;
  grand_total: string;
  amount_paid: string;
  balance_due: string;
  amount_in_words: string;
  declaration: string;
  notes: string;
  terms_and_conditions: string;
  status: InvoiceStatus;
  is_locked: boolean;
  has_pdf: boolean;
  generated_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string;
  items: InvoiceLineItem[];
  payments: InvoicePayment[];
  created_at: string;
  updated_at: string;
}

export interface InvoiceStats {
  total_invoices: number;
  draft_invoices: number;
  generated_invoices: number;
  paid_invoices: number;
  pending_invoices: number;
  overdue_invoices: number;
  cancelled_invoices: number;
  total_invoiced_amount: string;
  total_collected_amount: string;
  total_outstanding_amount: string;
}

export interface InvoiceFormState {
  id?: string;
  invoice_number: string;
  prefix: string;
  invoice_date: string;
  due_date: string;
  financial_year: string;
  invoice_type: InvoiceType;
  place_of_supply: string;
  place_of_supply_state_code: string;
  currency: string;
  reverse_charge: boolean;
  reference_number: string;
  business_profile: string | null;
  client: string | null;
  bank_account: string | null;
  supplier_snapshot: SupplierSnapshot;
  client_snapshot: ClientSnapshot;
  bank_snapshot: BankSnapshot;
  tax_treatment: TaxTreatment;
  supply_type: SupplyType;
  invoice_discount_type: DiscountType;
  invoice_discount_value: string;
  other_charges: string;
  other_charges_label: string;
  apply_round_off: boolean;
  consultancy_enabled: boolean;
  consultancy_label: string;
  consultancy_method: ConsultancyMethod;
  standard_salary_total: string;
  consultancy_fee_value: string;
  consultancy_percentage: string;
  consultancy_applicable_days: string;
  consultancy_billing_period_days: string;
  consultancy_billing_period_label: string;
  consultancy_other_charges: string;
  consultancy_include_in_total: boolean;
  declaration: string;
  notes: string;
  terms_and_conditions: string;
  items: InvoiceLineItem[];
}
