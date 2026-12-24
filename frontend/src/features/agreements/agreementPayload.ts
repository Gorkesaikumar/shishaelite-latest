import type {
  Agreement,
  AgreementClause,
  AgreementParty,
  AgreementSignature,
  AgreementType,
  CommercialTerms,
} from "./agreementsApi";

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(year, month - 1, day);
  return dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day;
}

function formatIso(year: number, month: number, day: number): string | null {
  if (!isValidCalendarDate(year, month, day)) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Normalize a frontend date value to ISO 8601 `YYYY-MM-DD` for Django REST Framework.
 *
 * - Returns `null` for empty/null/undefined values and for unparseable/invalid dates.
 * - Uses local calendar components for JS `Date` objects to avoid timezone shifts.
 * - Supports `YYYY-MM-DD`, ISO datetime prefixes (`YYYY-MM-DDT...`),
 *   `DD-MM-YYYY`, `DD/MM/YYYY`, and `DD-MMM-YYYY` (e.g. `21-Dec-2026`).
 */
export function normalizeDateForAPI(dateValue: unknown): string | null {
  if (dateValue === null || dateValue === undefined) return null;

  if (dateValue instanceof Date) {
    if (Number.isNaN(dateValue.getTime())) return null;
    return formatIso(dateValue.getFullYear(), dateValue.getMonth() + 1, dateValue.getDate());
  }

  if (typeof dateValue !== "string") return null;
  const trimmed = dateValue.trim();
  if (!trimmed) return null;

  // ISO date or ISO datetime prefix: YYYY-MM-DD or YYYY-MM-DDT...
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(trimmed);
  if (isoMatch) {
    return formatIso(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    return formatIso(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]));
  }

  // DD-MMM-YYYY or DD MMM YYYY (e.g. 21-Dec-2026)
  const dMmmYMatch = /^(\d{1,2})[-\s]([A-Za-z]+)[-\s](\d{4})$/.exec(trimmed);
  if (dMmmYMatch) {
    const monthNum = MONTH_MAP[dMmmYMatch[2].toLowerCase()];
    if (!monthNum) return null;
    return formatIso(Number(dMmmYMatch[3]), monthNum, Number(dMmmYMatch[1]));
  }

  return null;
}

/** True when the user supplied a non-empty date value that cannot be normalized to YYYY-MM-DD. */
export function isInvalidNonEmptyDate(dateValue: unknown): boolean {
  if (dateValue === null || dateValue === undefined) return false;
  if (typeof dateValue === "string" && !dateValue.trim()) return false;
  return normalizeDateForAPI(dateValue) === null;
}

export interface AgreementFormState {
  agreementNumber: string;
  prefix: string;
  title: string;
  agreementType: AgreementType;
  documentDate: string;
  effectiveDate: string;
  expiryDate: string;
  durationLabel: string;
  referenceNumber: string;
  versionNumber: string;
  governingState: string;
  governingCountry: string;
  language: string;
  introStatement: string;
  businessProfileId: string;
  clientId: string;
  selectedTemplateId: string;
  commercialTerms: CommercialTerms;
  signaturePlacement: "INLINE" | "DEDICATED_PAGE";
  disclaimerAck: boolean;
  partyA: AgreementParty;
  partyB: AgreementParty;
  clauses: AgreementClause[];
  signatures: AgreementSignature[];
}

export interface AgreementValidationError {
  field: string;
  step: number;
  message: string;
}

function sanitizePartyForAPI(party: AgreementParty): AgreementParty {
  return {
    ...party,
    display_name: (party.display_name || "").trim(),
    legal_name: (party.legal_name || "").trim(),
    organization_type: (party.organization_type || "").trim(),
    affiliation_number: (party.affiliation_number || "").trim(),
    address: (party.address || "").trim(),
    city: (party.city || "").trim(),
    district: (party.district || "").trim(),
    state: (party.state || "").trim(),
    pin_code: (party.pin_code || "").trim(),
    country: (party.country || "India").trim() || "India",
    gstin: (party.gstin || "").trim(),
    pan: (party.pan || "").trim(),
    email: (party.email || "").trim(),
    phone: (party.phone || "").trim(),
    website: (party.website || "").trim(),
    representative_name: (party.representative_name || "").trim(),
    representative_designation: (party.representative_designation || "").trim(),
  };
}

