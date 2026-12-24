import type {
  ConsultancyMethod,
  DiscountType,
  InvoiceLineItem,
  SupplyType,
  TaxTreatment,
} from "./types";

/**
 * Integer-paise arithmetic helpers to avoid IEEE-754 floating-point drift
 * in live browser previews. The Django Decimal backend remains the single
 * source of truth for saved and generated invoices.
 */
function toPaise(val: string | number | null | undefined): number {
  if (val === null || val === undefined || val === "") return 0;
  const parsed = Number(String(val).replace(/,/g, "").trim());
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 100);
}

function fromPaise(p: number): string {
  return (p / 100).toFixed(2);
}

export function formatINR(value: string | number | null | undefined, currency = "INR"): string {
  const num = Number(String(value ?? 0).replace(/,/g, ""));
  const safe = Number.isFinite(num) ? num : 0;
  if (currency.toUpperCase() === "INR") {
    return safe.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  return safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function currencySymbol(currency = "INR"): string {
  return currency.toUpperCase() === "INR" ? "₹" : `${currency.toUpperCase()} `;
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = [
  "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]}-${ONES[o]}` : TENS[t];
}

function intToIndianWords(n: number): string {
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  n %= 10_000_000;
  if (crore) parts.push(`${intToIndianWords(crore)} Crore`);

  const lakh = Math.floor(n / 100_000);
  n %= 100_000;
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);

  const thousand = Math.floor(n / 1_000);
  n %= 1_000;
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);

  const hundred = Math.floor(n / 100);
  n %= 100;
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);

  if (n) parts.push(twoDigits(n));
  return parts.join(" ");
}

export function amountToIndianWords(amount: string | number, currency = "INR"): string {
  let paiseTotal = toPaise(amount);
  const neg = paiseTotal < 0;
  if (neg) paiseTotal = Math.abs(paiseTotal);
  const rupees = Math.floor(paiseTotal / 100);
  const paise = paiseTotal % 100;
  const major = currency.toUpperCase() === "INR" ? "Rupees" : currency.toUpperCase();
  const minor = currency.toUpperCase() === "INR" ? "Paise" : "Cents";
  let text = `${neg ? "Minus " : ""}${major} ${intToIndianWords(rupees)}`;
  if (paise > 0) text += ` and ${twoDigits(paise)} ${minor}`;
  return `${text} Only.`;
}

export interface LiveTotals {
  items: { base_value: string; tax_amount: string; total_amount: string }[];
  standard_salary_total: string;
  consultancy_calculated_fee: string;
  subtotal: string;
  item_discount_total: string;
  invoice_discount_amount: string;
  total_discount: string;
  taxable_value: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  total_tax: string;
  other_charges: string;
  round_off: string;
  grand_total: string;
  amount_paid: string;
  balance_due: string;
  amount_in_words: string;
}

