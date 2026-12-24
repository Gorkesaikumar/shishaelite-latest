import React from "react";
import { useOfficialSignaturePreview } from "@/features/admin/settings/useOfficialSignaturePreview";
import { currencySymbol, formatINR, type LiveTotals } from "./calculations";
import type {
  BankSnapshot,
  ClientSnapshot,
  ConsultancyMethod,
  InvoiceLineItem,
  InvoiceType,
  SupplierSnapshot,
  SupplyType,
  TaxTreatment,
} from "./types";

interface InvoicePreviewProps {
  invoiceNumber: string;
  invoiceDate: string;
  dueDate?: string | null;
  invoiceType: InvoiceType;
  placeOfSupply: string;
  placeOfSupplyStateCode?: string;
  currency: string;
  reverseCharge?: boolean;
  referenceNumber?: string;
  supplier: Partial<SupplierSnapshot>;
  client: Partial<ClientSnapshot>;
  bank: Partial<BankSnapshot>;
  logoUrl?: string | null;
  items: InvoiceLineItem[];
  totals: LiveTotals;
  taxTreatment: TaxTreatment;
  supplyType: SupplyType;
  otherChargesLabel?: string;
  consultancyEnabled?: boolean;
  consultancyLabel?: string;
  consultancyMethod?: ConsultancyMethod;
  consultancyBillingPeriodLabel?: string;
  consultancyApplicableDays?: string | number | null;
  consultancyBillingPeriodDays?: string | number;
  consultancyIncludeInTotal?: boolean;
  declaration?: string;
  notes?: string;
  termsAndConditions?: string;
  status?: string;
}

const INVOICE_TYPE_LABELS: Record<InvoiceType, string> = {
  TAX_INVOICE: "TAX INVOICE",
  BILL_OF_SUPPLY: "BILL OF SUPPLY",
  PROFORMA: "PROFORMA INVOICE",
  CONSULTANCY: "CONSULTANCY INVOICE",
  CREDIT_NOTE: "CREDIT NOTE",
};

const CONSULTANCY_METHOD_LABELS: Record<ConsultancyMethod, string> = {
  FIXED: "Fixed Amount",
  PERCENTAGE: "Percentage of Salary",
  PER_DAY: "Per-Day Calculation",
  CUSTOM: "Custom Amount",
};

