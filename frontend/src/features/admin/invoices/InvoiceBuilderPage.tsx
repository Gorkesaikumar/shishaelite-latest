import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Building2,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Landmark,
  Maximize2,
  Plus,
  Save,
  Trash2,
  Upload,
  UserCheck,
  Calculator,
  X,
} from "lucide-react";
import { AdminLayout } from "@/features/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { billingApi } from "./api";
import {
  calculateLiveTotals,
  currentFinancialYear,
  formatINR,
  INDIAN_STATES,
} from "./calculations";
import { InvoicePreview } from "./InvoicePreview";
import type {
  BankSnapshot,
  ClientSnapshot,
  ConsultancyMethod,
  DiscountType,
  InvoiceFormState,
  InvoiceLineItem,
  InvoiceType,
  SupplierSnapshot,
  SupplyType,
  TaxTreatment,
} from "./types";

const STEPS = [
  { id: "info", label: "Invoice Info", icon: FileText },
  { id: "supplier", label: "Issued By", icon: Building2 },
  { id: "client", label: "Billed To", icon: UserCheck },
  { id: "items", label: "Service Items", icon: Plus },
  { id: "charges", label: "Tax & Charges", icon: Calculator },
  { id: "bank", label: "Bank & Terms", icon: Landmark },
] as const;

type StepId = (typeof STEPS)[number]["id"];

const EMPTY_SUPPLIER: SupplierSnapshot = {
  brand_name: "",
  legal_name: "",
  gstin: "",
  pan: "",
  address_line: "",
  city: "",
  district: "",
  state: "Karnataka",
  state_code: "29",
  pin_code: "",
  country: "India",
  email: "",
  phone: "",
  website: "",
  signatory_name: "",
  signatory_designation: "Authorized Signatory",
  tagline: "",
};

const EMPTY_CLIENT: ClientSnapshot = {
  organisation_name: "",
  legal_name: "",
  contact_person: "",
  gstin: "",
  email: "",
  phone: "",
  billing_address: "",
  city: "",
  district: "",
  state: "Karnataka",
  state_code: "29",
  pin_code: "",
  country: "India",
  affiliation_number: "",
  organization_type: "",
};

const EMPTY_BANK: BankSnapshot = {
  account_holder_name: "",
  account_number: "",
  bank_name: "",
  branch: "",
  ifsc_code: "",
  account_type: "CURRENT",
  upi_id: "",
  payment_instructions: "",
};

function makeEmptyItem(sortOrder = 1): InvoiceLineItem {
  return {
    sort_order: sortOrder,
    service_category: "Teacher Recruitment Service",
    description: "",
    candidate_name: "",
    position: "",
    experience: "",
    date_of_joining: null,
    standard_salary: "",
    sac_hsn_code: "998512",
    quantity: "1",
    unit_price: "",
    discount_amount: "0",
    tax_rate: "0",
  };
}

function buildInitialForm(): InvoiceFormState {
  const today = new Date().toISOString().slice(0, 10);
  return {
    invoice_number: "",
    prefix: "SE",
    invoice_date: today,
    due_date: "",
    financial_year: currentFinancialYear(today),
    invoice_type: "CONSULTANCY",
    place_of_supply: "Karnataka",
    place_of_supply_state_code: "29",
    currency: "INR",
    reverse_charge: false,
    reference_number: "",
    business_profile: null,
    client: null,
    bank_account: null,
    supplier_snapshot: { ...EMPTY_SUPPLIER },
    client_snapshot: { ...EMPTY_CLIENT },
    bank_snapshot: { ...EMPTY_BANK },
    tax_treatment: "EXEMPT",
    supply_type: "INTRA_STATE",
    invoice_discount_type: "FIXED",
    invoice_discount_value: "0",
    other_charges: "0",
    other_charges_label: "Other Charges",
    apply_round_off: true,
    consultancy_enabled: false,
    consultancy_label: "Consultancy Charges / Recruitment Charges",
    consultancy_method: "FIXED",
    standard_salary_total: "0",
    consultancy_fee_value: "0",
    consultancy_percentage: "0",
    consultancy_applicable_days: "",
    consultancy_billing_period_days: "30",
    consultancy_billing_period_label: "",
    consultancy_other_charges: "0",
    consultancy_include_in_total: false,
    declaration:
      "We declare that the particulars stated in this invoice are true and correct to the best of our knowledge and belief.",
    notes: "",
    terms_and_conditions: "",
    items: [makeEmptyItem(1)],
  };
}

