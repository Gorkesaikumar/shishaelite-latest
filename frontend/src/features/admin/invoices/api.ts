import { apiClient } from "@/lib/api/client";
import type { PaginatedResponse } from "@/types";
import type {
  BankAccount,
  BusinessProfile,
  InvoiceClient,
  InvoiceDocument,
  InvoiceDocumentSummary,
  InvoiceFormState,
  InvoiceStats,
  PaymentMethod,
} from "./types";

export const billingApi = {
  // Stats
  getStats: async (): Promise<InvoiceStats> => {
    const res = await apiClient.get<InvoiceStats>("/billing/invoices/stats/");
    return res.data;
  },

  // Invoices
  listInvoices: async (params: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "" && v !== "ALL") qs.set(k, String(v));
    });
    const res = await apiClient.get<PaginatedResponse<InvoiceDocumentSummary>>(
      `/billing/invoices/?${qs.toString()}`
    );
    return res.data;
  },

  getInvoice: async (id: string): Promise<InvoiceDocument> => {
    const res = await apiClient.get<InvoiceDocument>(`/billing/invoices/${id}/`);
    return res.data;
  },

  getNextNumber: async (prefix = "INV", financialYear?: string) => {
    const qs = new URLSearchParams({ prefix });
    if (financialYear) qs.set("financial_year", financialYear);
    const res = await apiClient.get<{ invoice_number: string; prefix: string; financial_year: string }>(
      `/billing/invoices/next-number/?${qs.toString()}`
    );
    return res.data;
  },

  createInvoice: async (payload: Partial<InvoiceFormState>): Promise<InvoiceDocument> => {
    const res = await apiClient.post<InvoiceDocument>("/billing/invoices/", sanitizePayload(payload));
    return res.data;
  },

  updateInvoice: async (id: string, payload: Partial<InvoiceFormState>): Promise<InvoiceDocument> => {
    const res = await apiClient.patch<InvoiceDocument>(
      `/billing/invoices/${id}/`,
      sanitizePayload(payload)
    );
    return res.data;
  },

  generateInvoice: async (id: string): Promise<InvoiceDocument> => {
    const res = await apiClient.post<InvoiceDocument>(`/billing/invoices/${id}/generate/`);
    return res.data;
  },

  duplicateInvoice: async (id: string): Promise<InvoiceDocument> => {
    const res = await apiClient.post<InvoiceDocument>(`/billing/invoices/${id}/duplicate/`);
    return res.data;
  },

  deleteInvoice: async (id: string): Promise<void> => {
    await apiClient.delete(`/billing/invoices/${id}/`);
  },

  cancelInvoice: async (id: string, reason: string): Promise<InvoiceDocument> => {
    const res = await apiClient.post<InvoiceDocument>(`/billing/invoices/${id}/cancel/`, { reason });
    return res.data;
  },

  markSent: async (id: string): Promise<InvoiceDocument> => {
    const res = await apiClient.post<InvoiceDocument>(`/billing/invoices/${id}/mark-sent/`);
    return res.data;
  },

  markPaid: async (
    id: string,
    payload: { payment_date?: string; payment_method?: PaymentMethod; reference_number?: string; notes?: string } = {}
  ): Promise<InvoiceDocument> => {
    const res = await apiClient.post<InvoiceDocument>(`/billing/invoices/${id}/mark-paid/`, payload);
    return res.data;
  },

  recordPayment: async (
    id: string,
    payload: {
      amount: string;
      payment_date: string;
      payment_method: PaymentMethod;
      reference_number?: string;
      notes?: string;
    }
  ): Promise<InvoiceDocument> => {
    const res = await apiClient.post<InvoiceDocument>(`/billing/invoices/${id}/record-payment/`, payload);
    return res.data;
  },

  downloadPdf: async (id: string, invoiceNumber: string, openInline = false) => {
    const res = await apiClient.get(`/billing/invoices/${id}/download-pdf/${openInline ? "?inline=1" : ""}`, {
      responseType: "blob",
    });
    const blob = new Blob([res.data], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    if (openInline) {
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return;
    }
    const safeName = invoiceNumber.replace(/[\\/ ]+/g, "-");
    const link = document.createElement("a");
    link.href = url;
    link.download = `Invoice_${safeName}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },

  // Business Profiles
  listBusinessProfiles: async (): Promise<BusinessProfile[]> => {
    const res = await apiClient.get<BusinessProfile[]>("/billing/business-profiles/");
    return res.data;
  },

  saveBusinessProfile: async (
    data: Partial<BusinessProfile>,
    logoFile?: File | null,
    id?: string
  ): Promise<BusinessProfile> => {
    const form = new FormData();
    Object.entries(data).forEach(([k, v]) => {
      if (v === undefined || v === null || k === "logo_url" || k === "id") return;
      form.append(k, String(v));
    });
    if (logoFile) form.append("logo", logoFile);
    const config = { headers: { "Content-Type": "multipart/form-data" } };
    if (id) {
      const res = await apiClient.patch<BusinessProfile>(`/billing/business-profiles/${id}/`, form, config);
      return res.data;
    }
    const res = await apiClient.post<BusinessProfile>("/billing/business-profiles/", form, config);
    return res.data;
  },

  // Clients
  listClients: async (search = ""): Promise<InvoiceClient[]> => {
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}&page_size=100` : "?page_size=100";
    const res = await apiClient.get<PaginatedResponse<InvoiceClient> | InvoiceClient[]>(
      `/billing/clients/${qs}`
    );
    return Array.isArray(res.data) ? res.data : res.data.results;
  },

  saveClient: async (data: Partial<InvoiceClient>, id?: string): Promise<InvoiceClient> => {
    if (id) {
      const res = await apiClient.patch<InvoiceClient>(`/billing/clients/${id}/`, data);
      return res.data;
    }
    const res = await apiClient.post<InvoiceClient>("/billing/clients/", data);
    return res.data;
  },

  // Bank Accounts
  listBankAccounts: async (): Promise<BankAccount[]> => {
    const res = await apiClient.get<BankAccount[]>("/billing/bank-accounts/");
    return res.data;
  },

  saveBankAccount: async (data: Partial<BankAccount>, id?: string): Promise<BankAccount> => {
    if (id) {
      const res = await apiClient.patch<BankAccount>(`/billing/bank-accounts/${id}/`, data);
      return res.data;
    }
    const res = await apiClient.post<BankAccount>("/billing/bank-accounts/", data);
    return res.data;
  },
};