function fmtDate(d?: string | null): string {
  if (!d) return "—";
  const parsed = new Date(`${d}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return d;
  return parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtShortDate(d?: string | null): string {
  if (!d) return "";
  const parsed = new Date(`${d}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return d;
  const dd = String(parsed.getDate()).padStart(2, "0");
  const mm = String(parsed.getMonth() + 1).padStart(2, "0");
  const yyyy = parsed.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatAddressLines(
  address?: string,
  city?: string,
  district?: string,
  state?: string,
  pin?: string,
  country?: string
): string[] {
  const lines: string[] = [];
  const addr = (address || "").trim();
  if (addr) {
    addr.split(/\r?\n/).forEach((ln) => {
      if (ln.trim()) lines.push(ln.trim());
    });
  }
  const loc: string[] = [];
  if (city && !addr.toLowerCase().includes(city.toLowerCase())) loc.push(city);
  if (district && !addr.toLowerCase().includes(district.toLowerCase())) loc.push(`Dist. ${district}`);
  if (state && !addr.toLowerCase().includes(state.toLowerCase())) {
    loc.push(pin && !addr.includes(pin) ? `${state} - ${pin}` : state);
  } else if (pin && !addr.includes(pin)) {
    loc.push(pin);
  }
  if (loc.length) lines.push(loc.join(", "));
  if (country && country.toLowerCase() !== "india" && !addr.toLowerCase().includes(country.toLowerCase())) {
    lines.push(country);
  }
  return lines;
}

export const InvoicePreview: React.FC<InvoicePreviewProps> = ({
  invoiceNumber,
  invoiceDate,
  dueDate,
  invoiceType,
  placeOfSupply,
  placeOfSupplyStateCode,
  currency,
  reverseCharge,
  referenceNumber,
  supplier,
  client,
  bank,
  logoUrl,
  items,
  totals,
  taxTreatment,
  supplyType,
  otherChargesLabel,
  consultancyEnabled,
  consultancyLabel,
  consultancyMethod = "FIXED",
  consultancyBillingPeriodLabel,
  consultancyApplicableDays,
  consultancyBillingPeriodDays = 30,
  consultancyIncludeInTotal,
  declaration,
  notes,
  termsAndConditions,
  status,
}) => {
  const sym = currencySymbol(currency);
  const officialSignatureUrl = useOfficialSignaturePreview();
  const isTaxable = taxTreatment === "EXCLUSIVE" || taxTreatment === "INCLUSIVE";
  const showTaxCol = isTaxable && items.some((it) => Number(it.tax_rate || 0) > 0);
  const displayPos =
    placeOfSupply && placeOfSupplyStateCode && !placeOfSupply.includes(`(${placeOfSupplyStateCode})`)
      ? `${placeOfSupply} (${placeOfSupplyStateCode})`
      : placeOfSupply;

  const supplierLines = formatAddressLines(
    supplier.address_line,
    supplier.city,
    supplier.district,
    supplier.state,
    supplier.pin_code,
    supplier.country
  );
  const clientLines = formatAddressLines(
    client.billing_address,
    client.city,
    client.district,
    client.state,
    client.pin_code,
    client.country
  );

  return (
    <div
      className="invoice-a4-sheet relative mx-auto w-full max-w-[794px] overflow-hidden bg-white text-[#243B53] shadow-lg ring-1 ring-[#D9E2EC] print:max-w-none print:shadow-none print:ring-0"
      style={{ fontFamily: '"Inter", "Segoe UI", system-ui, sans-serif' }}
    >
      {/* Top Navy & Gold ERP Accent Strip */}
      <div className="h-[18px] w-full bg-[#102A43]" />
      <div className="h-[3px] w-full bg-[#D6A84F]" />

      {/* Optional subtle watermark for Draft/Cancelled */}
      {(status === "DRAFT" || status === "CANCELLED") && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-6 top-28 select-none border-2 border-dashed px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.22em] opacity-60 print:hidden"
          style={{
            borderColor: status === "CANCELLED" ? "#B91C1C" : "#627D98",
            color: status === "CANCELLED" ? "#B91C1C" : "#627D98",
          }}
        >
          {status}
        </div>
      )}

      <div className="px-7 py-6 sm:px-9 sm:py-7">
        {/* 1. HEADER */}
        <div className="flex flex-col justify-between gap-4 border-b border-[#102A43] pb-4 sm:flex-row sm:items-start">
          <div className="min-w-0 max-w-[54%]">
            {(() => {
              const isShikshaBrand =
                !supplier.brand_name ||
                supplier.brand_name.toLowerCase().replace(/[^a-z0-9]/g, "").includes("shikshaelite");
              const effectiveLogoUrl =
                logoUrl || (isShikshaBrand ? "/shikshaelite-official-logo.png" : null);
              if (effectiveLogoUrl) {
                return (
                  <img
                    src={effectiveLogoUrl}
                    alt={supplier.brand_name || "ShikshaElite"}
                    className="mb-1.5 max-h-[78px] w-auto max-w-[220px] object-contain"
                  />
                );
              }
              return (
                <h2 className="text-[20px] font-bold leading-tight tracking-tight text-[#102A43]">
                  {supplier.brand_name || "Business / Brand Name"}
                </h2>
              );
            })()}
            {supplier.legal_name &&
              supplier.legal_name.toLowerCase() !== (supplier.brand_name || "").toLowerCase() && (
                <p className="mt-0.5 text-[11px] text-[#627D98]">Legal Name: {supplier.legal_name}</p>
              )}
            {supplier.gstin && (
              <p className="mt-0.5 text-[11px] text-[#627D98]">GSTIN: {supplier.gstin}</p>
            )}
          </div>

          <div className="shrink-0 sm:text-right">
            <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#D6A84F]">
              {INVOICE_TYPE_LABELS[invoiceType] || "INVOICE"}
            </p>
            <p className="text-[26px] font-extrabold leading-none tracking-tight text-[#102A43]">
              INVOICE
            </p>
            <div className="mt-2.5 space-y-1 text-[11px]">
              <div className="flex justify-between gap-4 sm:justify-end">
                <span className="font-semibold text-[#627D98]">Invoice No:</span>
                <span className="font-bold tabular-nums text-[#102A43]">
                  {invoiceNumber || "AUTO-GENERATED"}
                </span>
              </div>
              <div className="flex justify-between gap-4 sm:justify-end">
                <span className="font-semibold text-[#627D98]">Invoice Date:</span>
                <span className="font-semibold text-[#102A43]">{fmtDate(invoiceDate)}</span>
              </div>
              {dueDate && (
                <div className="flex justify-between gap-4 sm:justify-end">
                  <span className="font-semibold text-[#627D98]">Due Date:</span>
                  <span className="font-semibold text-[#102A43]">{fmtDate(dueDate)}</span>
                </div>
              )}
              {displayPos && (
                <div className="flex justify-between gap-4 sm:justify-end">
                  <span className="font-semibold text-[#627D98]">Place of Supply:</span>
                  <span className="font-semibold text-[#102A43]">{displayPos}</span>
                </div>
              )}
              {referenceNumber && (
                <div className="flex justify-between gap-4 sm:justify-end">
                  <span className="font-semibold text-[#627D98]">Reference:</span>
                  <span className="font-semibold text-[#102A43]">{referenceNumber}</span>
                </div>
              )}
              {reverseCharge && (
                <div className="flex justify-between gap-4 sm:justify-end">
                  <span className="font-semibold text-[#627D98]">Reverse Charge:</span>
                  <span className="font-semibold text-[#102A43]">Yes</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 2. SUPPLIER & CLIENT */}
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="border border-[#D9E2EC] border-t-[3px] border-t-[#102A43] bg-[#F4F7FA] p-3.5">
            <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#334E68]">
              Issued By (Supplier)
            </p>
            <p className="mt-1 text-[13px] font-bold text-[#102A43]">
              {supplier.brand_name || "Supplier Brand Name"}
            </p>
            {supplier.legal_name && (
              <p className="mt-0.5 text-[11px] text-[#243B53]">
                <span className="font-semibold">Legal Name:</span> {supplier.legal_name}
              </p>
            )}
            <div className="mt-1 space-y-0.5 text-[11px] leading-snug text-[#243B53]">
              {supplierLines.map((ln, idx) => (
                <p key={idx}>{ln}</p>
              ))}
            </div>
            {(supplier.gstin || supplier.pan) && (
              <p className="mt-1.5 text-[10.5px] text-[#243B53]">
                {supplier.gstin && (
                  <span>
                    <span className="font-semibold">GSTIN:</span> {supplier.gstin}
                  </span>
                )}
                {supplier.gstin && supplier.pan && <span className="mx-1.5 text-[#9FB3C8]">|</span>}
                {supplier.pan && (
                  <span>
                    <span className="font-semibold">PAN:</span> {supplier.pan}
                  </span>
                )}
              </p>
            )}
            {(supplier.email || supplier.phone) && (
              <p className="mt-1 text-[10.5px] text-[#486581]">
                {[supplier.email, supplier.phone].filter(Boolean).join(" • ")}
              </p>
            )}
            {supplier.website && (
              <p className="text-[10.5px] text-[#486581]">{supplier.website}</p>
            )}
          </div>

          <div className="border border-[#D9E2EC] border-t-[3px] border-t-[#D6A84F] bg-[#F4F7FA] p-3.5">
            <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#334E68]">
              Billed To (Client)
            </p>
            <p className="mt-1 text-[13px] font-bold text-[#102A43]">
              {client.organisation_name || "Client / Organisation Name"}
            </p>
            {client.legal_name &&
              client.legal_name.toLowerCase() !== (client.organisation_name || "").toLowerCase() && (
                <p className="mt-0.5 text-[11px] text-[#243B53]">
                  <span className="font-semibold">Legal Name:</span> {client.legal_name}
                </p>
              )}
            {client.affiliation_number && (
              <p className="mt-0.5 text-[11px] text-[#243B53]">
                <span className="font-semibold">Affiliation No.:</span> {client.affiliation_number}
              </p>
            )}
            {client.organization_type && (
              <p className="text-[11px] text-[#486581]">{client.organization_type}</p>
            )}
            <div className="mt-1 space-y-0.5 text-[11px] leading-snug text-[#243B53]">
              {clientLines.map((ln, idx) => (
                <p key={idx}>{ln}</p>
              ))}
            </div>
            {client.gstin && (
              <p className="mt-1 text-[10.5px] text-[#243B53]">
                <span className="font-semibold">GSTIN:</span> {client.gstin}
              </p>
            )}
            {client.contact_person && (
              <p className="mt-1 text-[10.5px] text-[#243B53]">
                <span className="font-semibold">Represented by:</span> {client.contact_person}
              </p>
            )}
            {(client.email || client.phone) && (
              <p className="mt-1 text-[10.5px] text-[#486581]">
                {[client.email, client.phone].filter(Boolean).join(" • ")}
              </p>
            )}
          </div>
        </div>

        {/* 3. LINE ITEMS TABLE */}
        <div className="mt-5 overflow-x-auto border border-[#D9E2EC]">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-[#D6A84F] bg-[#102A43] text-[10px] font-bold uppercase tracking-wider text-white">
                <th className="w-8 px-2.5 py-2.5 text-center">#</th>
                <th className="px-2.5 py-2.5">Description of Service</th>
                <th className="w-[70px] px-2 py-2.5 text-center">SAC/HSN</th>
                <th className="w-[46px] px-2 py-2.5 text-center">Qty</th>
                <th className="w-[86px] px-2.5 py-2.5 text-right">Unit Price</th>
                {showTaxCol && <th className="w-[54px] px-2 py-2.5 text-center">Tax</th>}
                <th className="w-[96px] px-2.5 py-2.5 text-right">Amount ({sym.trim()})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9E2EC] text-[11px]">
              {items.length === 0 ? (
                <tr>
                  <td
                    colSpan={showTaxCol ? 7 : 6}
                    className="px-3 py-6 text-center text-[#627D98]"
                  >
                    Add service items on the left to populate this invoice.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => {
                  const computed = totals.items[idx];
                  const amt = showTaxCol ? computed?.total_amount : computed?.base_value;
                  const qtyStr = Number(item.quantity || 1).toString();
                  const hasSalary =
                    item.standard_salary !== null &&
                    item.standard_salary !== undefined &&
                    String(item.standard_salary).trim() !== "" &&
                    Number(item.standard_salary) > 0;
                  return (
                    <tr
                      key={item.id || idx}
                      className={idx % 2 === 1 ? "bg-[#FAFBFD]" : "bg-white"}
                    >
                      <td className="px-2.5 py-2.5 text-center align-top tabular-nums text-[#627D98]">
                        {idx + 1}
                      </td>
                      <td className="px-2.5 py-2.5 align-top leading-snug">
                        {item.service_category && (
                          <p className="font-bold text-[#102A43]">{item.service_category}</p>
                        )}
                        {item.description &&
                          item.description.trim() !== (item.service_category || "").trim() && (
                            <p className="whitespace-pre-line text-[#243B53]">
                              {item.description}
                            </p>
                          )}
                        {(item.candidate_name || item.experience) && (
                          <p className="mt-0.5 text-[10.5px] text-[#334E68]">
                            {item.candidate_name && (
                              <span>
                                Candidate: <strong className="text-[#102A43]">{item.candidate_name}</strong>
                              </span>
                            )}
                            {item.candidate_name && item.experience && " | "}
                            {item.experience && <span>Exp: {item.experience}</span>}
                          </p>
                        )}
                        {(item.position || item.date_of_joining) && (
                          <p className="text-[10.5px] text-[#334E68]">
                            {item.position && <span>Position: {item.position}</span>}
                            {item.position && item.date_of_joining && " | "}
                            {item.date_of_joining && (
                              <span>DOJ: {fmtShortDate(item.date_of_joining)}</span>
                            )}
                          </p>
                        )}
                        {hasSalary && (
                          <p className="text-[10px] text-[#627D98]">
                            Standard Salary: {sym}
                            {formatINR(item.standard_salary, currency)}
                          </p>
                        )}
                        {Number(item.discount_amount || 0) > 0 && (
                          <p className="text-[10px] text-[#627D98]">
                            Discount: -{sym}
                            {formatINR(item.discount_amount, currency)}
                          </p>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-center align-top tabular-nums text-[#486581]">
                        {item.sac_hsn_code || "—"}
                      </td>
                      <td className="px-2 py-2.5 text-center align-top tabular-nums">
                        {qtyStr}
                      </td>
                      <td className="px-2.5 py-2.5 text-right align-top tabular-nums">
                        {formatINR(item.unit_price, currency)}
                      </td>
                      {showTaxCol && (
                        <td className="px-2 py-2.5 text-center align-top tabular-nums text-[#486581]">
                          {Number(item.tax_rate || 0)}%
                        </td>
                      )}
                      <td className="px-2.5 py-2.5 text-right align-top font-bold tabular-nums text-[#102A43]">
                        {formatINR(amt || 0, currency)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 4. CONSULTANCY CHARGES BOX + FINANCIAL SUMMARY */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            {consultancyEnabled ? (
              <div className="border border-[#D6A84F] bg-[#FCF9F0] p-3.5">
                <p className="border-b border-[#D6A84F]/60 pb-2 text-center text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#102A43]">
                  {consultancyLabel || "Consultancy Charges / Recruitment Charges"}
                </p>
                <dl className="mt-2.5 space-y-1.5 text-[11px]">
                  {Number(totals.standard_salary_total) > 0 && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#486581]">Standard Salary Total:</dt>
                      <dd className="font-bold tabular-nums text-[#102A43]">
                        {sym}
                        {formatINR(totals.standard_salary_total, currency)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#486581]">Calculation Method:</dt>
                    <dd className="font-semibold text-[#102A43]">
                      {CONSULTANCY_METHOD_LABELS[consultancyMethod]}
                    </dd>
                  </div>
                  {(consultancyBillingPeriodLabel || consultancyApplicableDays) && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#486581]">Billing Period:</dt>
                      <dd className="font-semibold text-[#102A43]">
                        {consultancyBillingPeriodLabel ||
                          `${consultancyApplicableDays} of ${consultancyBillingPeriodDays} Days`}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-2 border-t border-[#D6A84F]/40 pt-1.5">
                    <dt className="font-semibold text-[#102A43]">Consultancy Fee Value:</dt>
                    <dd className="font-bold tabular-nums text-[#102A43]">
                      {sym}
                      {formatINR(totals.consultancy_calculated_fee, currency)}
                    </dd>
                  </div>
                </dl>
                <p className="mt-2 text-[9.5px] italic text-[#627D98]">
                  {consultancyIncludeInTotal
                    ? "Added separately to the invoice total."
                    : "Represented in the service line items above (no double-counting)."}
                </p>
              </div>
            ) : notes ? (
              <div className="border border-[#D9E2EC] bg-[#F4F7FA] p-3.5">
                <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#334E68]">
                  Notes
                </p>
                <p className="mt-1 whitespace-pre-line text-[11px] leading-relaxed text-[#243B53]">
                  {notes}
                </p>
              </div>
            ) : null}
          </div>

          <div className="border border-[#D9E2EC]">
            <dl className="divide-y divide-[#E6EDF3] text-[11px]">
              <div className="flex justify-between px-3 py-1.5">
                <dt className="text-[#486581]">Subtotal</dt>
                <dd className="font-semibold tabular-nums text-[#102A43]">
                  {sym}
                  {formatINR(totals.subtotal, currency)}
                </dd>
              </div>
              {Number(totals.total_discount) > 0 && (
                <div className="flex justify-between px-3 py-1.5">
                  <dt className="text-[#486581]">Discount</dt>
                  <dd className="font-semibold tabular-nums text-[#102A43]">
                    -{sym}
                    {formatINR(totals.total_discount, currency)}
                  </dd>
                </div>
              )}
              {isTaxable ? (
                <>
                  <div className="flex justify-between px-3 py-1.5">
                    <dt className="text-[#486581]">Taxable Value</dt>
                    <dd className="font-semibold tabular-nums text-[#102A43]">
                      {sym}
                      {formatINR(totals.taxable_value, currency)}
                    </dd>
                  </div>
                  {supplyType === "INTER_STATE" ? (
                    <div className="flex justify-between px-3 py-1.5">
                      <dt className="text-[#486581]">IGST</dt>
                      <dd className="font-semibold tabular-nums text-[#102A43]">
                        {sym}
                        {formatINR(totals.igst_amount, currency)}
                      </dd>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between px-3 py-1.5">
                        <dt className="text-[#486581]">CGST</dt>
                        <dd className="font-semibold tabular-nums text-[#102A43]">
                          {sym}
                          {formatINR(totals.cgst_amount, currency)}
                        </dd>
                      </div>
                      <div className="flex justify-between px-3 py-1.5">
                        <dt className="text-[#486581]">SGST</dt>
                        <dd className="font-semibold tabular-nums text-[#102A43]">
                          {sym}
                          {formatINR(totals.sgst_amount, currency)}
                        </dd>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <div className="flex justify-between px-3 py-1.5">
                  <dt className="text-[#486581]">
                    GST / Taxes ({taxTreatment === "ZERO_RATED" ? "Zero Rated" : "Exempt"})
                  </dt>
                  <dd className="font-semibold tabular-nums text-[#102A43]">{sym}0.00</dd>
                </div>
              )}
              {Number(totals.other_charges) > 0 && (
                <div className="flex justify-between px-3 py-1.5">
                  <dt className="text-[#486581]">{otherChargesLabel || "Other Charges"}</dt>
                  <dd className="font-semibold tabular-nums text-[#102A43]">
                    {sym}
                    {formatINR(totals.other_charges, currency)}
                  </dd>
                </div>
              )}
              {Number(totals.round_off) !== 0 && (
                <div className="flex justify-between px-3 py-1.5">
                  <dt className="text-[#486581]">Round Off</dt>
                  <dd className="font-semibold tabular-nums text-[#102A43]">
                    {Number(totals.round_off) > 0 ? "+" : ""}
                    {sym}
                    {formatINR(totals.round_off, currency)}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between bg-[#102A43] px-3.5 py-2.5 text-white">
                <dt className="text-[12px] font-bold tracking-wide">TOTAL PAYABLE</dt>
                <dd className="text-[14px] font-extrabold tabular-nums text-[#D6A84F]">
                  {sym}
                  {formatINR(totals.grand_total, currency)}
                </dd>
              </div>
              {Number(totals.amount_paid) > 0 && (
                <>
                  <div className="flex justify-between px-3 py-1.5">
                    <dt className="text-[#486581]">Amount Paid</dt>
                    <dd className="font-semibold tabular-nums text-emerald-700">
                      {sym}
                      {formatINR(totals.amount_paid, currency)}
                    </dd>
                  </div>
                  <div className="flex justify-between bg-[#F4F7FA] px-3 py-1.5">
                    <dt className="font-bold text-[#102A43]">Balance Due</dt>
                    <dd className="font-bold tabular-nums text-[#102A43]">
                      {sym}
                      {formatINR(totals.balance_due, currency)}
                    </dd>
                  </div>
                </>
              )}
            </dl>
          </div>
        </div>

        {/* 5. AMOUNT IN WORDS */}
        <div className="mt-4 border border-[#D9E2EC] border-l-[3px] border-l-[#102A43] bg-[#F4F7FA] px-3.5 py-2.5 text-[11px]">
          <span className="font-bold text-[#102A43]">Amount in Words: </span>
          <span className="text-[#243B53]">{totals.amount_in_words}</span>
        </div>

        {/* 6. BANK DETAILS + SIGNATORY */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-12">
          <div className="sm:col-span-7">
            {(bank.account_number || bank.bank_name) && (
              <div className="border border-[#D9E2EC] border-t-2 border-t-[#334E68] bg-[#F4F7FA] p-3.5">
                <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#334E68]">
                  Bank Account Details
                </p>
                <dl className="mt-2 grid grid-cols-[108px_1fr] gap-y-1 text-[10.5px]">
                  {bank.account_holder_name && (
                    <>
                      <dt className="text-[#627D98]">Account Name:</dt>
                      <dd className="font-semibold text-[#102A43]">{bank.account_holder_name}</dd>
                    </>
                  )}
                  {bank.account_number && (
                    <>
                      <dt className="text-[#627D98]">Account No.:</dt>
                      <dd className="font-semibold tabular-nums text-[#102A43]">
                        {bank.account_number}
                      </dd>
                    </>
                  )}
                  {bank.ifsc_code && (
                    <>
                      <dt className="text-[#627D98]">IFSC Code:</dt>
                      <dd className="font-semibold tabular-nums text-[#102A43]">{bank.ifsc_code}</dd>
                    </>
                  )}
                  {bank.bank_name && (
                    <>
                      <dt className="text-[#627D98]">Bank / Branch:</dt>
                      <dd className="font-semibold text-[#102A43]">
                        {[bank.bank_name, bank.branch].filter(Boolean).join(", ")}
                      </dd>
                    </>
                  )}
                  {bank.upi_id && (
                    <>
                      <dt className="text-[#627D98]">UPI ID:</dt>
                      <dd className="font-semibold text-[#102A43]">{bank.upi_id}</dd>
                    </>
                  )}
                </dl>
                {bank.payment_instructions && (
                  <p className="mt-2 text-[10px] text-[#486581]">{bank.payment_instructions}</p>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between border border-[#D9E2EC] p-3.5 text-center sm:col-span-5">
            <p className="text-[10.5px] text-[#102A43]">
              For <strong>{supplier.brand_name || "Supplier"}</strong>
            </p>
            <div className="my-2 flex min-h-[54px] items-center justify-center">
              {officialSignatureUrl && (
                <img
                  src={officialSignatureUrl}
                  alt="Authorized Signature"
                  className="max-h-14 max-w-[180px] object-contain"
                />
              )}
            </div>
            <div className="mx-auto w-3/4 border-t border-[#334E68] pt-1.5">
              <p className="text-[10.5px] font-bold text-[#102A43]">
                {supplier.signatory_name || supplier.legal_name || "Authorized Signatory"}
              </p>
              <p className="text-[9.5px] text-[#627D98]">
                {supplier.signatory_designation || "Authorized Signatory"}
              </p>
            </div>
          </div>
        </div>

        {/* 7. DECLARATION & TERMS */}
        {(declaration || termsAndConditions) && (
          <div className="mt-5 space-y-2.5 text-[10px] leading-relaxed text-[#486581]">
            {declaration && (
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#334E68]">
                  Declaration
                </p>
                <p className="mt-0.5">{declaration}</p>
              </div>
            )}
            {termsAndConditions && (
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#334E68]">
                  Terms &amp; Conditions
                </p>
                <p className="mt-0.5 whitespace-pre-line">{termsAndConditions}</p>
              </div>
            )}
          </div>
        )}

        {/* 8. FOOTER */}
        <div className="mt-6 border-t border-[#D6A84F] pt-2.5 text-center">
          <p className="text-[9px] font-medium uppercase tracking-[0.14em] text-[#627D98]">
            {supplier.tagline || "Professional Services Invoice"}
          </p>
        </div>
      </div>
    </div>
  );
};