export function calculateLiveTotals(params: {
  items: InvoiceLineItem[];
  tax_treatment: TaxTreatment;
  supply_type: SupplyType;
  invoice_discount_type: DiscountType;
  invoice_discount_value: string | number;
  other_charges: string | number;
  apply_round_off: boolean;
  currency: string;
  amount_paid?: string | number;
  consultancy_enabled: boolean;
  consultancy_method: ConsultancyMethod;
  standard_salary_total: string | number;
  consultancy_fee_value: string | number;
  consultancy_percentage: string | number;
  consultancy_applicable_days: string | number | null;
  consultancy_billing_period_days: string | number;
  consultancy_other_charges: string | number;
  consultancy_include_in_total: boolean;
}): LiveTotals {
  const isTaxable = params.tax_treatment === "EXCLUSIVE" || params.tax_treatment === "INCLUSIVE";
  let subtotalP = 0;
  let itemDiscP = 0;
  let derivedSalaryP = 0;

  const prepared = params.items.map((it) => {
    const qtyRaw = Number(String(it.quantity ?? 1));
    const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? qtyRaw : 1;
    const unitP = Math.max(toPaise(it.unit_price), 0);
    const grossP = Math.round(qty * unitP);
    const discP = Math.min(Math.max(toPaise(it.discount_amount), 0), grossP);
    const netP = grossP - discP;
    const rate = isTaxable ? Math.max(Number(it.tax_rate || 0), 0) : 0;
    if (it.standard_salary !== null && it.standard_salary !== undefined && it.standard_salary !== "") {
      derivedSalaryP += Math.max(toPaise(it.standard_salary), 0);
    }
    subtotalP += grossP;
    itemDiscP += discP;
    return { netP, rate };
  });

  const netItemsP = subtotalP - itemDiscP;

  let salaryP = toPaise(params.standard_salary_total);
  if (params.consultancy_enabled && salaryP === 0 && derivedSalaryP > 0) {
    salaryP = derivedSalaryP;
  }

  let consultFeeP = 0;
  if (params.consultancy_enabled) {
    const feeValP = toPaise(params.consultancy_fee_value);
    const extraP = toPaise(params.consultancy_other_charges);
    const period = Math.max(Number(params.consultancy_billing_period_days || 30), 1);
    const daysRaw = params.consultancy_applicable_days;
    const days = daysRaw !== null && daysRaw !== undefined && String(daysRaw).trim() !== ""
      ? Math.max(Number(daysRaw), 0)
      : period;
    if (params.consultancy_method === "PERCENTAGE") {
      const pct = Number(params.consultancy_percentage || 0);
      consultFeeP = Math.round((salaryP * pct) / 100) + extraP;
    } else if (params.consultancy_method === "PER_DAY") {
      const base = feeValP > 0 ? feeValP : salaryP;
      consultFeeP = Math.round((base * days) / period) + extraP;
    } else {
      consultFeeP = feeValP + extraP;
    }
  }

  const extraConsultP = params.consultancy_enabled && params.consultancy_include_in_total ? consultFeeP : 0;
  const discountBaseP = netItemsP + extraConsultP;
  const rawInvDisc = Number(params.invoice_discount_value || 0);
  const invDiscP =
    params.invoice_discount_type === "PERCENT"
      ? Math.round((discountBaseP * Math.min(Math.max(rawInvDisc, 0), 100)) / 100)
      : Math.min(Math.max(toPaise(params.invoice_discount_value), 0), discountBaseP);

  let remainingInvDiscP = invDiscP;
  let taxableP = 0;
  let totalTaxP = 0;

  const computedItems = prepared.map((row, idx) => {
    let allocDiscP = 0;
    if (netItemsP > 0 && invDiscP > 0) {
      if (idx === prepared.length - 1) {
        allocDiscP = Math.min(remainingInvDiscP, row.netP);
      } else {
        allocDiscP = Math.min(Math.round((row.netP / netItemsP) * invDiscP), remainingInvDiscP, row.netP);
        remainingInvDiscP -= allocDiscP;
      }
    }
    const effNetP = row.netP - allocDiscP;
    let baseP = effNetP;
    let taxP = 0;
    if (isTaxable && row.rate > 0) {
      if (params.tax_treatment === "INCLUSIVE") {
        baseP = Math.round(effNetP / (1 + row.rate / 100));
        taxP = effNetP - baseP;
      } else {
        taxP = Math.round((effNetP * row.rate) / 100);
      }
    }
    taxableP += baseP;
    totalTaxP += taxP;

    let dBaseP = row.netP;
    let dTaxP = 0;
    let dTotalP = row.netP;
    if (isTaxable && row.rate > 0) {
      if (params.tax_treatment === "INCLUSIVE") {
        dBaseP = Math.round(row.netP / (1 + row.rate / 100));
        dTaxP = row.netP - dBaseP;
      } else {
        dTaxP = Math.round((row.netP * row.rate) / 100);
        dTotalP = dBaseP + dTaxP;
      }
    }
    return {
      base_value: fromPaise(dBaseP),
      tax_amount: fromPaise(dTaxP),
      total_amount: fromPaise(dTotalP),
    };
  });

  if (extraConsultP > 0) taxableP += extraConsultP;

  const isInter = params.supply_type === "INTER_STATE";
  const cgstP = isInter ? 0 : Math.round(totalTaxP / 2);
  const sgstP = isInter ? 0 : totalTaxP - cgstP;
  const igstP = isInter ? totalTaxP : 0;

  const otherChgP = Math.max(toPaise(params.other_charges), 0);
  const preRoundP = taxableP + totalTaxP + otherChgP;
  const grandP = params.apply_round_off ? Math.round(preRoundP / 100) * 100 : preRoundP;
  const roundOffP = grandP - preRoundP;

  const paidP = Math.max(toPaise(params.amount_paid), 0);
  const balanceP = Math.max(grandP - paidP, 0);

  return {
    items: computedItems,
    standard_salary_total: fromPaise(salaryP),
    consultancy_calculated_fee: fromPaise(consultFeeP),
    subtotal: fromPaise(subtotalP),
    item_discount_total: fromPaise(itemDiscP),
    invoice_discount_amount: fromPaise(invDiscP),
    total_discount: fromPaise(itemDiscP + invDiscP),
    taxable_value: fromPaise(taxableP),
    cgst_amount: fromPaise(cgstP),
    sgst_amount: fromPaise(sgstP),
    igst_amount: fromPaise(igstP),
    total_tax: fromPaise(totalTaxP),
    other_charges: fromPaise(otherChgP),
    round_off: fromPaise(roundOffP),
    grand_total: fromPaise(grandP),
    amount_paid: fromPaise(paidP),
    balance_due: fromPaise(balanceP),
    amount_in_words: amountToIndianWords(fromPaise(grandP), params.currency),
  };
}

export function currentFinancialYear(dateStr?: string): string {
  const d = dateStr ? new Date(dateStr) : new Date();
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String(start + 1).slice(-2)}`;
}

export const INDIAN_STATES: { name: string; code: string }[] = [
  { name: "Andhra Pradesh", code: "37" },
  { name: "Assam", code: "18" },
  { name: "Bihar", code: "10" },
  { name: "Chhattisgarh", code: "22" },
  { name: "Delhi", code: "07" },
  { name: "Goa", code: "30" },
  { name: "Gujarat", code: "24" },
  { name: "Haryana", code: "06" },
  { name: "Himachal Pradesh", code: "02" },
  { name: "Jharkhand", code: "20" },
  { name: "Karnataka", code: "29" },
  { name: "Kerala", code: "32" },
  { name: "Madhya Pradesh", code: "23" },
  { name: "Maharashtra", code: "27" },
  { name: "Odisha", code: "21" },
  { name: "Punjab", code: "03" },
  { name: "Rajasthan", code: "08" },
  { name: "Tamil Nadu", code: "33" },
  { name: "Telangana", code: "36" },
  { name: "Uttar Pradesh", code: "09" },
  { name: "Uttarakhand", code: "05" },
  { name: "West Bengal", code: "19" },
];