function sanitizePayload(payload: Partial<InvoiceFormState>) {
  return {
    ...payload,
    due_date: payload.due_date || null,
    consultancy_applicable_days:
      payload.consultancy_applicable_days && String(payload.consultancy_applicable_days).trim() !== ""
        ? Number(payload.consultancy_applicable_days)
        : null,
    consultancy_billing_period_days: Number(payload.consultancy_billing_period_days || 30),
    invoice_discount_value: payload.invoice_discount_value || "0.00",
    other_charges: payload.other_charges || "0.00",
    standard_salary_total: payload.standard_salary_total || "0.00",
    consultancy_fee_value: payload.consultancy_fee_value || "0.00",
    consultancy_percentage: payload.consultancy_percentage || "0.00",
    consultancy_other_charges: payload.consultancy_other_charges || "0.00",
    items: (payload.items || []).map((it, idx) => ({
      sort_order: idx + 1,
      service_category: it.service_category || "",
      description: it.description || it.service_category || "Service",
      candidate_name: it.candidate_name || "",
      position: it.position || "",
      experience: it.experience || "",
      date_of_joining: it.date_of_joining || null,
      standard_salary:
        it.standard_salary !== "" && it.standard_salary !== null && it.standard_salary !== undefined
          ? String(it.standard_salary)
          : null,
      sac_hsn_code: it.sac_hsn_code || "",
      quantity: String(it.quantity || "1"),
      unit_price: String(it.unit_price || "0"),
      discount_amount: String(it.discount_amount || "0"),
      tax_rate: String(it.tax_rate || "0"),
    })),
  };
}
