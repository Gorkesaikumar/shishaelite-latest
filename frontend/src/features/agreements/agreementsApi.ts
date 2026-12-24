import { apiClient } from "@/lib/api/client";

export type AgreementType =
  | "MOU"
  | "SLA"
  | "SERVICE_AGREEMENT"
  | "RECRUITMENT_AGREEMENT"
  | "CONSULTANCY_AGREEMENT"
  | "PARTNERSHIP_AGREEMENT"
  | "VENDOR_AGREEMENT"
  | "CUSTOM";

export type AgreementStatus =
  | "DRAFT"
  | "GENERATED"
  | "SENT"
  | "VIEWED"
  | "AWAITING_SIGNATURE"
  | "PARTIALLY_SIGNED"
  | "SIGNED"
  | "EXPIRED"
  | "TERMINATED"
  | "CANCELLED"
  | "ARCHIVED";

export const AGREEMENT_TYPE_OPTIONS: Array<{ value: AgreementType; label: string }> = [
  { value: "MOU", label: "Memorandum of Understanding (MOU)" },
  { value: "SLA", label: "Service Level Agreement (SLA)" },
  { value: "SERVICE_AGREEMENT", label: "Service Agreement" },
  { value: "RECRUITMENT_AGREEMENT", label: "Recruitment Agreement" },
  { value: "CONSULTANCY_AGREEMENT", label: "Consultancy Agreement" },
  { value: "PARTNERSHIP_AGREEMENT", label: "Business Partnership Agreement" },
  { value: "VENDOR_AGREEMENT", label: "Vendor Agreement" },
  { value: "CUSTOM", label: "Custom Agreement" },
];

export const AGREEMENT_STATUS_META: Record<
  AgreementStatus,
  { label: string; badgeClass: string }