export function InvoiceBuilderPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [activeStep, setActiveStep] = useState<StepId>("info");
  const [mobileTab, setMobileTab] = useState<"form" | "preview">("form");
  const [fullPreviewOpen, setFullPreviewOpen] = useState(false);
  const [form, setForm] = useState<InvoiceFormState>(buildInitialForm);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [autoLoadedDefaults, setAutoLoadedDefaults] = useState(false);

  const { data: businessProfiles = [] } = useQuery({
    queryKey: ["billing", "business-profiles"],
    queryFn: billingApi.listBusinessProfiles,
  });

  const { data: clients = [] } = useQuery({
    queryKey: ["billing", "clients"],
    queryFn: () => billingApi.listClients(),
  });

  const { data: bankAccounts = [] } = useQuery({
    queryKey: ["billing", "bank-accounts"],
    queryFn: billingApi.listBankAccounts,
  });

  const { data: existingInvoice } = useQuery({
    queryKey: ["billing", "invoice", id],
    queryFn: () => billingApi.getInvoice(id!),
    enabled: Boolean(id),
  });

  // Load existing draft when editing
  useEffect(() => {
    if (!existingInvoice) return;
    setForm({
      id: existingInvoice.id,
      invoice_number: existingInvoice.invoice_number,
      prefix: existingInvoice.invoice_number.split("/")[0] || "SE",
      invoice_date: existingInvoice.invoice_date,
      due_date: existingInvoice.due_date || "",
      financial_year: existingInvoice.financial_year,
      invoice_type: existingInvoice.invoice_type,
      place_of_supply: existingInvoice.place_of_supply,
      place_of_supply_state_code: existingInvoice.place_of_supply_state_code,
      currency: existingInvoice.currency,
      reverse_charge: existingInvoice.reverse_charge,
      reference_number: existingInvoice.reference_number,
      business_profile: existingInvoice.business_profile,
      client: existingInvoice.client,
      bank_account: existingInvoice.bank_account,
      supplier_snapshot: { ...EMPTY_SUPPLIER, ...(existingInvoice.supplier_snapshot || {}) },
      client_snapshot: { ...EMPTY_CLIENT, ...(existingInvoice.client_snapshot || {}) },
      bank_snapshot: { ...EMPTY_BANK, ...(existingInvoice.bank_snapshot || {}) },
      tax_treatment: existingInvoice.tax_treatment,
      supply_type: existingInvoice.supply_type,
      invoice_discount_type: existingInvoice.invoice_discount_type,
      invoice_discount_value: existingInvoice.invoice_discount_value,
      other_charges: existingInvoice.other_charges,
      other_charges_label: existingInvoice.other_charges_label,
      apply_round_off: existingInvoice.apply_round_off,
      consultancy_enabled: existingInvoice.consultancy_enabled,
      consultancy_label: existingInvoice.consultancy_label,
      consultancy_method: existingInvoice.consultancy_method,
      standard_salary_total: existingInvoice.standard_salary_total,
      consultancy_fee_value: existingInvoice.consultancy_fee_value,
      consultancy_percentage: existingInvoice.consultancy_percentage,
      consultancy_applicable_days:
        existingInvoice.consultancy_applicable_days !== null
          ? String(existingInvoice.consultancy_applicable_days)
          : "",
      consultancy_billing_period_days: String(existingInvoice.consultancy_billing_period_days || 30),
      consultancy_billing_period_label: existingInvoice.consultancy_billing_period_label,
      consultancy_other_charges: existingInvoice.consultancy_other_charges,
      consultancy_include_in_total: existingInvoice.consultancy_include_in_total,
      declaration: existingInvoice.declaration,
      notes: existingInvoice.notes,
      terms_and_conditions: existingInvoice.terms_and_conditions,
      items:
        existingInvoice.items && existingInvoice.items.length > 0
          ? existingInvoice.items.map((it, idx) => ({
              ...it,
              sort_order: idx + 1,
              standard_salary: it.standard_salary ?? "",
            }))
          : [makeEmptyItem(1)],
    });
    if (existingInvoice.supplier_logo_url) {
      setLogoPreviewUrl(existingInvoice.supplier_logo_url);
    }
    setAutoLoadedDefaults(true);
  }, [existingInvoice]);

  // Prepopulate default supplier profile & bank account on new invoice
  useEffect(() => {
    if (id || autoLoadedDefaults) return;
    const defaultBp = businessProfiles.find((b) => b.is_default) || businessProfiles[0];
    const defaultBank = bankAccounts.find((b) => b.is_default) || bankAccounts[0];
    if (!defaultBp && !defaultBank) return;

    setForm((prev) => ({
      ...prev,
      prefix: defaultBp?.default_invoice_prefix || prev.prefix,
      business_profile: defaultBp?.id || prev.business_profile,
      supplier_snapshot: defaultBp
        ? {
            brand_name: defaultBp.brand_name,
            legal_name: defaultBp.legal_name,
            gstin: defaultBp.gstin,
            pan: defaultBp.pan,
            address_line: defaultBp.address_line,
            city: defaultBp.city,
            district: defaultBp.district,
            state: defaultBp.state,
            state_code: defaultBp.state_code,
            pin_code: defaultBp.pin_code,
            country: defaultBp.country,
            email: defaultBp.email,
            phone: defaultBp.phone,
            website: defaultBp.website,
            signatory_name: defaultBp.signatory_name,
            signatory_designation: defaultBp.signatory_designation,
            tagline: defaultBp.tagline,
          }
        : prev.supplier_snapshot,
      declaration: defaultBp?.default_declaration || prev.declaration,
      bank_account: defaultBank?.id || prev.bank_account,
      bank_snapshot: defaultBank
        ? {
            account_holder_name: defaultBank.account_holder_name,
            account_number: defaultBank.account_number,
            bank_name: defaultBank.bank_name,
            branch: defaultBank.branch,
            ifsc_code: defaultBank.ifsc_code,
            account_type: defaultBank.account_type,
            upi_id: defaultBank.upi_id,
            payment_instructions: defaultBank.payment_instructions,
          }
        : prev.bank_snapshot,
    }));
    if (defaultBp?.logo_url) setLogoPreviewUrl(defaultBp.logo_url);
    setAutoLoadedDefaults(true);
  }, [id, autoLoadedDefaults, businessProfiles, bankAccounts]);

  // Fetch preview next invoice number when creating a new invoice
  useEffect(() => {
    if (id || form.invoice_number) return;
    let active = true;
    billingApi
      .getNextNumber(form.prefix || "SE", form.financial_year)
      .then((res) => {
        if (active) setForm((prev) => ({ ...prev, invoice_number: prev.invoice_number || res.invoice_number }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id, form.prefix, form.financial_year, form.invoice_number]);

  const totals = useMemo(
    () =>
      calculateLiveTotals({
        items: form.items,
        tax_treatment: form.tax_treatment,
        supply_type: form.supply_type,
        invoice_discount_type: form.invoice_discount_type,
        invoice_discount_value: form.invoice_discount_value,
        other_charges: form.other_charges,
        apply_round_off: form.apply_round_off,
        currency: form.currency,
        consultancy_enabled: form.consultancy_enabled,
        consultancy_method: form.consultancy_method,
        standard_salary_total: form.standard_salary_total,
        consultancy_fee_value: form.consultancy_fee_value,
        consultancy_percentage: form.consultancy_percentage,
        consultancy_applicable_days: form.consultancy_applicable_days,
        consultancy_billing_period_days: form.consultancy_billing_period_days,
        consultancy_other_charges: form.consultancy_other_charges,
        consultancy_include_in_total: form.consultancy_include_in_total,
      }),
    [form]
  );

  const flash = (type: "ok" | "err", text: string) => {
    setStatusMsg({ type, text });
    setTimeout(() => setStatusMsg(null), 5000);
  };

  const updateSupplier = (field: keyof SupplierSnapshot, value: string) => {
    setForm((p) => ({ ...p, supplier_snapshot: { ...p.supplier_snapshot, [field]: value } }));
  };

  const updateClient = (field: keyof ClientSnapshot, value: string) => {
    setForm((p) => ({ ...p, client_snapshot: { ...p.client_snapshot, [field]: value } }));
  };

  const updateBank = (field: keyof BankSnapshot, value: string) => {
    setForm((p) => ({ ...p, bank_snapshot: { ...p.bank_snapshot, [field]: value } }));
  };

  const updateItem = (idx: number, patch: Partial<InvoiceLineItem>) => {
    setForm((p) => {
      const next = [...p.items];
      next[idx] = { ...next[idx], ...patch };
      return { ...p, items: next };
    });
  };

  const addItem = () => {
    setForm((p) => ({ ...p, items: [...p.items, makeEmptyItem(p.items.length + 1)] }));
  };

  const removeItem = (idx: number) => {
    setForm((p) => {
      if (p.items.length <= 1) return p;
      const next = p.items.filter((_, i) => i !== idx).map((it, i) => ({ ...it, sort_order: i + 1 }));
      return { ...p, items: next };
    });
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    setForm((p) => {
      const target = idx + dir;
      if (target < 0 || target >= p.items.length) return p;
      const next = [...p.items];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...p, items: next.map((it, i) => ({ ...it, sort_order: i + 1 })) };
    });
  };

  const handleSaveBusinessProfile = async () => {
    if (!form.supplier_snapshot.brand_name.trim() || !form.supplier_snapshot.address_line.trim()) {
      flash("err", "Please enter Brand Name and Address before saving the business profile.");
      return;
    }
    try {
      const saved = await billingApi.saveBusinessProfile(
        {
          ...form.supplier_snapshot,
          default_declaration: form.declaration,
          default_invoice_prefix: form.prefix || "SE",
          is_default: true,
        },
        pendingLogoFile,
        form.business_profile || undefined
      );
      setForm((p) => ({ ...p, business_profile: saved.id }));
      setPendingLogoFile(null);
      if (saved.logo_url) setLogoPreviewUrl(saved.logo_url);
      queryClient.invalidateQueries({ queryKey: ["billing", "business-profiles"] });
      flash("ok", `Business profile "${saved.brand_name}" saved for reuse.`);
    } catch {
      flash("err", "Could not save business profile. Check logo format (PNG/JPG/WEBP, max 2 MB).");
    }
  };

  const handleSaveClient = async () => {
    if (!form.client_snapshot.organisation_name.trim() || !form.client_snapshot.billing_address.trim()) {
      flash("err", "Please enter Client Organisation Name and Billing Address first.");
      return;
    }
    try {
      const saved = await billingApi.saveClient(form.client_snapshot, form.client || undefined);
      setForm((p) => ({ ...p, client: saved.id }));
      queryClient.invalidateQueries({ queryKey: ["billing", "clients"] });
      flash("ok", `Client "${saved.organisation_name}" saved to directory.`);
    } catch {
      flash("err", "Could not save client details.");
    }
  };

  const handleSaveBank = async () => {
    if (
      !form.bank_snapshot.account_holder_name.trim() ||
      !form.bank_snapshot.account_number.trim() ||
      !form.bank_snapshot.ifsc_code.trim()
    ) {
      flash("err", "Please enter Account Holder, Account Number, and IFSC Code first.");
      return;
    }
    try {
      const saved = await billingApi.saveBankAccount(
        {
          ...form.bank_snapshot,
          account_type: (form.bank_snapshot.account_type as "CURRENT" | "SAVINGS" | "OD" | "OTHER") || "CURRENT",
          business_profile: form.business_profile,
          is_default: bankAccounts.length === 0,
        },
        form.bank_account || undefined
      );
      setForm((p) => ({ ...p, bank_account: saved.id }));
      queryClient.invalidateQueries({ queryKey: ["billing", "bank-accounts"] });
      flash("ok", `Bank account "${saved.bank_name}" saved for reuse.`);
    } catch {
      flash("err", "Could not save bank account.");
    }
  };

  const persistDraft = async () => {
    if (form.items.length === 0) {
      throw new Error("Add at least one service item.");
    }
    if (form.id) {
      return billingApi.updateInvoice(form.id, form);
    }
    return billingApi.createInvoice(form);
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      const saved = await persistDraft();
      setForm((p) => ({ ...p, id: saved.id, invoice_number: saved.invoice_number }));
      queryClient.invalidateQueries({ queryKey: ["billing"] });
      flash("ok", `Draft ${saved.invoice_number} saved.`);
      if (!id) navigate(`/admin/invoices/${saved.id}/edit`, { replace: true });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } }; message?: string })?.response?.data?.detail
        || (err as Error)?.message
        || "Could not save draft invoice.";
      flash("err", msg);
    } finally {
      setSaving(false);
    }
  };

  const handleGenerate = async () => {
    if (!form.supplier_snapshot.brand_name.trim()) {
      flash("err", "Supplier brand name is required before generating.");
      setActiveStep("supplier");
      return;
    }
    if (!form.client_snapshot.organisation_name.trim()) {
      flash("err", "Client organisation name is required before generating.");
      setActiveStep("client");
      return;
    }
    setGenerating(true);
    try {
      const saved = await persistDraft();
      const generated = await billingApi.generateInvoice(saved.id);
      queryClient.invalidateQueries({ queryKey: ["billing"] });
      await billingApi.downloadPdf(generated.id, generated.invoice_number);
      flash("ok", `Invoice ${generated.invoice_number} generated and PDF downloaded.`);
      navigate("/admin/invoices");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } }; message?: string })?.response?.data?.detail
        || (err as Error)?.message
        || "Failed to generate invoice.";
      flash("err", msg);
    } finally {
      setGenerating(false);
    }
  };

  const stepIndex = STEPS.findIndex((s) => s.id === activeStep);

  return (
    <AdminLayout
      title={id ? `Edit Draft ${form.invoice_number || ""}` : "Create New Invoice"}
      subtitle="Build professional ERP-grade invoices with live A4 preview and instant PDF generation."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/admin/invoices")}
            className="cursor-pointer"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Back
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={saving || generating}
            onClick={handleSaveDraft}
            className="cursor-pointer"
          >
            <Save className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {saving ? "Saving..." : "Save Draft"}
          </Button>
          <Button
            size="sm"
            disabled={saving || generating}
            onClick={handleGenerate}
            className="cursor-pointer bg-[#102A43] text-white hover:bg-[#1a3d5e]"
          >
            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {generating ? "Generating..." : "Generate & Download PDF"}
          </Button>
        </div>
      }
    >
      {statusMsg && (
        <div
          role="status"
          className={`mb-4 flex items-center justify-between rounded-sm border px-4 py-2.5 text-sm font-medium ${
            statusMsg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <span>{statusMsg.text}</span>
          <button type="button" onClick={() => setStatusMsg(null)} className="cursor-pointer p-1" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Mobile Form / Preview Toggle */}
      <div className="mb-4 flex rounded-sm border border-[#E2E8F0] bg-white p-1 xl:hidden">
        <button
          type="button"
          onClick={() => setMobileTab("form")}
          className={`flex-1 cursor-pointer rounded-sm py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
            mobileTab === "form" ? "bg-[#102A43] text-white" : "text-slate-600"
          }`}
        >
          Edit Form
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("preview")}
          className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-sm py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
            mobileTab === "preview" ? "bg-[#102A43] text-white" : "text-slate-600"
          }`}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Live Preview
        </button>
      </div>

      {/* Desktop Split Screen */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT: Multi-Section Smart Form */}
        <div className={`${mobileTab === "preview" ? "hidden xl:block" : "block"} xl:col-span-6`}>
          {/* Progress Stepper */}
          <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-sm border border-[#E2E8F0] bg-white p-2 sm:grid-cols-6">
            {STEPS.map((st, idx) => {
              const Icon = st.icon;
              const isActive = st.id === activeStep;
              const isDone = idx < stepIndex;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setActiveStep(st.id)}
                  className={`flex cursor-pointer flex-col items-center gap-1 rounded-sm px-2 py-2 text-center transition-colors ${
                    isActive
                      ? "bg-[#102A43] text-white"
                      : isDone
                        ? "bg-[#F4F7FA] text-[#102A43] hover:bg-slate-200/70"
                        : "text-slate-500 hover:bg-slate-50"
                  }`}
                >
                  <span className="flex h-5 w-5 items-center justify-center">
                    {isDone && !isActive ? (
                      <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </span>
                  <span className="text-[10px] font-bold leading-tight">{st.label}</span>
                </button>
              );
            })}
          </div>

          <Card className="rounded-sm border-[#E2E8F0] bg-white shadow-none">
            <CardContent className="p-5 sm:p-6">
              {/* SECTION A: Invoice Information */}
              {activeStep === "info" && (
                <div className="space-y-4">
                  <div className="border-b border-[#E2E8F0] pb-2">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#102A43]">
                      Section A: Invoice Information
                    </h3>
                    <p className="text-xs text-slate-500">
                      Unique invoice numbering, dates, supply place, and currency.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Number Prefix</label>
                      <Input
                        value={form.prefix}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""),
                            invoice_number: id ? p.invoice_number : "",
                          }))
                        }
                        placeholder="SE"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Invoice Number</label>
                      <Input
                        value={form.invoice_number}
                        onChange={(e) => setForm((p) => ({ ...p, invoice_number: e.target.value }))}
                        placeholder="SE/2026-27/001"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Invoice Date</label>
                      <Input
                        type="date"
                        value={form.invoice_date}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            invoice_date: e.target.value,
                            financial_year: currentFinancialYear(e.target.value),
                          }))
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Due Date</label>
                      <Input
                        type="date"
                        value={form.due_date}
                        onChange={(e) => setForm((p) => ({ ...p, due_date: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Financial Year</label>
                      <Input
                        value={form.financial_year}
                        onChange={(e) => setForm((p) => ({ ...p, financial_year: e.target.value }))}
                        placeholder="2026-27"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Invoice Type</label>
                      <select
                        value={form.invoice_type}
                        onChange={(e) => setForm((p) => ({ ...p, invoice_type: e.target.value as InvoiceType }))}
                        className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm"
                      >
                        <option value="CONSULTANCY">Consultancy Invoice</option>
                        <option value="TAX_INVOICE">Tax Invoice</option>
                        <option value="BILL_OF_SUPPLY">Bill of Supply</option>
                        <option value="PROFORMA">Proforma Invoice</option>
                        <option value="CREDIT_NOTE">Credit Note</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Place of Supply</label>
                      <select
                        value={form.place_of_supply}
                        onChange={(e) => {
                          const st = INDIAN_STATES.find((s) => s.name === e.target.value);
                          setForm((p) => ({
                            ...p,
                            place_of_supply: e.target.value,
                            place_of_supply_state_code: st?.code || p.place_of_supply_state_code,
                          }));
                        }}
                        className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm"
                      >
                        {INDIAN_STATES.map((s) => (
                          <option key={s.code} value={s.name}>
                            {s.name} ({s.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Currency</label>
                      <select
                        value={form.currency}
                        onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value }))}
                        className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm"
                      >
                        <option value="INR">INR (₹)</option>
                        <option value="USD">USD ($)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Reference No. (optional)</label>
                      <Input
                        value={form.reference_number}
                        onChange={(e) => setForm((p) => ({ ...p, reference_number: e.target.value }))}
                        placeholder="PO / Agreement / Ref #"
                      />
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={form.reverse_charge}
                          onChange={(e) => setForm((p) => ({ ...p, reverse_charge: e.target.checked }))}
                          className="h-4 w-4 accent-[#102A43]"
                        />
                        Reverse Charge Applicable
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION B: Supplier Information */}
              {activeStep === "supplier" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2">
                    <div>
                      <h3 className="text-sm font-bold uppercase tracking-wider text-[#102A43]">
                        Section B: Supplier Information (Issued By)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Save your profile to reuse across all future invoices.
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={handleSaveBusinessProfile} className="cursor-pointer">
                      <Save className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Save Profile
                    </Button>
                  </div>

                  {businessProfiles.length > 0 && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Load Saved Business Profile
                      </label>
                      <select
                        value={form.business_profile || ""}
                        onChange={(e) => {
                          const found = businessProfiles.find((b) => b.id === e.target.value);
                          if (!found) return;
                          setForm((p) => ({
                            ...p,
                            business_profile: found.id,
                            prefix: found.default_invoice_prefix || p.prefix,
                            declaration: found.default_declaration || p.declaration,
                            supplier_snapshot: {
                              brand_name: found.brand_name,
                              legal_name: found.legal_name,
                              gstin: found.gstin,
                              pan: found.pan,
                              address_line: found.address_line,
                              city: found.city,
                              district: found.district,
                              state: found.state,
                              state_code: found.state_code,
                              pin_code: found.pin_code,
                              country: found.country,
                              email: found.email,
                              phone: found.phone,
                              website: found.website,
                              signatory_name: found.signatory_name,
                              signatory_designation: found.signatory_designation,
                              tagline: found.tagline,
                            },
                          }));
                          setLogoPreviewUrl(found.logo_url || null);
                        }}
                        className="h-10 w-full rounded-md border border-[#E2E8F0] bg-[#F4F7FA] px-3 text-sm font-medium text-[#102A43]"
                      >
                        <option value="">-- Select Saved Profile --</option>
                        {businessProfiles.map((bp) => (
                          <option key={bp.id} value={bp.id}>
                            {bp.brand_name} ({bp.legal_name}){bp.is_default ? " — Default" : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Brand / Business Name *</label>
                      <Input value={form.supplier_snapshot.brand_name} onChange={(e) => updateSupplier("brand_name", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Legal Business Name *</label>
                      <Input value={form.supplier_snapshot.legal_name} onChange={(e) => updateSupplier("legal_name", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">GSTIN (optional)</label>
                      <Input value={form.supplier_snapshot.gstin} onChange={(e) => updateSupplier("gstin", e.target.value.toUpperCase())} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">PAN (optional)</label>
                      <Input value={form.supplier_snapshot.pan} onChange={(e) => updateSupplier("pan", e.target.value.toUpperCase())} />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Complete Address *</label>
                      <Textarea rows={2} value={form.supplier_snapshot.address_line} onChange={(e) => updateSupplier("address_line", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">City</label>
                      <Input value={form.supplier_snapshot.city} onChange={(e) => updateSupplier("city", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">District</label>
                      <Input value={form.supplier_snapshot.district} onChange={(e) => updateSupplier("district", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">State</label>
                      <Input value={form.supplier_snapshot.state} onChange={(e) => updateSupplier("state", e.target.value)} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">State Code</label>
                        <Input value={form.supplier_snapshot.state_code} onChange={(e) => updateSupplier("state_code", e.target.value)} />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">PIN Code</label>
                        <Input value={form.supplier_snapshot.pin_code} onChange={(e) => updateSupplier("pin_code", e.target.value)} />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
                      <Input type="email" value={form.supplier_snapshot.email} onChange={(e) => updateSupplier("email", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Phone</label>
                      <Input value={form.supplier_snapshot.phone} onChange={(e) => updateSupplier("phone", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Website (optional)</label>
                      <Input value={form.supplier_snapshot.website} onChange={(e) => updateSupplier("website", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Business Logo (PNG/JPG, max 2MB)</label>
                      <label className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 text-xs font-medium text-[#102A43] hover:bg-slate-100">
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{pendingLogoFile ? pendingLogoFile.name : "Upload Logo"}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setPendingLogoFile(file);
                            setLogoPreviewUrl(URL.createObjectURL(file));
                          }}
                        />
                      </label>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Signatory Name</label>
                      <Input value={form.supplier_snapshot.signatory_name} onChange={(e) => updateSupplier("signatory_name", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Designation</label>
                      <Input value={form.supplier_snapshot.signatory_designation} onChange={(e) => updateSupplier("signatory_designation", e.target.value)} />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Footer Tagline</label>
                      <Input
                        value={form.supplier_snapshot.tagline}
                        onChange={(e) => updateSupplier("tagline", e.target.value)}
                        placeholder="COMPLETE EDUCATIONAL SOLUTIONS • EMPOWERING EDUCATION"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION C: Billed To (Client) */}
              {activeStep === "client" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2">
                    <div>
                      <h3 className="text-sm font-bold uppercase tracking-wider text-[#102A43]">
                        Section C: Billed To (Client Details)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Select an existing client or save a new one to the directory.
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={handleSaveClient} className="cursor-pointer">
                      <Save className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Save Client
                    </Button>
                  </div>

                  {clients.length > 0 && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Select Existing Client
                      </label>
                      <select
                        value={form.client || ""}
                        onChange={(e) => {
                          const found = clients.find((c) => c.id === e.target.value);
                          if (!found) return;
                          setForm((p) => ({
                            ...p,
                            client: found.id,
                            place_of_supply: found.state || p.place_of_supply,
                            place_of_supply_state_code: found.state_code || p.place_of_supply_state_code,
                            client_snapshot: {
                              organisation_name: found.organisation_name,
                              legal_name: found.legal_name,
                              contact_person: found.contact_person,
                              gstin: found.gstin,
                              email: found.email,
                              phone: found.phone,
                              billing_address: found.billing_address,
                              city: found.city,
                              district: found.district,
                              state: found.state,
                              state_code: found.state_code,
                              pin_code: found.pin_code,
                              country: found.country,
                              affiliation_number: found.affiliation_number,
                              organization_type: found.organization_type,
                            },
                          }));
                        }}
                        className="h-10 w-full rounded-md border border-[#E2E8F0] bg-[#F4F7FA] px-3 text-sm font-medium text-[#102A43]"
                      >
                        <option value="">-- Choose from Client Directory --</option>
                        {clients.map((cl) => (
                          <option key={cl.id} value={cl.id}>
                            {cl.organisation_name}
                            {cl.city ? ` — ${cl.city}` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Client / Organisation Name *</label>
                      <Input value={form.client_snapshot.organisation_name} onChange={(e) => updateClient("organisation_name", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Legal Name (optional)</label>
                      <Input value={form.client_snapshot.legal_name} onChange={(e) => updateClient("legal_name", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Represented By / Contact Person</label>
                      <Input value={form.client_snapshot.contact_person} onChange={(e) => updateClient("contact_person", e.target.value)} placeholder="e.g. The President / Principal" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Client GSTIN (optional)</label>
                      <Input value={form.client_snapshot.gstin} onChange={(e) => updateClient("gstin", e.target.value.toUpperCase())} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Affiliation Number (optional)</label>
                      <Input value={form.client_snapshot.affiliation_number} onChange={(e) => updateClient("affiliation_number", e.target.value)} placeholder="e.g. CBSE (Nursery to Grade 10)" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Organization Type</label>
                      <Input value={form.client_snapshot.organization_type} onChange={(e) => updateClient("organization_type", e.target.value)} placeholder="e.g. School / College / Trust" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Billing Address *</label>
                      <Textarea rows={2} value={form.client_snapshot.billing_address} onChange={(e) => updateClient("billing_address", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">City</label>
                      <Input value={form.client_snapshot.city} onChange={(e) => updateClient("city", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">State</label>
                      <Input value={form.client_snapshot.state} onChange={(e) => updateClient("state", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
                      <Input type="email" value={form.client_snapshot.email} onChange={(e) => updateClient("email", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Phone</label>
                      <Input value={form.client_snapshot.phone} onChange={(e) => updateClient("phone", e.target.value)} />
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION D: Dynamic Line Items */}
              {activeStep === "items" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                    <div>
                      <h3 className="text-sm font-bold uppercase tracking-wider text-[#102A43]">
                        Section D: Service Items
                      </h3>
                      <p className="text-xs text-slate-500">
                        Add recruitment placements or generic service line items.
                      </p>
                    </div>
                    <Button size="sm" onClick={addItem} className="cursor-pointer bg-[#102A43] text-white hover:bg-[#1a3d5e]">
                      <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Add Item
                    </Button>
                  </div>

                  <div className="space-y-4">
                    {form.items.map((item, idx) => {
                      const comp = totals.items[idx];
                      return (
                        <div key={idx} className="rounded-sm border border-[#D9E2EC] bg-[#FAFBFD] p-4">
                          <div className="mb-3 flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
                              Item #{idx + 1}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveItem(idx, -1)}
                                title="Move Up"
                                aria-label="Move item up"
                                className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === form.items.length - 1}
                                onClick={() => moveItem(idx, 1)}
                                title="Move Down"
                                aria-label="Move item down"
                                className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={form.items.length <= 1}
                                onClick={() => removeItem(idx)}
                                title="Remove Item"
                                aria-label="Remove item"
                                className="cursor-pointer rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-30"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Service Category
                              </label>
                              <Input
                                value={item.service_category}
                                onChange={(e) => updateItem(idx, { service_category: e.target.value })}
                                placeholder="e.g. Teacher Recruitment Service"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Service Description (multi-line supported)
                              </label>
                              <Textarea
                                rows={2}
                                value={item.description}
                                onChange={(e) => updateItem(idx, { description: e.target.value })}
                                placeholder="Detailed description of service provided..."
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Candidate Name (optional)
                              </label>
                              <Input
                                value={item.candidate_name}
                                onChange={(e) => updateItem(idx, { candidate_name: e.target.value })}
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Position / Designation (optional)
                              </label>
                              <Input
                                value={item.position}
                                onChange={(e) => updateItem(idx, { position: e.target.value })}
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Experience (optional)
                              </label>
                              <Input
                                value={item.experience}
                                onChange={(e) => updateItem(idx, { experience: e.target.value })}
                                placeholder="e.g. 3+ Years"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Date of Joining (optional)
                              </label>
                              <Input
                                type="date"
                                value={item.date_of_joining || ""}
                                onChange={(e) => updateItem(idx, { date_of_joining: e.target.value || null })}
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Standard Salary (optional, ₹)
                              </label>
                              <Input
                                type="number"
                                step="0.01"
                                value={item.standard_salary ?? ""}
                                onChange={(e) => updateItem(idx, { standard_salary: e.target.value })}
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                SAC / HSN Code
                              </label>
                              <Input
                                value={item.sac_hsn_code}
                                onChange={(e) => updateItem(idx, { sac_hsn_code: e.target.value })}
                                placeholder="998512"
                              />
                            </div>
                          </div>

                          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#E2E8F0] pt-3 sm:grid-cols-4">
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Qty</label>
                              <Input
                                type="number"
                                step="0.01"
                                min="0.01"
                                value={item.quantity}
                                onChange={(e) => updateItem(idx, { quantity: e.target.value })}
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Unit Price (₹)</label>
                              <Input
                                type="number"
                                step="0.01"
                                min="0"
                                value={item.unit_price}
                                onChange={(e) => updateItem(idx, { unit_price: e.target.value })}
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Discount (₹)</label>
                              <Input
                                type="number"
                                step="0.01"
                                min="0"
                                value={item.discount_amount}
                                onChange={(e) => updateItem(idx, { discount_amount: e.target.value })}
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Tax Rate (%)</label>
                              <Input
                                type="number"
                                step="0.01"
                                min="0"
                                disabled={form.tax_treatment === "EXEMPT" || form.tax_treatment === "ZERO_RATED"}
                                value={item.tax_rate}
                                onChange={(e) => updateItem(idx, { tax_rate: e.target.value })}
                              />
                            </div>
                          </div>

                          <div className="mt-2.5 flex justify-end gap-4 text-[11px] text-slate-600">
                            <span>Base: <strong className="tabular-nums text-[#102A43]">₹{formatINR(comp?.base_value || 0)}</strong></span>
                            <span>Tax: <strong className="tabular-nums text-[#102A43]">₹{formatINR(comp?.tax_amount || 0)}</strong></span>
                            <span>Total: <strong className="tabular-nums text-[#102A43]">₹{formatINR(comp?.total_amount || 0)}</strong></span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SECTION E: Tax, Discounts & Consultancy Charges */}
              {activeStep === "charges" && (
                <div className="space-y-5">
                  <div className="border-b border-[#E2E8F0] pb-2">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#102A43]">
                      Section E: Taxes, Discounts &amp; Consultancy Charges
                    </h3>
                    <p className="text-xs text-slate-500">
                      Configure GST treatment, supply type, round off, and optional consultancy fee details.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Tax Treatment</label>
                      <select
                        value={form.tax_treatment}
                        onChange={(e) => setForm((p) => ({ ...p, tax_treatment: e.target.value as TaxTreatment }))}
                        className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm"
                      >
                        <option value="EXEMPT">Tax Exempt (0%)</option>
                        <option value="ZERO_RATED">Zero Rated (0%)</option>
                        <option value="EXCLUSIVE">GST Exclusive (Add tax on top)</option>
                        <option value="INCLUSIVE">GST Inclusive (Extract tax from price)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Supply Type</label>
                      <select
                        value={form.supply_type}
                        onChange={(e) => setForm((p) => ({ ...p, supply_type: e.target.value as SupplyType }))}
                        disabled={form.tax_treatment === "EXEMPT" || form.tax_treatment === "ZERO_RATED"}
                        className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm disabled:opacity-50"
                      >
                        <option value="INTRA_STATE">Intra-State (CGST + SGST)</option>
                        <option value="INTER_STATE">Inter-State (IGST)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Invoice Discount Type</label>
                      <select
                        value={form.invoice_discount_type}
                        onChange={(e) => setForm((p) => ({ ...p, invoice_discount_type: e.target.value as DiscountType }))}
                        className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm"
                      >
                        <option value="FIXED">Fixed Amount (₹)</option>
                        <option value="PERCENT">Percentage (%)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Discount Value</label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.invoice_discount_value}
                        onChange={(e) => setForm((p) => ({ ...p, invoice_discount_value: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Other Charges Label</label>
                      <Input
                        value={form.other_charges_label}
                        onChange={(e) => setForm((p) => ({ ...p, other_charges_label: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Other Charges Amount (₹)</label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.other_charges}
                        onChange={(e) => setForm((p) => ({ ...p, other_charges: e.target.value }))}
                      />
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.apply_round_off}
                      onChange={(e) => setForm((p) => ({ ...p, apply_round_off: e.target.checked }))}
                      className="h-4 w-4 accent-[#102A43]"
                    />
                    Round off Grand Total to nearest Rupee
                  </label>

                  {/* Consultancy / Recruitment Charges Panel */}
                  <div className="rounded-sm border border-[#D6A84F] bg-[#FCF9F0] p-4">
                    <label className="flex cursor-pointer items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
                        Optional Consultancy / Recruitment Charges Block
                      </span>
                      <input
                        type="checkbox"
                        checked={form.consultancy_enabled}
                        onChange={(e) => setForm((p) => ({ ...p, consultancy_enabled: e.target.checked }))}
                        className="h-4 w-4 accent-[#102A43]"
                      />
                    </label>

                    {form.consultancy_enabled && (
                      <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[11px] font-semibold text-slate-700">Section Label</label>
                          <Input
                            value={form.consultancy_label}
                            onChange={(e) => setForm((p) => ({ ...p, consultancy_label: e.target.value }))}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-700">Calculation Method</label>
                          <select
                            value={form.consultancy_method}
                            onChange={(e) =>
                              setForm((p) => ({ ...p, consultancy_method: e.target.value as ConsultancyMethod }))
                            }
                            className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm"
                          >
                            <option value="FIXED">Fixed Amount</option>
                            <option value="PERCENTAGE">Percentage of Salary</option>
                            <option value="PER_DAY">Per-Day Calculation</option>
                            <option value="CUSTOM">Custom Amount</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-700">Standard Salary Total (₹)</label>
                          <Input
                            type="number"
                            step="0.01"
                            value={form.standard_salary_total}
                            onChange={(e) => setForm((p) => ({ ...p, standard_salary_total: e.target.value }))}
                            placeholder="Auto-sums item salaries if 0"
                          />
                        </div>
                        {form.consultancy_method === "PERCENTAGE" ? (
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-slate-700">Percentage (%)</label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.consultancy_percentage}
                              onChange={(e) => setForm((p) => ({ ...p, consultancy_percentage: e.target.value }))}
                            />
                          </div>
                        ) : (
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-slate-700">Fee Value Base (₹)</label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.consultancy_fee_value}
                              onChange={(e) => setForm((p) => ({ ...p, consultancy_fee_value: e.target.value }))}
                            />
                          </div>
                        )}
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-700">Billing Period Label</label>
                          <Input
                            value={form.consultancy_billing_period_label}
                            onChange={(e) => setForm((p) => ({ ...p, consultancy_billing_period_label: e.target.value }))}
                            placeholder="e.g. 1 Month / 20 Days"
                          />
                        </div>
                        {form.consultancy_method === "PER_DAY" && (
                          <>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-700">Applicable Days</label>
                              <Input
                                type="number"
                                value={form.consultancy_applicable_days}
                                onChange={(e) => setForm((p) => ({ ...p, consultancy_applicable_days: e.target.value }))}
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-700">Period Days (e.g. 30)</label>
                              <Input
                                type="number"
                                value={form.consultancy_billing_period_days}
                                onChange={(e) => setForm((p) => ({ ...p, consultancy_billing_period_days: e.target.value }))}
                              />
                            </div>
                          </>
                        )}
                        <div className="sm:col-span-2">
                          <label className="flex cursor-pointer items-center gap-2 text-xs text-[#243B53]">
                            <input
                              type="checkbox"
                              checked={form.consultancy_include_in_total}
                              onChange={(e) => setForm((p) => ({ ...p, consultancy_include_in_total: e.target.checked }))}
                              className="h-4 w-4 accent-[#102A43]"
                            />
                            Add calculated consultancy fee separately to invoice total (leave unchecked if already in line items)
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SECTION F: Bank Details & Declaration */}
              {activeStep === "bank" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2">
                    <div>
                      <h3 className="text-sm font-bold uppercase tracking-wider text-[#102A43]">
                        Section F: Bank Account Details &amp; Declaration
                      </h3>
                      <p className="text-xs text-slate-500">
                        Select or save bank accounts for invoice payment instructions.
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={handleSaveBank} className="cursor-pointer">
                      <Save className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Save Bank
                    </Button>
                  </div>

                  {bankAccounts.length > 0 && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Select Saved Bank Account
                      </label>
                      <select
                        value={form.bank_account || ""}
                        onChange={(e) => {
                          const found = bankAccounts.find((b) => b.id === e.target.value);
                          if (!found) return;
                          setForm((p) => ({
                            ...p,
                            bank_account: found.id,
                            bank_snapshot: {
                              account_holder_name: found.account_holder_name,
                              account_number: found.account_number,
                              bank_name: found.bank_name,
                              branch: found.branch,
                              ifsc_code: found.ifsc_code,
                              account_type: found.account_type,
                              upi_id: found.upi_id,
                              payment_instructions: found.payment_instructions,
                            },
                          }));
                        }}
                        className="h-10 w-full rounded-md border border-[#E2E8F0] bg-[#F4F7FA] px-3 text-sm font-medium text-[#102A43]"
                      >
                        <option value="">-- Choose Saved Bank Account --</option>
                        {bankAccounts.map((bk) => (
                          <option key={bk.id} value={bk.id}>
                            {bk.bank_name} — {bk.account_holder_name} ({bk.ifsc_code})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Account Holder Name</label>
                      <Input value={form.bank_snapshot.account_holder_name} onChange={(e) => updateBank("account_holder_name", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Account Number</label>
                      <Input value={form.bank_snapshot.account_number} onChange={(e) => updateBank("account_number", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Bank Name</label>
                      <Input value={form.bank_snapshot.bank_name} onChange={(e) => updateBank("bank_name", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Branch</label>
                      <Input value={form.bank_snapshot.branch} onChange={(e) => updateBank("branch", e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">IFSC Code</label>
                      <Input value={form.bank_snapshot.ifsc_code} onChange={(e) => updateBank("ifsc_code", e.target.value.toUpperCase())} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">UPI ID (optional)</label>
                      <Input value={form.bank_snapshot.upi_id} onChange={(e) => updateBank("upi_id", e.target.value)} />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Payment Instructions</label>
                      <Input value={form.bank_snapshot.payment_instructions} onChange={(e) => updateBank("payment_instructions", e.target.value)} />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Declaration</label>
                      <Textarea rows={2} value={form.declaration} onChange={(e) => setForm((p) => ({ ...p, declaration: e.target.value }))} />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Notes (optional)</label>
                      <Textarea rows={2} value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Terms &amp; Conditions (optional)</label>
                      <Textarea rows={2} value={form.terms_and_conditions} onChange={(e) => setForm((p) => ({ ...p, terms_and_conditions: e.target.value }))} />
                    </div>
                  </div>
                </div>
              )}

              {/* Step Footer Navigation */}
              <div className="mt-6 flex items-center justify-between border-t border-[#E2E8F0] pt-4">
                <Button
                  variant="outline"
                  disabled={stepIndex <= 0}
                  onClick={() => setActiveStep(STEPS[stepIndex - 1].id)}
                  className="cursor-pointer"
                >
                  Previous Step
                </Button>
                {stepIndex < STEPS.length - 1 ? (
                  <Button
                    onClick={() => setActiveStep(STEPS[stepIndex + 1].id)}
                    className="cursor-pointer bg-[#102A43] text-white hover:bg-[#1a3d5e]"
                  >
                    Next: {STEPS[stepIndex + 1].label}
                  </Button>
                ) : (
                  <Button
                    disabled={generating}
                    onClick={handleGenerate}
                    className="cursor-pointer bg-[#102A43] text-white hover:bg-[#1a3d5e]"
                  >
                    <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    {generating ? "Generating..." : "Generate & Download PDF"}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* RIGHT: Live A4 Preview */}
        <div className={`${mobileTab === "form" ? "hidden xl:block" : "block"} xl:col-span-6`}>
          <div className="sticky top-20 space-y-3">
            <div className="flex items-center justify-between rounded-sm border border-[#E2E8F0] bg-white px-4 py-2">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
                  Live A4 Preview
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setFullPreviewOpen(true)}
                className="cursor-pointer"
              >
                <Maximize2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Full Screen
              </Button>
            </div>
            <div className="max-h-[calc(100vh-160px)] overflow-y-auto rounded-sm bg-[#E6ECF2] p-3 sm:p-4">
              <InvoicePreview
                invoiceNumber={form.invoice_number}
                invoiceDate={form.invoice_date}
                dueDate={form.due_date}
                invoiceType={form.invoice_type}
                placeOfSupply={form.place_of_supply}
                placeOfSupplyStateCode={form.place_of_supply_state_code}
                currency={form.currency}
                reverseCharge={form.reverse_charge}
                referenceNumber={form.reference_number}
                supplier={form.supplier_snapshot}
                client={form.client_snapshot}
                bank={form.bank_snapshot}
                logoUrl={logoPreviewUrl}
                items={form.items}
                totals={totals}
                taxTreatment={form.tax_treatment}
                supplyType={form.supply_type}
                otherChargesLabel={form.other_charges_label}
                consultancyEnabled={form.consultancy_enabled}
                consultancyLabel={form.consultancy_label}
                consultancyMethod={form.consultancy_method}
                consultancyBillingPeriodLabel={form.consultancy_billing_period_label}
                consultancyApplicableDays={form.consultancy_applicable_days}
                consultancyBillingPeriodDays={form.consultancy_billing_period_days}
                consultancyIncludeInTotal={form.consultancy_include_in_total}
                declaration={form.declaration}
                notes={form.notes}
                termsAndConditions={form.terms_and_conditions}
                status="DRAFT"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Full Screen Preview Modal */}
      {fullPreviewOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Full Screen Invoice Preview"
        >
          <div className="mx-auto mb-3 flex w-full max-w-[820px] items-center justify-between rounded-sm bg-white px-4 py-2">
            <span className="text-sm font-bold text-[#102A43]">
              Full Screen Preview — {form.invoice_number || "Draft"}
            </span>
            <button
              type="button"
              onClick={() => setFullPreviewOpen(false)}
              aria-label="Close full screen preview"
              className="cursor-pointer rounded-sm border border-slate-200 p-1.5 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto pb-8">
            <InvoicePreview
              invoiceNumber={form.invoice_number}
              invoiceDate={form.invoice_date}
              dueDate={form.due_date}
              invoiceType={form.invoice_type}
              placeOfSupply={form.place_of_supply}
              placeOfSupplyStateCode={form.place_of_supply_state_code}
              currency={form.currency}
              reverseCharge={form.reverse_charge}
              referenceNumber={form.reference_number}
              supplier={form.supplier_snapshot}
              client={form.client_snapshot}
              bank={form.bank_snapshot}
              logoUrl={logoPreviewUrl}
              items={form.items}
              totals={totals}
              taxTreatment={form.tax_treatment}
              supplyType={form.supply_type}
              otherChargesLabel={form.other_charges_label}
              consultancyEnabled={form.consultancy_enabled}
              consultancyLabel={form.consultancy_label}
              consultancyMethod={form.consultancy_method}
              consultancyBillingPeriodLabel={form.consultancy_billing_period_label}
              consultancyApplicableDays={form.consultancy_applicable_days}
              consultancyBillingPeriodDays={form.consultancy_billing_period_days}
              consultancyIncludeInTotal={form.consultancy_include_in_total}
              declaration={form.declaration}
              notes={form.notes}
              termsAndConditions={form.terms_and_conditions}
              status="DRAFT"
            />
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
