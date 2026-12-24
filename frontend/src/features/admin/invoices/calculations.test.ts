import { describe, expect, it } from "vitest";
import { amountToIndianWords, calculateLiveTotals } from "./calculations";

describe("Invoice financial calculation engine (frontend)", () => {
  it("converts INR amounts into Indian currency words", () => {
    expect(amountToIndianWords("0.00")).toBe("Rupees Zero Only.");
    expect(amountToIndianWords("64000.00")).toBe("Rupees Sixty-Four Thousand Only.");
    expect(amountToIndianWords("25333.33")).toBe(
      "Rupees Twenty-Five Thousand Three Hundred Thirty-Three and Thirty-Three Paise Only."
    );
    expect(amountToIndianWords("12500000.50")).toBe(
      "Rupees One Crore Twenty-Five Lakh and Fifty Paise Only."
    );
  });

  it("calculates GST exclusive intra-state (CGST + SGST) accurately", () => {
    const res = calculateLiveTotals({
      items: [
        {
          sort_order: 1,
          service_category: "Recruitment",
          description: "Math Teacher",
          candidate_name: "",
          position: "",
          experience: "",
          date_of_joining: null,
          standard_salary: "37000",
          sac_hsn_code: "998512",
          quantity: "1",
          unit_price: "37000",
          discount_amount: "0",
          tax_rate: "18",
        },
        {
          sort_order: 2,
          service_category: "Recruitment",
          description: "Hindi Teacher",
          candidate_name: "",
          position: "",
          experience: "",
          date_of_joining: null,
          standard_salary: "27000",
          sac_hsn_code: "998512",
          quantity: "1",
          unit_price: "27000",
          discount_amount: "0",
          tax_rate: "18",
        },
      ],
      tax_treatment: "EXCLUSIVE",
      supply_type: "INTRA_STATE",
      invoice_discount_type: "FIXED",
      invoice_discount_value: "0",
      other_charges: "0",
      apply_round_off: true,
      currency: "INR",
      consultancy_enabled: false,
      consultancy_method: "FIXED",
      standard_salary_total: "0",
      consultancy_fee_value: "0",
      consultancy_percentage: "0",
      consultancy_applicable_days: null,
      consultancy_billing_period_days: "30",
      consultancy_other_charges: "0",
      consultancy_include_in_total: false,
    });

    expect(res.subtotal).toBe("64000.00");
    expect(res.cgst_amount).toBe("5760.00");
    expect(res.sgst_amount).toBe("5760.00");
    expect(res.igst_amount).toBe("0.00");
    expect(res.grand_total).toBe("75520.00");
  });

  it("handles GST inclusive pricing without double-counting", () => {
    const res = calculateLiveTotals({
      items: [
        {
          sort_order: 1,
          service_category: "Consulting",
          description: "Service",
          candidate_name: "",
          position: "",
          experience: "",
          date_of_joining: null,
          standard_salary: null,
          sac_hsn_code: "998512",
          quantity: "1",
          unit_price: "11800",
          discount_amount: "0",
          tax_rate: "18",
        },
      ],
      tax_treatment: "INCLUSIVE",
      supply_type: "INTER_STATE",
      invoice_discount_type: "FIXED",
      invoice_discount_value: "0",
      other_charges: "0",
      apply_round_off: true,
      currency: "INR",
      consultancy_enabled: false,
      consultancy_method: "FIXED",
      standard_salary_total: "0",
      consultancy_fee_value: "0",
      consultancy_percentage: "0",
      consultancy_applicable_days: null,
      consultancy_billing_period_days: "30",
      consultancy_other_charges: "0",
      consultancy_include_in_total: false,
    });

    expect(res.taxable_value).toBe("10000.00");
    expect(res.igst_amount).toBe("1800.00");
    expect(res.grand_total).toBe("11800.00");
  });

  it("prevents double-counting consultancy fees when represented in line items", () => {
    const res = calculateLiveTotals({
      items: [
        {
          sort_order: 1,
          service_category: "Teacher Recruitment Service",
          description: "",
          candidate_name: "Pooja H A",
          position: "Mathematics",
          experience: "3+ Years",
          date_of_joining: null,
          standard_salary: "37000",
          sac_hsn_code: "998512",
          quantity: "1",
          unit_price: "37000",
          discount_amount: "0",
          tax_rate: "0",
        },
      ],
      tax_treatment: "EXEMPT",
      supply_type: "INTRA_STATE",
      invoice_discount_type: "FIXED",
      invoice_discount_value: "0",
      other_charges: "0",
      apply_round_off: true,
      currency: "INR",
      consultancy_enabled: true,
      consultancy_method: "FIXED",
      standard_salary_total: "0",
      consultancy_fee_value: "37000",
      consultancy_percentage: "0",
      consultancy_applicable_days: null,
      consultancy_billing_period_days: "30",
      consultancy_other_charges: "0",
      consultancy_include_in_total: false,
    });

    expect(res.standard_salary_total).toBe("37000.00");
    expect(res.consultancy_calculated_fee).toBe("37000.00");
    expect(res.grand_total).toBe("37000.00");
  });
});