function sanitizeSignatureForAPI(sig: AgreementSignature): AgreementSignature {
  const normalizedDate = normalizeDateForAPI(sig.signature_date);
  return {
    ...(sig.id ? { id: sig.id } : {}),
    party_role: sig.party_role,
    signatory_name: (sig.signatory_name || "").trim(),
    designation: (sig.designation || "").trim(),
    signature_date: normalizedDate,
  };
}

/**
 * Centralized frontend-to-backend payload serializer matching Django REST Framework's
 * `AgreementDetailSerializer` contract.
 */
export function buildAgreementPayload(state: AgreementFormState): Partial<Agreement> {
  const docDate = normalizeDateForAPI(state.documentDate);
  const effDate = normalizeDateForAPI(state.effectiveDate);
  const expDate = normalizeDateForAPI(state.expiryDate);

  const normalizedSignatures = state.signatures
    .filter(
      (s) =>
        s.party_role === "PARTY_A" ||
        s.party_role === "PARTY_B" ||
        Boolean((s.signatory_name || "").trim()) ||
        Boolean((s.designation || "").trim()) ||
        Boolean(normalizeDateForAPI(s.signature_date)) ||
        Boolean(s.has_signature_image)
    )
    .map(sanitizeSignatureForAPI);

  return {
    agreement_number: state.agreementNumber.trim() || undefined,
    prefix: state.prefix.trim(),
    title: state.title.trim(),
    agreement_type: state.agreementType,
    document_date: docDate ?? undefined,
    effective_date: effDate ?? undefined,
    expiry_date: expDate,
    duration_label: state.durationLabel.trim(),
    reference_number: state.referenceNumber.trim(),
    version_number: state.versionNumber.trim() || "1.0",
    governing_state: state.governingState.trim(),
    governing_country: state.governingCountry.trim() || "India",
    language: state.language.trim() || "English",
    intro_statement: state.introStatement,
    business_profile: state.businessProfileId || null,
    client: state.clientId || null,
    template: state.selectedTemplateId || null,
    commercial_terms: state.commercialTerms,
    signature_placement: state.signaturePlacement,
    legal_disclaimer_acknowledged: state.disclaimerAck,
    parties: [sanitizePartyForAPI(state.partyA), sanitizePartyForAPI(state.partyB)],
    clauses: state.clauses.map((c, idx) => ({
      ...c,
      clause_number: String(c.clause_number || idx + 1),
      display_order: idx + 1,
    })),
    signatures: normalizedSignatures,
  };
}

/**
 * Validate the agreement form before sending a request to the backend API.
 */
export function validateAgreementForm(
  state: AgreementFormState,
  mode: "draft" | "pdf" | "generate" = "draft"
): AgreementValidationError[] {
  const errors: AgreementValidationError[] = [];

  if (!state.title.trim()) {
    errors.push({ field: "title", step: 1, message: "Agreement title is required." });
  }
  if (!state.agreementType) {
    errors.push({ field: "agreement_type", step: 1, message: "Please select an agreement type." });
  }

  const normalizedDocDate = normalizeDateForAPI(state.documentDate);
  if (!normalizedDocDate) {
    errors.push({ field: "document_date", step: 1, message: "Please enter a valid document date." });
  }

  const normalizedEffDate = normalizeDateForAPI(state.effectiveDate);
  if (!normalizedEffDate) {
    errors.push({ field: "effective_date", step: 1, message: "Please enter a valid effective date." });
  }

  if (isInvalidNonEmptyDate(state.expiryDate)) {
    errors.push({ field: "expiry_date", step: 1, message: "Please enter a valid expiry date." });
  } else if (normalizedEffDate && state.expiryDate.trim()) {
    const normalizedExpDate = normalizeDateForAPI(state.expiryDate);
    if (normalizedExpDate && normalizedExpDate < normalizedEffDate) {
      errors.push({
        field: "expiry_date",
        step: 1,
        message: "Expiry date cannot be earlier than the effective date.",
      });
    }
  }

  if (!state.partyA.display_name.trim()) {
    errors.push({
      field: "party_a.display_name",
      step: 2,
      message: "Party A organization name is required.",
    });
  }

  if (!state.partyB.display_name.trim()) {
    errors.push({
      field: "party_b.display_name",
      step: 2,
      message: "Please select an institution or enter the Party B name.",
    });
  }

  state.signatures.forEach((sig) => {
    const roleLabel =
      sig.party_role === "PARTY_A"
        ? "Party A"
        : sig.party_role === "PARTY_B"
          ? "Party B"
          : sig.party_role;
    if (isInvalidNonEmptyDate(sig.signature_date)) {
      errors.push({
        field: `signatures.${sig.party_role}.signature_date`,
        step: 5,
        message: `Please enter a valid signature date for ${roleLabel}.`,
      });
    }
    if (mode === "generate" && (sig.party_role === "PARTY_A" || sig.party_role === "PARTY_B")) {
      if (!(sig.signatory_name || "").trim()) {
        errors.push({
          field: `signatures.${sig.party_role}.signatory_name`,
          step: 5,
          message: `Authorized signatory name is required for ${roleLabel}.`,
        });
      }
    }
  });

  if (mode === "generate" && state.clauses.length === 0) {
    errors.push({
      field: "clauses",
      step: 4,
      message: "Please add at least one clause before generating the final agreement.",
    });
  }

  return errors;
}