> = {
  DRAFT: { label: "Draft", badgeClass: "bg-slate-100 text-slate-700 border-slate-200" },
  GENERATED: { label: "Generated", badgeClass: "bg-sky-50 text-sky-800 border-sky-200" },
  SENT: { label: "Sent", badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200" },
  VIEWED: { label: "Viewed", badgeClass: "bg-cyan-50 text-cyan-800 border-cyan-200" },
  AWAITING_SIGNATURE: { label: "Awaiting Signature", badgeClass: "bg-amber-50 text-amber-800 border-amber-200" },
  PARTIALLY_SIGNED: { label: "Partially Signed", badgeClass: "bg-orange-50 text-orange-800 border-orange-200" },
  SIGNED: { label: "Signed", badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  EXPIRED: { label: "Expired", badgeClass: "bg-rose-50 text-rose-800 border-rose-200" },
  TERMINATED: { label: "Terminated", badgeClass: "bg-red-50 text-red-800 border-red-200" },
  CANCELLED: { label: "Cancelled", badgeClass: "bg-zinc-100 text-zinc-600 border-zinc-200" },
  ARCHIVED: { label: "Archived", badgeClass: "bg-slate-100 text-slate-500 border-slate-200" },
};

export interface AgreementParty {
  id?: string;
  party_role: "PARTY_A" | "PARTY_B";
  display_name: string;
  legal_name: string;
  organization_type: string;
  affiliation_number: string;
  address: string;
  city: string;
  district: string;
  state: string;
  pin_code: string;
  country: string;
  gstin: string;
  pan: string;
  email: string;
  phone: string;
  website: string;
  representative_name: string;
  representative_designation: string;
}

export interface AgreementClause {
  id?: string;
  clause_number: string;
  title: string;
  content: string;
  is_mandatory: boolean;
  is_highlighted: boolean;
  display_order: number;
}

export interface AgreementSignature {
  id?: string;
  party_role: "PARTY_A" | "PARTY_B" | "WITNESS_1" | "WITNESS_2";
  signatory_name: string;
  designation: string;
  signature_date?: string | null;
  has_signature_image?: boolean;
  has_seal_image?: boolean;
  signature_image_url?: string | null;
  seal_image_url?: string | null;
  is_signed?: boolean;
  signed_at?: string | null;
}

export interface CommercialTerms {
  fee_structure?: string;
  professional_fee_description?: string;
  payment_due_days?: string;
  payment_milestones?: string;
  advance_payment?: string;
  payment_mode?: string;
  late_payment_terms?: string;
  replacement_period?: string;
  replacement_reasons?: string;
  replacement_count?: string;
  replacement_conditions?: string;
  replacement_exclusions?: string;
  non_solicitation_period?: string;
  confidentiality_period?: string;
  notice_period?: string;
}

export interface Agreement {
  id: string;
  agreement_number: string;
  prefix?: string;
  title: string;
  agreement_type: AgreementType;
  agreement_type_display?: string;
  document_date: string;
  effective_date: string;
  expiry_date?: string | null;
  duration_label: string;
  reference_number: string;
  version_number: string;
  governing_state: string;
  governing_country: string;
  language: string;
  financial_year?: string;
  intro_statement: string;
  business_profile?: string | null;
  client?: string | null;
  bank_account?: string | null;
  template?: string | null;
  parent_agreement?: string | null;
  commercial_terms: CommercialTerms;
  signature_placement: "INLINE" | "DEDICATED_PAGE";
  legal_disclaimer_acknowledged: boolean;
  status: AgreementStatus;
  is_locked: boolean;
  has_pdf: boolean;
  logo_url?: string | null;
  versions_count?: number;
  generated_at?: string | null;
  sent_at?: string | null;
  signed_at?: string | null;
  cancelled_at?: string | null;
  cancellation_reason?: string;
  parties: AgreementParty[];
  clauses: AgreementClause[];
  signatures: AgreementSignature[];
  created_at: string;
  updated_at: string;
}

export interface AgreementListItem {
  id: string;
  agreement_number: string;
  title: string;
  agreement_type: AgreementType;
  agreement_type_display: string;
  party_a_name: string;
  party_b_name: string;
  document_date: string;
  effective_date: string;
  expiry_date?: string | null;
  version_number: string;
  status: AgreementStatus;
  is_locked: boolean;
  has_pdf: boolean;
  updated_at: string;
  created_at: string;
}

export interface AgreementStats {
  total: number;
  draft: number;
  generated: number;
  sent: number;
  signed: number;
  expiring: number;
}

export interface AgreementTemplate {
  id: string;
  name: string;
  code: string;
  description: string;
  agreement_type: AgreementType;
  default_title: string;
  default_prefix: string;
  default_governing_state: string;
  default_governing_country: string;
  default_language: string;
  default_intro_statement: string;
  default_commercial_terms: CommercialTerms;
  default_signature_config: Record<string, unknown>;
  default_clauses: AgreementClause[];
  is_default: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AgreementClauseTemplate {
  id: string;
  title: string;
  category: string;
  default_clause_number: string;
  content: string;
  is_mandatory: boolean;
  is_suggested: boolean;
  is_active: boolean;
  display_order: number;
}

export interface PlaceholderItem {
  key: string;
  label: string;
  group: string;
}

export interface AgreementVersionItem {
  id: string;
  version_number: string;
  change_summary: string;
  has_pdf: boolean;
  created_by_email: string;
  created_at: string;
}

export interface AgreementAuditItem {
  id: string;
  actor_email: string;
  action: string;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

export interface BusinessProfileLite {
  id: string;
  brand_name: string;
  legal_name: string;
  gstin: string;
  pan: string;
  address_line: string;
  city: string;
  district: string;
  state: string;
  pin_code: string;
  country: string;
  email: string;
  phone: string;
  website: string;
  logo_url: string | null;
  signatory_name: string;
  signatory_designation: string;
  tagline: string;
  is_default: boolean;
}

export interface InvoiceClientLite {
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
  pin_code: string;
  country: string;
  affiliation_number: string;
  organization_type: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export const agreementsApi = {
  // Agreements
  stats: async (): Promise<AgreementStats> =>
    (await apiClient.get("/agreements/documents/stats/")).data,

  list: async (params: Record<string, string | number | undefined>): Promise<Paginated<AgreementListItem>> => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "" && v !== "ALL") qs.set(k, String(v));
    });
    return (await apiClient.get(`/agreements/documents/?${qs.toString()}`)).data;
  },

  get: async (id: string): Promise<Agreement> =>
    (await apiClient.get(`/agreements/documents/${id}/`)).data,

  create: async (payload: Partial<Agreement>): Promise<Agreement> =>
    (await apiClient.post("/agreements/documents/", payload)).data,

  update: async (id: string, payload: Partial<Agreement>): Promise<Agreement> =>
    (await apiClient.patch(`/agreements/documents/${id}/`, payload)).data,

  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/agreements/documents/${id}/`);
  },

  nextNumber: async (prefix?: string): Promise<{ next_number: string; prefix: string; financial_year: string }> =>
    (await apiClient.get(`/agreements/documents/next-number/${prefix ? `?prefix=${encodeURIComponent(prefix)}` : ""}`)).data,

  placeholders: async (): Promise<PlaceholderItem[]> =>
    (await apiClient.get("/agreements/documents/placeholders/")).data.placeholders,

  validatePlaceholders: async (id: string) =>
    (await apiClient.get(`/agreements/documents/${id}/validate-placeholders/`)).data,

  generate: async (id: string, change_summary?: string): Promise<Agreement> =>
    (await apiClient.post(`/agreements/documents/${id}/generate/`, { change_summary })).data,

  duplicate: async (id: string, as_amendment = false): Promise<Agreement> =>
    (await apiClient.post(`/agreements/documents/${id}/duplicate/`, { as_amendment })).data,

  updateStatus: async (id: string, status: AgreementStatus, reason?: string): Promise<Agreement> =>
    (await apiClient.post(`/agreements/documents/${id}/update-status/`, { status, reason })).data,

  uploadSignature: async (id: string, formData: FormData): Promise<AgreementSignature> =>
    (
      await apiClient.post(`/agreements/documents/${id}/upload-signature/`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
    ).data,

  recordSignature: async (
    id: string,
    payload: { party_role: "PARTY_A" | "PARTY_B"; signatory_name?: string; designation?: string }
  ): Promise<Agreement> =>
    (await apiClient.post(`/agreements/documents/${id}/record-signature/`, payload)).data,

  versions: async (id: string): Promise<AgreementVersionItem[]> =>
    (await apiClient.get(`/agreements/documents/${id}/versions/`)).data,

  auditLogs: async (id: string): Promise<AgreementAuditItem[]> =>
    (await apiClient.get(`/agreements/documents/${id}/audit-logs/`)).data,

  downloadPdfBlob: async (id: string, mode: "download" | "preview" = "download"): Promise<Blob> => {
    const endpoint = mode === "preview" ? "preview-pdf" : "download-pdf";
    const res = await apiClient.get(`/agreements/documents/${id}/${endpoint}/`, {
      responseType: "blob",
    });
    return res.data;
  },

  downloadVersionPdfBlob: async (id: string, versionId: string): Promise<Blob> => {
    const res = await apiClient.get(`/agreements/documents/${id}/versions/${versionId}/download/`, {
      responseType: "blob",
    });
    return res.data;
  },

  // Templates & Clause Library
  listTemplates: async (): Promise<AgreementTemplate[]> =>
    (await apiClient.get("/agreements/templates/")).data,

  createTemplate: async (payload: Partial<AgreementTemplate>): Promise<AgreementTemplate> =>
    (await apiClient.post("/agreements/templates/", payload)).data,

  updateTemplate: async (id: string, payload: Partial<AgreementTemplate>): Promise<AgreementTemplate> =>
    (await apiClient.patch(`/agreements/templates/${id}/`, payload)).data,

  duplicateTemplate: async (id: string): Promise<AgreementTemplate> =>
    (await apiClient.post(`/agreements/templates/${id}/duplicate/`)).data,

  archiveTemplate: async (id: string): Promise<void> => {
    await apiClient.delete(`/agreements/templates/${id}/`);
  },

  listClauseTemplates: async (): Promise<AgreementClauseTemplate[]> =>
    (await apiClient.get("/agreements/clause-templates/")).data,

  createClauseTemplate: async (
    payload: Partial<AgreementClauseTemplate>
  ): Promise<AgreementClauseTemplate> =>
    (await apiClient.post("/agreements/clause-templates/", payload)).data,

  // Reused Invoice Generator Profiles & Clients
  listBusinessProfiles: async (): Promise<BusinessProfileLite[]> =>
    (await apiClient.get("/billing/business-profiles/")).data,

  listClients: async (search = ""): Promise<InvoiceClientLite[]> => {
    const res = await apiClient.get(
      `/billing/clients/${search ? `?search=${encodeURIComponent(search)}` : ""}`
    );
    return Array.isArray(res.data) ? res.data : res.data?.results || [];
  },
};

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
