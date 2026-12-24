import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Lock,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { AdminLayout } from "@/features/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AGREEMENT_STATUS_META,
  AGREEMENT_TYPE_OPTIONS,
  agreementsApi,
  triggerBlobDownload,
  type Agreement,
  type AgreementClause,
  type AgreementParty,
  type AgreementSignature,
  type AgreementTemplate,
  type AgreementType,
  type CommercialTerms,
} from "./agreementsApi";
import { AgreementDocumentPreview } from "./AgreementDocumentPreview";
import {
  buildAgreementPayload,
  formatAgreementApiError,
  validateAgreementForm,
} from "./agreementPayload";
import { ClauseRichTextEditor } from "./ClauseRichTextEditor";

const STEPS = [
  { id: 1, label: "Document Info" },
  { id: 2, label: "Party Details" },
  { id: 3, label: "Agreement Terms" },
  { id: 4, label: "Additional Clauses" },
  { id: 5, label: "Signatures" },
  { id: 6, label: "Preview & Generate" },
];

const EMPTY_PARTY = (role: "PARTY_A" | "PARTY_B"): AgreementParty => ({
  party_role: role,
  display_name: "",
  legal_name: "",
  organization_type: "",
  affiliation_number: "",
  address: "",
  city: "",
  district: "",
  state: "Karnataka",
  pin_code: "",
  country: "India",
  gstin: "",
  pan: "",
  email: "",
  phone: "",
  website: "",
  representative_name: "",
  representative_designation: role === "PARTY_A" ? "Authorized Signatory" : "President / Authorized Signatory",
});

const todayIso = () => new Date().toISOString().slice(0, 10);