const FIELD_LABELS: Record<string, string> = {
  document_date: "Document Date",
  effective_date: "Effective Date",
  expiry_date: "Expiry Date",
  signature_date: "Signature Date",
  display_name: "Name",
  agreement_number: "Agreement Number",
  title: "Agreement Title",
  agreement_type: "Agreement Type",
  email: "Email",
  website: "Website",
};

function flattenDrfErrors(errors: unknown, prefix = ""): string[] {
  if (!errors) return [];
  if (typeof errors === "string") {
    return [prefix ? `${prefix}: ${errors}` : errors];
  }
  if (Array.isArray(errors)) {
    const messages: string[] = [];
    errors.forEach((item, idx) => {
      if (typeof item === "string") {
        messages.push(prefix ? `${prefix}: ${item}` : item);
      } else if (item && typeof item === "object" && Object.keys(item).length > 0) {
        let itemLabel = prefix ? `${prefix} [${idx + 1}]` : `[${idx + 1}]`;
        if (prefix === "Party") {
          itemLabel = idx === 0 ? "Party A" : idx === 1 ? "Party B" : `Party ${idx + 1}`;
        } else if (prefix === "Signature") {
          itemLabel = idx === 0 ? "Party A Signature" : idx === 1 ? "Party B Signature" : `Signature ${idx + 1}`;
        }
        messages.push(...flattenDrfErrors(item, itemLabel));
      }
    });
    return messages;
  }
  if (typeof errors === "object") {
    const messages: string[] = [];
    Object.entries(errors as Record<string, unknown>).forEach(([key, val]) => {
      let label = FIELD_LABELS[key] || key.replace(/_/g, " ");
      if (key === "parties") label = "Party";
      if (key === "signatures") label = "Signature";
      const nextPrefix =
        key === "parties" || key === "signatures"
          ? label
          : prefix
            ? `${prefix} ${label}`
            : label;
      messages.push(...flattenDrfErrors(val, nextPrefix));
    });
    return messages;
  }
  return [];
}

/**
 * Convert Axios / DRF error payloads into readable user-facing messages.
 * Never exposes raw JSON directly in the UI.
 */
export function formatAgreementApiError(
  err: unknown,
  fallback = "Something went wrong while saving the agreement."
): { message: string; details: string[] } {
  if (import.meta.env.DEV) {
    console.error("[Agreements API Error]", err);
  }

  const axiosErr = err as {
    response?: { status?: number; data?: unknown };
    message?: string;
  };
  const status = axiosErr?.response?.status;
  const data = axiosErr?.response?.data;

  if (!axiosErr?.response) {
    return {
      message: "Network error. Please check your connection and try again.",
      details: [],
    };
  }

  if (status === 401) {
    return {
      message: "Your session has expired. Please sign in again.",
      details: [],
    };
  }

  if (status === 403) {
    return {
      message: "You do not have permission to perform this action.",
      details: [],
    };
  }

  if (status && status >= 500) {
    return {
      message: "A server error occurred while processing the agreement. Please try again shortly.",
      details: [],
    };
  }

  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    const detailList = obj.errors
      ? flattenDrfErrors(obj.errors)
      : flattenDrfErrors(
          Object.fromEntries(
            Object.entries(obj).filter(
              ([k]) => !["error", "status_code", "message", "detail", "unresolved"].includes(k)
            )
          )
        );

    if (detailList.length > 0) {
      return {
        message: "Please fix the following validation issues before continuing:",
        details: detailList,
      };
    }

    if (typeof obj.detail === "string" && obj.detail.trim()) {
      return { message: obj.detail.trim(), details: [] };
    }
    if (typeof obj.message === "string" && obj.message.trim()) {
      return { message: obj.message.trim(), details: [] };
    }
  }

  return { message: fallback, details: [] };
}