export function AgreementCreatorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [step, setStep] = useState(1);
  const [mobileTab, setMobileTab] = useState<"editor" | "preview">("editor");
  const [agreementId, setAgreementId] = useState<string | undefined>(id);
  const [status, setStatus] = useState<Agreement["status"]>("DRAFT");
  const [isLocked, setIsLocked] = useState(false);

  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [feedback, setFeedback] = useState<{
    text: string;
    details?: string[];
    type: "success" | "error" | "warn";
  } | null>(null);
  const [unresolvedDetails, setUnresolvedDetails] = useState<Array<{ location: string; variables: string[] }>>([]);

  // Document fields
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [prefix, setPrefix] = useState("SE/SLA");
  const [agreementNumber, setAgreementNumber] = useState("");
  const [title, setTitle] = useState("SERVICE LEVEL AGREEMENT");
  const [agreementType, setAgreementType] = useState<AgreementType>("SLA");
  const [documentDate, setDocumentDate] = useState(todayIso());
  const [effectiveDate, setEffectiveDate] = useState(todayIso());
  const [expiryDate, setExpiryDate] = useState("");
  const [durationLabel, setDurationLabel] = useState("12 Months");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [versionNumber, setVersionNumber] = useState("1.0");
  const [governingState, setGoverningState] = useState("Karnataka");
  const [governingCountry, setGoverningCountry] = useState("India");
  const [language, setLanguage] = useState("English");
  const [introStatement, setIntroStatement] = useState(
    "This {{agreement_title}} is executed on this {{agreement_date}}, by and between:"
  );
  const [signaturePlacement, setSignaturePlacement] = useState<"INLINE" | "DEDICATED_PAGE">("INLINE");
  const [disclaimerAck, setDisclaimerAck] = useState(false);

  // Links to existing Invoice Generator profiles & clients
  const [businessProfileId, setBusinessProfileId] = useState<string>("");
  const [clientId, setClientId] = useState<string>("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [tagline, setTagline] = useState<string>("");

  const [partyA, setPartyA] = useState<AgreementParty>(EMPTY_PARTY("PARTY_A"));
  const [partyB, setPartyB] = useState<AgreementParty>(EMPTY_PARTY("PARTY_B"));
  const [commercialTerms, setCommercialTerms] = useState<CommercialTerms>({
    fee_structure: "30_DAYS_SALARY",
    professional_fee_description:
      "Thirty (30) Days (One Month) of the gross monthly salary offered to the selected candidate",
    payment_due_days: "Seven (7) to Fifteen (15) days",
    payment_milestones: "100% upon candidate joining date",
    advance_payment: "None",
    payment_mode: "NEFT/RTGS/IMPS",
    late_payment_terms: "",
    replacement_period: "Ninety (90) Days",
    replacement_reasons: "Securing a government job, medical emergency, or any other adverse health condition",
    replacement_count: "One (1) free replacement for the same position",
    replacement_conditions: "Original invoice for the candidate must be paid in full within the stipulated timeline",
    replacement_exclusions: "",
    non_solicitation_period: "12 months",
    confidentiality_period: "24 months",
    notice_period: "30 days",
  });
  const [clauses, setClauses] = useState<AgreementClause[]>([]);
  const [signatures, setSignatures] = useState<AgreementSignature[]>([
    { party_role: "PARTY_A", signatory_name: "", designation: "Authorized Signatory", signature_date: null },
    { party_role: "PARTY_B", signatory_name: "", designation: "President / Authorized Signatory", signature_date: null },
  ]);

  const { data: templates = [] } = useQuery({
    queryKey: ["agreements", "templates"],
    queryFn: agreementsApi.listTemplates,
  });
  const { data: clauseLibrary = [] } = useQuery({
    queryKey: ["agreements", "clause-templates"],
    queryFn: agreementsApi.listClauseTemplates,
  });
  const { data: placeholders = [] } = useQuery({
    queryKey: ["agreements", "placeholders"],
    queryFn: agreementsApi.placeholders,
  });
  const { data: businessProfiles = [] } = useQuery({
    queryKey: ["billing", "business-profiles"],
    queryFn: agreementsApi.listBusinessProfiles,
  });
  const { data: clients = [] } = useQuery({
    queryKey: ["billing", "clients"],
    queryFn: () => agreementsApi.listClients(),
  });
  const { data: existingAgreement } = useQuery({
    queryKey: ["agreements", "detail", id],
    queryFn: () => agreementsApi.get(id!),
    enabled: Boolean(id),
  });

  // Load existing agreement when editing/viewing
  useEffect(() => {
    if (!existingAgreement) return;
    setAgreementId(existingAgreement.id);
    setStatus(existingAgreement.status);
    setIsLocked(existingAgreement.is_locked);
    setAgreementNumber(existingAgreement.agreement_number);
    setTitle(existingAgreement.title);
    setAgreementType(existingAgreement.agreement_type);
    setDocumentDate(existingAgreement.document_date);
    setEffectiveDate(existingAgreement.effective_date);
    setExpiryDate(existingAgreement.expiry_date || "");
    setDurationLabel(existingAgreement.duration_label || "");
    setReferenceNumber(existingAgreement.reference_number || "");
    setVersionNumber(existingAgreement.version_number || "1.0");
    setGoverningState(existingAgreement.governing_state || "Karnataka");
    setGoverningCountry(existingAgreement.governing_country || "India");
    setLanguage(existingAgreement.language || "English");
    setIntroStatement(existingAgreement.intro_statement || "");
    setSignaturePlacement(existingAgreement.signature_placement || "INLINE");
    setDisclaimerAck(Boolean(existingAgreement.legal_disclaimer_acknowledged));
    setBusinessProfileId(existingAgreement.business_profile || "");
    setClientId(existingAgreement.client || "");
    setLogoUrl(existingAgreement.logo_url || null);
    setSelectedTemplateId(existingAgreement.template || "");
    setCommercialTerms(existingAgreement.commercial_terms || {});
    setClauses(existingAgreement.clauses || []);

    const pA = existingAgreement.parties.find((p) => p.party_role === "PARTY_A");
    const pB = existingAgreement.parties.find((p) => p.party_role === "PARTY_B");
    if (pA) setPartyA(pA);
    if (pB) setPartyB(pB);
    if (existingAgreement.signatures?.length) {
      const merged = ["PARTY_A", "PARTY_B", "WITNESS_1", "WITNESS_2"].map((role) => {
        const found = existingAgreement.signatures.find((s) => s.party_role === role);
        return (
          found
            ? { ...found, signature_date: found.signature_date || null }
            : {
                party_role: role as AgreementSignature["party_role"],
                signatory_name: "",
                designation: "",
                signature_date: null,
              }
        );
      });
      setSignatures(merged.filter((s) => s.party_role === "PARTY_A" || s.party_role === "PARTY_B" || s.signatory_name || s.has_signature_image));
    }
  }, [existingAgreement]);

  // Apply default template + default business profile on brand-new creation
  useEffect(() => {
    if (id) return;
    if (!selectedTemplateId && templates.length > 0) {
      const def = templates.find((t) => t.is_default) || templates[0];
      applyTemplate(def);
    }
  }, [id, templates]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (id || businessProfileId || businessProfiles.length === 0) return;
    const def = businessProfiles.find((b) => b.is_default) || businessProfiles[0];
    applyBusinessProfile(def.id);
  }, [id, businessProfiles]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyTemplate = async (tpl: AgreementTemplate) => {
    setSelectedTemplateId(tpl.id);
    setTitle(tpl.default_title);
    setAgreementType(tpl.agreement_type);
    setPrefix(tpl.default_prefix || "SE/AGR");
    setGoverningState(tpl.default_governing_state || "Karnataka");
    setGoverningCountry(tpl.default_governing_country || "India");
    setLanguage(tpl.default_language || "English");
    setIntroStatement(tpl.default_intro_statement);
    if (tpl.default_commercial_terms) setCommercialTerms((prev) => ({ ...prev, ...tpl.default_commercial_terms }));
    setClauses(
      (tpl.default_clauses || []).map((c, idx) => ({
        ...c,
        clause_number: String(idx + 1),
        display_order: idx + 1,
      }))
    );
    try {
      const next = await agreementsApi.nextNumber(tpl.default_prefix || "SE/AGR");
      setAgreementNumber(next.next_number);
    } catch {
      // leave blank for backend auto-assignment
    }
  };

  const applyBusinessProfile = (bpId: string) => {
    setBusinessProfileId(bpId);
    const bp = businessProfiles.find((b) => b.id === bpId);
    if (!bp) return;
    setLogoUrl(bp.logo_url);
    setTagline(bp.tagline || "");
    setPartyA({
      party_role: "PARTY_A",
      display_name: bp.brand_name,
      legal_name: bp.legal_name,
      organization_type: "Educational Recruitment Consultancy",
      affiliation_number: "",
      address: bp.address_line,
      city: bp.city,
      district: bp.district,
      state: bp.state,
      pin_code: bp.pin_code,
      country: bp.country || "India",
      gstin: bp.gstin,
      pan: bp.pan,
      email: bp.email,
      phone: bp.phone,
      website: bp.website,
      representative_name: bp.signatory_name,
      representative_designation: bp.signatory_designation || "Authorized Signatory",
    });
    setSignatures((prev) =>
      prev.map((s) =>
        s.party_role === "PARTY_A"
          ? { ...s, signatory_name: bp.signatory_name, designation: bp.signatory_designation || "Authorized Signatory" }
          : s
      )
    );
  };

  const applyClient = (cId: string) => {
    setClientId(cId);
    const cl = clients.find((c) => c.id === cId);
    if (!cl) return;
    setPartyB({
      party_role: "PARTY_B",
      display_name: cl.organisation_name,
      legal_name: cl.legal_name,
      organization_type: cl.organization_type,
      affiliation_number: cl.affiliation_number,
      address: cl.billing_address,
      city: cl.city,
      district: cl.district,
      state: cl.state,
      pin_code: cl.pin_code,
      country: cl.country || "India",
      gstin: cl.gstin,
      pan: "",
      email: cl.email,
      phone: cl.phone,
      website: "",
      representative_name: cl.contact_person,
      representative_designation: "Authorized Signatory",
    });
    setSignatures((prev) =>
      prev.map((s) =>
        s.party_role === "PARTY_B"
          ? { ...s, signatory_name: cl.contact_person, designation: s.designation || "Authorized Signatory" }
          : s
      )
    );
  };

  const renumberClauses = (list: AgreementClause[]) =>
    list.map((c, idx) => ({ ...c, clause_number: String(idx + 1), display_order: idx + 1 }));

  const addBlankClause = () => {
    setClauses((prev) =>
      renumberClauses([
        ...prev,
        {
          clause_number: String(prev.length + 1),
          title: "CUSTOM CLAUSE",
          content: "<p>Enter clause terms here...</p>",
          is_mandatory: false,
          is_highlighted: false,
          display_order: prev.length + 1,
        },
      ])
    );
  };

  const addClauseFromLibrary = (tplTitle: string, tplContent: string) => {
    setClauses((prev) =>
      renumberClauses([
        ...prev,
        {
          clause_number: String(prev.length + 1),
          title: tplTitle,
          content: tplContent,
          is_mandatory: false,
          is_highlighted: false,
          display_order: prev.length + 1,
        },
      ])
    );
    setFeedback({ text: `Added optional clause "${tplTitle}". Please review before finalizing.`, type: "success" });
  };

  const saveClauseToLibrary = async (clause: AgreementClause) => {
    try {
      await agreementsApi.createClauseTemplate({
        title: clause.title,
        category: "Custom Saved",
        content: clause.content,
        is_mandatory: false,
        is_suggested: true,
      });
      queryClient.invalidateQueries({ queryKey: ["agreements", "clause-templates"] });
      setFeedback({ text: `Saved "${clause.title}" to reusable clause library.`, type: "success" });
    } catch {
      setFeedback({ text: "Could not save clause template.", type: "error" });
    }
  };

  const moveClause = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= clauses.length) return;
    const copy = [...clauses];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setClauses(renumberClauses(copy));
  };

  const getFormState = () => ({
    agreementNumber,
    prefix,
    title,
    agreementType,
    documentDate,
    effectiveDate,
    expiryDate,
    durationLabel,
    referenceNumber,
    versionNumber,
    governingState,
    governingCountry,
    language,
    introStatement,
    businessProfileId,
    clientId,
    selectedTemplateId,
    commercialTerms,
    signaturePlacement,
    disclaimerAck,
    partyA,
    partyB,
    clauses,
    signatures,
  });

  const validateBeforeSubmit = (mode: "draft" | "pdf" | "generate"): boolean => {
    const errors = validateAgreementForm(getFormState(), mode);
    if (errors.length === 0) return true;
    setFeedback({
      text: "Please complete the required fields before continuing:",
      details: errors.map((e) => e.message),
      type: "error",
    });
    setStep(errors[0].step);
    return false;
  };

  const handleSaveDraft = async (
    silent = false,
    mode: "draft" | "pdf" | "generate" = "draft"
  ): Promise<Agreement | null> => {
    if (isLocked) return null;
    if (!validateBeforeSubmit(mode)) return null;
    setSaving(true);
    try {
      const payload = buildAgreementPayload(getFormState());
      const saved = agreementId
        ? await agreementsApi.update(agreementId, payload)
        : await agreementsApi.create(payload);
      setAgreementId(saved.id);
      setAgreementNumber(saved.agreement_number);
      setStatus(saved.status);
      setIsLocked(saved.is_locked);
      if (!id) {
        navigate(`/admin/agreements/${saved.id}/edit`, { replace: true });
      }
      queryClient.invalidateQueries({ queryKey: ["agreements"] });
      if (!silent) {
        setFeedback({ text: `Draft ${saved.agreement_number} saved.`, type: "success" });
      } else {
        setFeedback(null);
      }
      return saved;
    } catch (err: unknown) {
      const formatted = formatAgreementApiError(err, "Failed to save draft.");
      setFeedback({ text: formatted.message, details: formatted.details, type: "error" });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateFinal = async () => {
    setUnresolvedDetails([]);
    const saved = await handleSaveDraft(true, "generate");
    const targetId = saved?.id || agreementId;
    if (!targetId) return;
    setGenerating(true);
    try {
      const generated = await agreementsApi.generate(targetId, "Final agreement PDF generated from wizard.");
      setStatus(generated.status);
      setIsLocked(generated.is_locked);
      queryClient.invalidateQueries({ queryKey: ["agreements"] });
      setFeedback({ text: `Agreement ${generated.agreement_number} generated and locked!`, type: "success" });
    } catch (err: unknown) {
      const resp = (err as { response?: { data?: { detail?: string; unresolved?: Array<{ location: string; variables: string[] }> } } })?.response?.data;
      if (resp?.unresolved?.length) {
        setUnresolvedDetails(resp.unresolved);
        setFeedback({ text: resp.detail || "Missing placeholder variables detected.", type: "warn" });
      } else {
        const formatted = formatAgreementApiError(err, "Failed to generate final PDF.");
        setFeedback({ text: formatted.message, details: formatted.details, type: "error" });
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleUploadSigAsset = async (
    role: AgreementSignature["party_role"],
    field: "signature_image" | "seal_image",
    file: File
  ) => {
    let targetId = agreementId;
    if (!targetId) {
      const saved = await handleSaveDraft(true);
      targetId = saved?.id;
    }
    if (!targetId) return;
    const fd = new FormData();
    fd.append("party_role", role);
    fd.append(field, file);
    try {
      const updated = await agreementsApi.uploadSignature(targetId, fd);
      setSignatures((prev) => {
        const exists = prev.some((s) => s.party_role === role);
        return exists
          ? prev.map((s) => (s.party_role === role ? { ...s, ...updated } : s))
          : [...prev, updated];
      });
      setFeedback({
        text: `${field === "seal_image" ? "Seal" : "Signature"} image uploaded. Note: Uploading an image does NOT mark the agreement as signed.`,
        type: "warn",
      });
    } catch {
      setFeedback({ text: "Invalid image upload. Use PNG/JPG/WEBP under 2 MB.", type: "error" });
    }
  };

  const handleRecordExplicitSign = async (role: "PARTY_A" | "PARTY_B") => {
    if (!agreementId) return;
    try {
      const sigObj = signatures.find((s) => s.party_role === role);
      const updated = await agreementsApi.recordSignature(agreementId, {
        party_role: role,
        signatory_name: sigObj?.signatory_name,
        designation: sigObj?.designation,
      });
      setStatus(updated.status);
      setIsLocked(updated.is_locked);
      setSignatures(updated.signatures);
      queryClient.invalidateQueries({ queryKey: ["agreements"] });
      setFeedback({ text: `Recorded auditable signature for ${role === "PARTY_A" ? "Party A" : "Party B"}.`, type: "success" });
    } catch {
      setFeedback({ text: "Could not record signature.", type: "error" });
    }
  };

  const handleDownloadPdf = async (mode: "download" | "preview") => {
    let targetId = agreementId;
    let downloadNumber = agreementNumber;
    if (!isLocked) {
      const saved = await handleSaveDraft(true, "pdf");
      if (!saved) return;
      targetId = saved.id;
      downloadNumber = saved.agreement_number || downloadNumber;
    }
    if (!targetId) return;
    try {
      const blob = await agreementsApi.downloadPdfBlob(targetId, mode);
      if (!blob || blob.size === 0) {
        setFeedback({ text: "Received an empty PDF response. Please try again.", type: "error" });
        return;
      }
      if (blob.type && blob.type.includes("application/json")) {
        const text = await blob.text();
        let detail = "Failed to generate PDF.";
        try {
          const parsed = JSON.parse(text) as { detail?: string; message?: string };
          detail = parsed.detail || parsed.message || detail;
        } catch {
          // keep generic message
        }
        setFeedback({ text: detail, type: "error" });
        return;
      }
      if (mode === "preview") {
        window.open(URL.createObjectURL(blob), "_blank", "noopener,noreferrer");
      } else {
        const safeNum = (downloadNumber || "agreement").replace(/\//g, "_");
        triggerBlobDownload(blob, `${safeNum}_v${versionNumber}.pdf`);
      }
    } catch (err: unknown) {
      const formatted = formatAgreementApiError(err, "Failed to load PDF.");
      setFeedback({ text: formatted.message, details: formatted.details, type: "error" });
    }
  };

  const previewData = {
    agreement_number: agreementNumber,
    title,
    agreement_type: agreementType,
    document_date: documentDate,
    effective_date: effectiveDate,
    expiry_date: expiryDate || null,
    duration_label: durationLabel,
    reference_number: referenceNumber,
    version_number: versionNumber,
    governing_state: governingState,
    governing_country: governingCountry,
    intro_statement: introStatement,
    commercial_terms: commercialTerms,
    signature_placement: signaturePlacement,
    logo_url: logoUrl,
    tagline,
    parties: [partyA, partyB],
    clauses,
    signatures,
  };

  const statusMeta = AGREEMENT_STATUS_META[status] || AGREEMENT_STATUS_META.DRAFT;

  return (
    <AdminLayout
      title={id ? `Agreement ${agreementNumber || ""}` : "MOU / SLA Generator"}
      subtitle="Build, preview and generate corporate agreements using reusable profiles and dynamic clauses."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/admin/agreements">
            <Button variant="outline" size="sm" className="rounded-sm gap-1.5">
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Button>
          </Link>
          <span className={`inline-flex items-center gap-1 rounded-sm border px-2 py-1 text-[10px] font-bold uppercase ${statusMeta.badgeClass}`}>
            {isLocked && <Lock className="h-3 w-3" />}
            {statusMeta.label}
          </span>
          {!isLocked && (
            <Button variant="outline" size="sm" disabled={saving} onClick={() => handleSaveDraft(false)} className="rounded-sm gap-1.5">
              <Save className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save Draft"}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => handleDownloadPdf("preview")} className="rounded-sm gap-1.5">
            <Eye className="h-3.5 w-3.5" /> Preview PDF
          </Button>
          <Button size="sm" onClick={() => handleDownloadPdf("download")} className="rounded-sm gap-1.5 bg-[#102A43] text-white hover:bg-[#334E68]">
            <Download className="h-3.5 w-3.5" /> Download PDF
          </Button>
        </div>
      }
    >
      {/* Legal Review Disclaimer */}
      <div className="mb-4 flex items-start gap-2.5 rounded-sm border border-amber-200 bg-[#FCF9F0] px-4 py-2.5 text-xs text-amber-900">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#D6A84F]" />
        <p>
          <strong>Legal Review Notice:</strong> Templates and suggested clauses are provided as configurable
          starting drafts, not legally vetted advice. Always review commercial terms and have agreements reviewed
          by a qualified legal professional before execution.
        </p>
      </div>

      {isLocked && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-sm border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900">
          <span className="flex items-center gap-2 font-semibold">
            <Lock className="h-4 w-4" /> This agreement is {statusMeta.label} and locked to prevent silent edits.
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              if (!agreementId) return;
              const clone = await agreementsApi.duplicate(agreementId, true);
              navigate(`/admin/agreements/${clone.id}/edit`);
            }}
          >
            Create Amendment (New Version)
          </Button>
        </div>
      )}

      {feedback && (
        <div
          className={`mb-4 rounded-sm border-l-4 px-4 py-2.5 text-xs font-semibold ${
            feedback.type === "error"
              ? "border-rose-600 bg-rose-50 text-rose-800"
              : feedback.type === "warn"
                ? "border-amber-500 bg-amber-50 text-amber-900"
                : "border-[#D6A84F] bg-white text-[#102A43]"
          }`}
        >
          {feedback.text}
          {feedback.details && feedback.details.length > 0 && (
            <ul className="mt-1.5 list-disc pl-5 font-normal">
              {feedback.details.map((msg, i) => (
                <li key={`${i}-${msg}`}>{msg}</li>
              ))}
            </ul>
          )}
          {unresolvedDetails.length > 0 && (
            <ul className="mt-1.5 list-disc pl-5 font-normal">
              {unresolvedDetails.map((u) => (
                <li key={u.location}>
                  <strong>{u.location}:</strong> {u.variables.map((v) => `{{${v}}}`).join(", ")}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Progress Indicator */}
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {STEPS.map((s) => {
          const active = step === s.id;
          const done = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`flex cursor-pointer items-center gap-2 rounded-sm border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                active
                  ? "border-[#102A43] bg-[#102A43] text-white"
                  : done
                    ? "border-[#D6A84F] bg-[#FCF9F0] text-[#102A43]"
                    : "border-[#D9E2EC] bg-white text-slate-600 hover:border-[#334E68]"
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  active ? "bg-[#D6A84F] text-[#102A43]" : done ? "bg-[#102A43] text-white" : "bg-slate-200 text-slate-700"
                }`}
              >
                {done ? "✓" : s.id}
              </span>
              <span className="truncate">{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* Mobile Tab Switcher */}
      <div className="mb-4 flex gap-2 lg:hidden">
        <Button
          size="sm"
          variant={mobileTab === "editor" ? "primary" : "outline"}
          className="flex-1 rounded-sm"
          onClick={() => setMobileTab("editor")}
        >
          Editor
        </Button>
        <Button
          size="sm"
          variant={mobileTab === "preview" ? "primary" : "outline"}
          className="flex-1 rounded-sm"
          onClick={() => setMobileTab("preview")}
        >
          Live Preview
        </Button>
      </div>

      {/* Main Split-Pane Layout */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT: EDITOR */}
        <div className={`space-y-4 lg:col-span-6 ${mobileTab === "preview" ? "hidden lg:block" : ""}`}>
          <Card className="rounded-sm border-[#D9E2EC] shadow-none">
            <CardContent className="space-y-4 p-5">
              {/* STEP 1: DOCUMENT INFO */}
              {step === 1 && (
                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-[#102A43]">1. Document Information</h3>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#334E68]">Agreement Template</label>
                    <select
                      disabled={isLocked}
                      value={selectedTemplateId}
                      onChange={(e) => {
                        const tpl = templates.find((t) => t.id === e.target.value);
                        if (tpl) applyTemplate(tpl);
                      }}
                      className="h-9 w-full rounded-sm border border-[#D9E2EC] bg-white px-3 text-xs text-[#102A43]"
                    >
                      <option value="">Select a template...</option>
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} {t.is_default ? "(Default)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">Numbering Prefix</label>
                      <Input disabled={isLocked} value={prefix} onChange={(e) => setPrefix(e.target.value)} className="h-9 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">Agreement Number</label>
                      <Input
                        disabled={isLocked}
                        value={agreementNumber}
                        onChange={(e) => setAgreementNumber(e.target.value)}
                        placeholder="Auto-generated e.g. SE/SLA/2026-27/001"
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#334E68]">Agreement Title</label>
                    <Input disabled={isLocked} value={title} onChange={(e) => setTitle(e.target.value)} className="h-9 text-xs" />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">Agreement Type</label>
                      <select
                        disabled={isLocked}
                        value={agreementType}
                        onChange={(e) => setAgreementType(e.target.value as AgreementType)}
                        className="h-9 w-full rounded-sm border border-[#D9E2EC] bg-white px-3 text-xs"
                      >
                        {AGREEMENT_TYPE_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">Agreement Duration</label>
                      <Input disabled={isLocked} value={durationLabel} onChange={(e) => setDurationLabel(e.target.value)} className="h-9 text-xs" />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">Document Date</label>
                      <Input disabled={isLocked} type="date" value={documentDate} onChange={(e) => setDocumentDate(e.target.value)} className="h-9 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">Effective Date</label>
                      <Input disabled={isLocked} type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className="h-9 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">Expiry Date</label>
                      <Input disabled={isLocked} type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="h-9 text-xs" />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">Reference No.</label>
                      <Input disabled={isLocked} value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value)} className="h-9 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">Version</label>
                      <Input disabled={isLocked} value={versionNumber} onChange={(e) => setVersionNumber(e.target.value)} className="h-9 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">Governing State</label>
                      <Input disabled={isLocked} value={governingState} onChange={(e) => setGoverningState(e.target.value)} className="h-9 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">Language</label>
                      <Input disabled={isLocked} value={language} onChange={(e) => setLanguage(e.target.value)} className="h-9 text-xs" />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#334E68]">Introduction Statement</label>
                    <Textarea
                      disabled={isLocked}
                      rows={2}
                      value={introStatement}
                      onChange={(e) => setIntroStatement(e.target.value)}
                      className="text-xs"
                    />
                  </div>
                </div>
              )}

              {/* STEP 2: PARTY DETAILS */}
              {step === 2 && (
                <div className="space-y-5">
                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#102A43]">Party A — Service Provider</h3>
                      <select
                        disabled={isLocked}
                        value={businessProfileId}
                        onChange={(e) => applyBusinessProfile(e.target.value)}
                        className="h-8 rounded-sm border border-[#D9E2EC] bg-white px-2.5 text-xs"
                      >
                        <option value="">Load from Business Profile...</option>
                        {businessProfiles.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.brand_name} ({b.legal_name})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <Input disabled={isLocked} placeholder="Business / Brand Name" value={partyA.display_name} onChange={(e) => setPartyA({ ...partyA, display_name: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="Legal Name" value={partyA.legal_name} onChange={(e) => setPartyA({ ...partyA, legal_name: e.target.value })} className="h-9 text-xs" />
                      <Textarea disabled={isLocked} placeholder="Registered Address" value={partyA.address} onChange={(e) => setPartyA({ ...partyA, address: e.target.value })} rows={2} className="text-xs sm:col-span-2" />
                      <Input disabled={isLocked} placeholder="City" value={partyA.city} onChange={(e) => setPartyA({ ...partyA, city: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="State" value={partyA.state} onChange={(e) => setPartyA({ ...partyA, state: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="PIN Code" value={partyA.pin_code} onChange={(e) => setPartyA({ ...partyA, pin_code: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="GSTIN (Optional)" value={partyA.gstin} onChange={(e) => setPartyA({ ...partyA, gstin: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="Email" value={partyA.email} onChange={(e) => setPartyA({ ...partyA, email: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="Phone" value={partyA.phone} onChange={(e) => setPartyA({ ...partyA, phone: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="Authorized Representative" value={partyA.representative_name} onChange={(e) => setPartyA({ ...partyA, representative_name: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="Representative Designation" value={partyA.representative_designation} onChange={(e) => setPartyA({ ...partyA, representative_designation: e.target.value })} className="h-9 text-xs" />
                    </div>
                  </div>

                  <div className="border-t border-[#E5E9F0] pt-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#102A43]">Party B — Client / Institution</h3>
                      <select
                        disabled={isLocked}
                        value={clientId}
                        onChange={(e) => applyClient(e.target.value)}
                        className="h-8 rounded-sm border border-[#D9E2EC] bg-white px-2.5 text-xs"
                      >
                        <option value="">Load Saved Client...</option>
                        {clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.organisation_name} {c.city ? `(${c.city})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <Input disabled={isLocked} placeholder="Organization / School Name *" value={partyB.display_name} onChange={(e) => setPartyB({ ...partyB, display_name: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="Legal Entity Name" value={partyB.legal_name} onChange={(e) => setPartyB({ ...partyB, legal_name: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="Organization Type (e.g. School)" value={partyB.organization_type} onChange={(e) => setPartyB({ ...partyB, organization_type: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="Affiliation No. (e.g. CBSE)" value={partyB.affiliation_number} onChange={(e) => setPartyB({ ...partyB, affiliation_number: e.target.value })} className="h-9 text-xs" />
                      <Textarea disabled={isLocked} placeholder="Registered Address" value={partyB.address} onChange={(e) => setPartyB({ ...partyB, address: e.target.value })} rows={2} className="text-xs sm:col-span-2" />
                      <Input disabled={isLocked} placeholder="City" value={partyB.city} onChange={(e) => setPartyB({ ...partyB, city: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="State" value={partyB.state} onChange={(e) => setPartyB({ ...partyB, state: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="PIN Code" value={partyB.pin_code} onChange={(e) => setPartyB({ ...partyB, pin_code: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="GSTIN (Optional)" value={partyB.gstin} onChange={(e) => setPartyB({ ...partyB, gstin: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="Email" value={partyB.email} onChange={(e) => setPartyB({ ...partyB, email: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="Phone" value={partyB.phone} onChange={(e) => setPartyB({ ...partyB, phone: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="Authorized Representative" value={partyB.representative_name} onChange={(e) => setPartyB({ ...partyB, representative_name: e.target.value })} className="h-9 text-xs" />
                      <Input disabled={isLocked} placeholder="Representative Designation" value={partyB.representative_designation} onChange={(e) => setPartyB({ ...partyB, representative_designation: e.target.value })} className="h-9 text-xs" />
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: COMMERCIAL & AGREEMENT TERMS */}
              {step === 3 && (
                <div className="space-y-3.5">
                  <h3 className="text-sm font-bold text-[#102A43]">3. Commercial &amp; Agreement Terms</h3>
                  <p className="text-xs text-slate-500">
                    Values here automatically populate dynamic placeholders inside your clauses.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">Fee Structure</label>
                      <select
                        disabled={isLocked}
                        value={commercialTerms.fee_structure || "30_DAYS_SALARY"}
                        onChange={(e) => {
                          const v = e.target.value;
                          const presets: Record<string, string> = {
                            "30_DAYS_SALARY": "Thirty (30) Days (One Month) of the gross monthly salary offered to the selected candidate",
                            "15_DAYS_SALARY": "Fifteen (15) Days of the gross monthly salary offered to the selected candidate",
                            PERCENT_ANNUAL: "8.33% of the annual gross CTC offered to the selected candidate",
                            PERCENT_MONTHLY: "100% of the gross monthly salary offered to the selected candidate",
                            FIXED: "a fixed professional consultancy fee as specified in the invoice",
                            PER_CANDIDATE: "the agreed per-candidate recruitment fee",
                            CUSTOM: commercialTerms.professional_fee_description || "",
                          };
                          setCommercialTerms({
                            ...commercialTerms,
                            fee_structure: v,
                            professional_fee_description: presets[v] ?? commercialTerms.professional_fee_description,
                          });
                        }}
                        className="h-9 w-full rounded-sm border border-[#D9E2EC] bg-white px-2.5 text-xs"
                      >
                        <option value="30_DAYS_SALARY">30-Day Salary Equivalent (Default)</option>
                        <option value="15_DAYS_SALARY">15-Day Salary Equivalent</option>
                        <option value="PERCENT_MONTHLY">Percentage of Monthly Salary</option>
                        <option value="PERCENT_ANNUAL">Percentage of Annual Salary</option>
                        <option value="FIXED">Fixed Professional Fee</option>
                        <option value="PER_CANDIDATE">Per-Candidate Fee</option>
                        <option value="CUSTOM">Custom Consultancy Charges</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">Payment Due Days</label>
                      <Input
                        disabled={isLocked}
                        value={commercialTerms.payment_due_days || ""}
                        onChange={(e) => setCommercialTerms({ ...commercialTerms, payment_due_days: e.target.value })}
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#334E68]">
                      Professional Fee Wording ({`{{professional_fee}}`})
                    </label>
                    <Textarea
                      disabled={isLocked}
                      rows={2}
                      value={commercialTerms.professional_fee_description || ""}
                      onChange={(e) =>
                        setCommercialTerms({ ...commercialTerms, professional_fee_description: e.target.value })
                      }
                      className="text-xs"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">
                        Free Replacement Period ({`{{replacement_period}}`})
                      </label>
                      <Input
                        disabled={isLocked}
                        value={commercialTerms.replacement_period || ""}
                        onChange={(e) => setCommercialTerms({ ...commercialTerms, replacement_period: e.target.value })}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">
                        Non-Solicitation Period ({`{{non_solicitation_period}}`})
                      </label>
                      <Input
                        disabled={isLocked}
                        value={commercialTerms.non_solicitation_period || ""}
                        onChange={(e) =>
                          setCommercialTerms({ ...commercialTerms, non_solicitation_period: e.target.value })
                        }
                        className="h-9 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">
                        Confidentiality Duration ({`{{confidentiality_period}}`})
                      </label>
                      <Input
                        disabled={isLocked}
                        value={commercialTerms.confidentiality_period || ""}
                        onChange={(e) =>
                          setCommercialTerms({ ...commercialTerms, confidentiality_period: e.target.value })
                        }
                        className="h-9 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334E68]">
                        Termination Notice Period ({`{{notice_period}}`})
                      </label>
                      <Input
                        disabled={isLocked}
                        value={commercialTerms.notice_period || ""}
                        onChange={(e) => setCommercialTerms({ ...commercialTerms, notice_period: e.target.value })}
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 4: DYNAMIC CLAUSE BUILDER */}
              {step === 4 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#102A43]">4. Clauses &amp; Additional Provisions</h3>
                    {!isLocked && (
                      <Button size="sm" variant="outline" onClick={addBlankClause} className="h-8 gap-1 text-xs">
                        <Plus className="h-3.5 w-3.5" /> Add Blank Clause
                      </Button>
                    )}
                  </div>

                  {/* Optional Clause Library Picker */}
                  {!isLocked && clauseLibrary.length > 0 && (
                    <div className="rounded-sm border border-[#D9E2EC] bg-[#F4F7FA] p-3">
                      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#334E68]">
                        Insert Suggested Optional Clause
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {clauseLibrary.map((ct) => (
                          <button
                            key={ct.id}
                            type="button"
                            onClick={() => addClauseFromLibrary(ct.title, ct.content)}
                            className="cursor-pointer rounded-sm border border-[#D9E2EC] bg-white px-2 py-1 text-[11px] font-medium text-[#102A43] transition-colors hover:border-[#D6A84F] hover:bg-[#FCF9F0]"
                          >
                            + {ct.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Clause List */}
                  <div className="space-y-3">
                    {clauses.map((clause, idx) => (
                      <div key={`${idx}-${clause.clause_number}`} className="rounded-sm border border-[#D9E2EC] bg-white p-3">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-1 items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-[#102A43] text-[11px] font-bold text-white">
                              {clause.clause_number}
                            </span>
                            <Input
                              disabled={isLocked}
                              value={clause.title}
                              onChange={(e) =>
                                setClauses((prev) =>
                                  prev.map((c, i) => (i === idx ? { ...c, title: e.target.value } : c))
                                )
                              }
                              className="h-8 text-xs font-bold"
                            />
                          </div>
                          {!isLocked && (
                            <div className="flex items-center gap-1">
                              <button type="button" title="Highlight provision" onClick={() => setClauses((prev) => prev.map((c, i) => (i === idx ? { ...c, is_highlighted: !c.is_highlighted } : c)))} className={`h-7 cursor-pointer rounded-sm border px-2 text-[10px] font-semibold ${clause.is_highlighted ? "border-[#D6A84F] bg-[#FCF9F0] text-[#102A43]" : "border-slate-200 text-slate-500"}`}>
                                Highlight
                              </button>
                              <button type="button" title="Save to library" aria-label="Save clause to library" onClick={() => saveClauseToLibrary(clause)} className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-slate-200 text-slate-600 hover:bg-slate-100">
                                <BookmarkPlus className="h-3.5 w-3.5" />
                              </button>
                              <button type="button" title="Move up" aria-label="Move clause up" onClick={() => moveClause(idx, -1)} className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-slate-200 text-slate-600 hover:bg-slate-100">
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button type="button" title="Move down" aria-label="Move clause down" onClick={() => moveClause(idx, 1)} className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-slate-200 text-slate-600 hover:bg-slate-100">
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              {!clause.is_mandatory && (
                                <button type="button" title="Delete optional clause" aria-label="Delete clause" onClick={() => setClauses((prev) => renumberClauses(prev.filter((_, i) => i !== idx)))} className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-rose-200 text-rose-600 hover:bg-rose-50">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        <ClauseRichTextEditor
                          disabled={isLocked}
                          value={clause.content}
                          placeholders={placeholders}
                          onChange={(html) =>
                            setClauses((prev) => prev.map((c, i) => (i === idx ? { ...c, content: html } : c)))
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* STEP 5: SIGNATURES */}
              {step === 5 && (
                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-[#102A43]">5. Signature Configuration</h3>
                  <div className="rounded-sm border border-amber-200 bg-[#FCF9F0] p-2.5 text-[11px] text-amber-900">
                    Uploading a signature image does <strong>not</strong> automatically mark this agreement as signed.
                    Execution is recorded only via the explicit <em>Mark Party Signed</em> action below.
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#334E68]">Signature Section Placement</label>
                    <select
                      disabled={isLocked}
                      value={signaturePlacement}
                      onChange={(e) => setSignaturePlacement(e.target.value as "INLINE" | "DEDICATED_PAGE")}
                      className="h-9 w-full rounded-sm border border-[#D9E2EC] bg-white px-3 text-xs"
                    >
                      <option value="INLINE">Follow Content Naturally (Recommended — avoids blank space)</option>
                      <option value="DEDICATED_PAGE">Place on Dedicated Final Signature Page</option>
                    </select>
                  </div>

                  {(["PARTY_A", "PARTY_B"] as const).map((role) => {
                    const sig = signatures.find((s) => s.party_role === role) || {
                      party_role: role,
                      signatory_name: "",
                      designation: "",
                    };
                    return (
                      <div key={role} className="space-y-2.5 rounded-sm border border-[#D9E2EC] p-3.5">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold uppercase tracking-wide text-[#102A43]">
                            {role === "PARTY_A" ? "Party A Signatory" : "Party B Signatory"}
                          </h4>
                          {sig.is_signed ? (
                            <span className="inline-flex items-center gap-1 rounded-sm bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="h-3 w-3" /> Executed
                            </span>
                          ) : agreementId ? (
                            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => handleRecordExplicitSign(role)}>
                              Record Signed
                            </Button>
                          ) : null}
                        </div>
                        <div className="grid gap-2.5 sm:grid-cols-3">
                          <Input
                            disabled={isLocked || sig.is_signed}
                            placeholder="Authorized Signatory Name"
                            value={sig.signatory_name}
                            onChange={(e) =>
                              setSignatures((prev) =>
                                prev.map((s) => (s.party_role === role ? { ...s, signatory_name: e.target.value } : s))
                              )
                            }
                            className="h-9 text-xs"
                          />
                          <Input
                            disabled={isLocked || sig.is_signed}
                            placeholder="Designation"
                            value={sig.designation}
                            onChange={(e) =>
                              setSignatures((prev) =>
                                prev.map((s) => (s.party_role === role ? { ...s, designation: e.target.value } : s))
                              )
                            }
                            className="h-9 text-xs"
                          />
                          <Input
                            disabled={isLocked || sig.is_signed}
                            type="date"
                            aria-label={`${role === "PARTY_A" ? "Party A" : "Party B"} Signature Date`}
                            value={sig.signature_date || ""}
                            onChange={(e) =>
                              setSignatures((prev) =>
                                prev.map((s) =>
                                  s.party_role === role
                                    ? { ...s, signature_date: e.target.value || null }
                                    : s
                                )
                              )
                            }
                            className="h-9 text-xs"
                          />
                        </div>
                        {!sig.is_signed && status !== "SIGNED" && (
                          <div className="flex flex-wrap gap-3 pt-1 text-[11px]">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-[#D9E2EC] bg-[#F4F7FA] px-2.5 py-1 font-medium text-[#102A43] hover:bg-slate-200">
                              <Upload className="h-3 w-3" /> Upload Signature
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) handleUploadSigAsset(role, "signature_image", f);
                                }}
                              />
                            </label>
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-[#D9E2EC] bg-[#F4F7FA] px-2.5 py-1 font-medium text-[#102A43] hover:bg-slate-200">
                              <Upload className="h-3 w-3" /> Upload Seal
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) handleUploadSigAsset(role, "seal_image", f);
                                }}
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* STEP 6: PREVIEW & GENERATE */}
              {step === 6 && (
                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-[#102A43]">6. Review &amp; Generate Final Agreement</h3>
                  <div className="rounded-sm border border-[#D9E2EC] bg-[#F4F7FA] p-4 text-xs space-y-1.5 text-[#243B53]">
                    <p><strong>Agreement:</strong> {agreementNumber || "Auto-assigned"} — {title}</p>
                    <p><strong>Parties:</strong> {partyA.display_name || "—"} &amp; {partyB.display_name || "—"}</p>
                    <p><strong>Effective Date:</strong> {effectiveDate} {expiryDate ? `→ Expiry: ${expiryDate}` : ""}</p>
                    <p><strong>Total Clauses:</strong> {clauses.length}</p>
                  </div>

                  <label className="flex cursor-pointer items-start gap-2 rounded-sm border border-[#D9E2EC] p-3 text-xs text-[#243B53]">
                    <input
                      type="checkbox"
                      checked={disclaimerAck}
                      onChange={(e) => setDisclaimerAck(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      I confirm that I have reviewed all commercial terms, party details, and clauses, and understand
                      that generated agreements should be reviewed by a qualified legal professional prior to execution.
                    </span>
                  </label>

                  {unresolvedDetails.length > 0 && (
                    <div className="rounded-sm border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                      <p className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="h-4 w-4" /> Unresolved variables must be filled before generating:
                      </p>
                      <ul className="mt-1 list-disc pl-5">
                        {unresolvedDetails.map((u) => (
                          <li key={u.location}>
                            {u.location}: {u.variables.map((v) => `{{${v}}}`).join(", ")}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {!isLocked && (
                      <Button
                        disabled={generating || !disclaimerAck}
                        onClick={handleGenerateFinal}
                        className="rounded-sm gap-1.5 bg-[#102A43] text-white hover:bg-[#334E68]"
                      >
                        <FileCheck2 className="h-4 w-4" />
                        {generating ? "Generating PDF..." : "Generate Final Agreement"}
                      </Button>
                    )}
                    <Button variant="outline" onClick={() => handleDownloadPdf("preview")} className="rounded-sm gap-1.5">
                      <FileText className="h-4 w-4" /> Open PDF Preview
                    </Button>
                    <Button variant="outline" onClick={() => handleDownloadPdf("download")} className="rounded-sm gap-1.5">
                      <Download className="h-4 w-4" /> Download PDF
                    </Button>
                  </div>
                </div>
              )}

              {/* Step Footer Navigation */}
              <div className="flex items-center justify-between border-t border-[#E5E9F0] pt-4">
                <Button variant="outline" size="sm" disabled={step <= 1} onClick={() => setStep((s) => s - 1)} className="gap-1">
                  <ArrowLeft className="h-3.5 w-3.5" /> Previous
                </Button>
                <span className="text-[11px] font-medium text-slate-500">
                  Step {step} of {STEPS.length}
                </span>
                <Button size="sm" disabled={step >= STEPS.length} onClick={() => setStep((s) => s + 1)} className="gap-1 bg-[#102A43] text-white hover:bg-[#334E68]">
                  Next <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* RIGHT: LIVE A4 PREVIEW */}
        <div className={`lg:col-span-6 ${mobileTab === "editor" ? "hidden lg:block" : ""}`}>
          <div className="lg:sticky lg:top-20">
            <AgreementDocumentPreview data={previewData} />
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
