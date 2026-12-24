import { useMemo, useState } from "react";
import { AlertTriangle, Maximize2, Minimize2, ZoomIn, ZoomOut } from "lucide-react";
import { useOfficialSignaturePreview } from "@/features/admin/settings/useOfficialSignaturePreview";
import type { AgreementClause, AgreementParty, AgreementSignature, CommercialTerms } from "./agreementsApi";

export interface PreviewAgreementData {
  agreement_number: string;
  title: string;
  agreement_type: string;
  document_date: string;
  effective_date: string;
  expiry_date?: string | null;
  duration_label?: string;
  reference_number?: string;
  version_number: string;
  governing_state?: string;
  governing_country?: string;
  intro_statement: string;
  commercial_terms: CommercialTerms;
  signature_placement?: "INLINE" | "DEDICATED_PAGE";
  logo_url?: string | null;
  tagline?: string;
  parties: AgreementParty[];
  clauses: AgreementClause[];
  signatures: AgreementSignature[];
}

function fmtDate(val?: string | null): string {
  if (!val) return "—";
  const d = new Date(val + (val.length === 10 ? "T00:00:00" : ""));
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).replace(/ /g, "-");
}

function formatAddress(p?: AgreementParty): string {
  if (!p) return "";
  const lines = [p.address?.trim()].filter(Boolean) as string[];
  const loc = [p.city, p.district ? `Dist. ${p.district}` : "", p.state && p.pin_code ? `${p.state} - ${p.pin_code}` : p.state || p.pin_code]
    .filter((x) => x && !(p.address || "").toLowerCase().includes(x.toLowerCase()));
  if (loc.length) lines.push(loc.join(", "));
  return lines.join(", ");
}

function sanitizePreviewHtml(raw: string): string {
  if (!raw) return "";
  // Basic client-side defense-in-depth on top of server sanitization
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]*)/gi, "")
    .replace(/javascript:/gi, "");
}

function resolveVars(
  text: string,
  ctx: Record<string, string>,
  highlightMissing = true
): { html: string; unresolved: string[] } {
  const unresolved: string[] = [];
  const html = (text || "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    const val = ctx[key];
    if (!val || !val.trim()) {
      if (!unresolved.includes(key)) unresolved.push(key);
      return highlightMissing
        ? `<span class="rounded bg-amber-100 px-1 font-mono text-[11px] font-semibold text-amber-900 border border-amber-300">${match}</span>`
        : match;
    }
    return val;
  });
  return { html, unresolved };
}

export function AgreementDocumentPreview({ data }: { data: PreviewAgreementData }) {
  const [zoom, setZoom] = useState(100);
  const [fullscreen, setFullscreen] = useState(false);
  const officialSignatureUrl = useOfficialSignaturePreview();

  const partyA = data.parties.find((p) => p.party_role === "PARTY_A");
  const partyB = data.parties.find((p) => p.party_role === "PARTY_B");
  const sigA = data.signatures.find((s) => s.party_role === "PARTY_A");
  const sigB = data.signatures.find((s) => s.party_role === "PARTY_B");
  const w1 = data.signatures.find((s) => s.party_role === "WITNESS_1");
  const w2 = data.signatures.find((s) => s.party_role === "WITNESS_2");

  const ctx = useMemo<Record<string, string>>(
    () => ({
      agreement_number: data.agreement_number || "",
      agreement_title: data.title || "",
      agreement_date: fmtDate(data.document_date),
      effective_date: fmtDate(data.effective_date),
      expiry_date: data.expiry_date ? fmtDate(data.expiry_date) : "",
      agreement_duration: data.duration_label || "",
      reference_number: data.reference_number || "",
      version_number: data.version_number || "1.0",
      governing_state: data.governing_state || "",
      governing_country: data.governing_country || "India",
      party_a_name: partyA?.display_name || "",
      party_a_legal_name: partyA?.legal_name || "",
      party_a_address: formatAddress(partyA),
      party_a_representative: partyA?.representative_name || "",
      party_a_designation: partyA?.representative_designation || "Authorized Signatory",
      party_a_email: partyA?.email || "",
      party_a_phone: partyA?.phone || "",
      party_b_name: partyB?.display_name || "",
      party_b_legal_name: partyB?.legal_name || "",
      party_b_affiliation: partyB?.affiliation_number || "",
      party_b_address: formatAddress(partyB),
      party_b_representative: partyB?.representative_name || "",
      party_b_designation: partyB?.representative_designation || "Authorized Signatory",
      party_b_email: partyB?.email || "",
      party_b_phone: partyB?.phone || "",
      professional_fee: data.commercial_terms?.professional_fee_description || "",
      payment_due_days: data.commercial_terms?.payment_due_days || "",
      replacement_period: data.commercial_terms?.replacement_period || "",
      non_solicitation_period: data.commercial_terms?.non_solicitation_period || "",
      confidentiality_period: data.commercial_terms?.confidentiality_period || "",
      notice_period: data.commercial_terms?.notice_period || "30 days",
    }),
    [data, partyA, partyB]
  );

  const resolvedIntro = useMemo(() => resolveVars(data.intro_statement, ctx), [data.intro_statement, ctx]);
  const resolvedClauses = useMemo(
    () =>
      [...data.clauses]
        .sort((a, b) => a.display_order - b.display_order)
        .map((c) => {
          const t = resolveVars(c.title, ctx, false);
          const body = resolveVars(sanitizePreviewHtml(c.content), ctx, true);
          return {
            ...c,
            resolvedTitle: t.html,
            resolvedBody: body.html,
            unresolved: Array.from(new Set([...t.unresolved, ...body.unresolved])),
          };
        }),
    [data.clauses, ctx]
  );

  const allUnresolved = useMemo(() => {
    const keys = new Set<string>(resolvedIntro.unresolved);
    resolvedClauses.forEach((c) => c.unresolved.forEach((k) => keys.add(k)));
    return Array.from(keys);
  }, [resolvedIntro, resolvedClauses]);

  const estPages = Math.max(
    1,
    Math.ceil(
      (resolvedClauses.reduce((acc, c) => acc + (c.content?.length || 120), 600) +
        (data.signature_placement === "DEDICATED_PAGE" ? 1600 : 0)) /
        2600
    )
  );

  const paName = partyA?.display_name || "Party A";
  const pbName = partyB?.display_name || "Party B";

  const wrapperClass = fullscreen
    ? "fixed inset-0 z-50 flex flex-col bg-[#1E293B]/95 p-4"
    : "flex flex-col rounded-sm border border-[#D9E2EC] bg-[#E8EEF5]";

  return (
    <div className={wrapperClass}>
      {/* Preview Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-sm border-b border-[#D9E2EC] bg-white px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span className="font-bold text-[#102A43]">A4 Live Preview</span>
          <span className="rounded-sm bg-[#F4F7FA] px-1.5 py-0.5 text-[11px] font-medium text-[#334E68]">
            ~{estPages} {estPages === 1 ? "page" : "pages"}
          </span>
          {allUnresolved.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-sm bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200">
              <AlertTriangle className="h-3 w-3" /> {allUnresolved.length} missing var{allUnresolved.length > 1 ? "s" : ""}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(60, z - 10))}
            aria-label="Zoom out"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-center text-[11px] font-semibold tabular-nums text-[#102A43]">
            {zoom}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(130, z + 10))}
            aria-label="Zoom in"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen preview"}
            className="ml-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Scrollable Paper Canvas */}
      <div className="flex-1 overflow-auto p-4">
        <div
          className="mx-auto bg-white shadow-lg transition-transform origin-top"
          style={{
            width: "210mm",
            minHeight: "297mm",
            transform: `scale(${zoom / 100})`,
            transformOrigin: "top center",
            marginBottom: `${Math.max(0, (zoom - 100) * 3)}px`,
          }}
        >
          {/* Top Navy + Gold Strip */}
          <div className="h-1.5 bg-[#102A43]" />
          <div className="h-[3px] bg-[#D6A84F]" />

          <div className="flex min-h-[285mm] flex-col justify-between px-[18mm] py-[13mm] text-[#243B53]">
            <div>
              {/* Header */}
              {data.agreement_type === "SLA" ? (
                <>
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 max-w-[52%]">
                      {(() => {
                        const isShikshaBrand =
                          !paName ||
                          paName.toLowerCase().replace(/[^a-z0-9]/g, "").includes("shikshaelite");
                        const effectiveLogoUrl =
                          data.logo_url || (isShikshaBrand ? "/shikshaelite-official-logo.png" : null);
                        if (effectiveLogoUrl) {
                          return (
                            <img
                              src={effectiveLogoUrl}
                              alt={paName}
                              className="max-h-[76px] w-auto max-w-[220px] object-contain"
                            />
                          );
                        }
                        return (
                          <h2 className="font-sans text-xl font-extrabold tracking-tight text-[#102A43]">
                            {paName}
                          </h2>
                        );
                      })()}
                      <p className="mt-1 text-[9.5px] text-[#627D98]">
                        {[partyA?.legal_name, partyA?.email, partyA?.phone]
                          .filter(Boolean)
                          .join("  |  ")}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <h1 className="font-sans text-[15px] font-extrabold uppercase tracking-wide text-[#102A43]">
                        {data.title || "SERVICE LEVEL AGREEMENT"}
                      </h1>
                      <div className="mt-1 space-y-0.5 text-[10px] text-[#334E68]">
                        <p>
                          <span className="font-bold text-[#102A43]">Agreement No.:</span>{" "}
                          {data.agreement_number || "Auto-assigned"}
                        </p>
                        <p>
                          <span className="font-bold text-[#102A43]">Date:</span>{" "}
                          {fmtDate(data.document_date)}
                        </p>
                        <p>
                          <span className="font-bold text-[#102A43]">Effective:</span>{" "}
                          {fmtDate(data.effective_date)}
                        </p>
                        {data.expiry_date && (
                          <p>
                            <span className="font-bold text-[#102A43]">Expiry:</span>{" "}
                            {fmtDate(data.expiry_date)}
                          </p>
                        )}
                        <p>
                          <span className="font-bold text-[#102A43]">Version:</span>{" "}
                          {data.version_number || "1.0"}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="my-3 border-t-2 border-[#102A43]" />
                  <div className="-mt-2.5 mb-5 border-t border-[#D6A84F]" />
                </>
              ) : (
                <>
                  <div className="text-center">
                    {(() => {
                      const isShikshaBrand =
                        !paName ||
                        paName.toLowerCase().replace(/[^a-z0-9]/g, "").includes("shikshaelite");
                      const effectiveLogoUrl =
                        data.logo_url || (isShikshaBrand ? "/shikshaelite-official-logo.png" : null);
                      if (effectiveLogoUrl) {
                        return (
                          <img
                            src={effectiveLogoUrl}
                            alt={paName}
                            className="mx-auto mb-1.5 max-h-[76px] w-auto max-w-[230px] object-contain"
                          />
                        );
                      }
                      return (
                        <h2 className="font-sans text-xl font-extrabold tracking-tight text-[#102A43]">
                          {paName}
                        </h2>
                      );
                    })()}
                    <p className="mt-0.5 text-[10px] text-[#627D98]">
                      {[partyA?.legal_name, partyA?.email, partyA?.phone, partyA?.website]
                        .filter(Boolean)
                        .join("  |  ")}
                    </p>
                  </div>

                  <div className="my-3 border-t-2 border-[#102A43]" />
                  <div className="-mt-2.5 mb-5 border-t border-[#D6A84F]" />

                  {/* Title & Meta Strip */}
                  <h1 className="text-center font-sans text-[17px] font-extrabold uppercase tracking-wide text-[#102A43]">
                    {data.title || "SERVICE LEVEL AGREEMENT"}
                  </h1>
                  <div className="mt-2 rounded-sm border border-[#D9E2EC] bg-[#F4F7FA] px-3 py-1.5 text-center text-[10.5px] text-[#334E68]">
                    <span className="font-bold text-[#102A43]">Agreement No.:</span>{" "}
                    {data.agreement_number || "Auto-assigned"} &nbsp;&bull;&nbsp;{" "}
                    <span className="font-bold text-[#102A43]">Date:</span> {fmtDate(data.document_date)}{" "}
                    &nbsp;&bull;&nbsp; <span className="font-bold text-[#102A43]">Effective:</span>{" "}
                    {fmtDate(data.effective_date)}
                    {data.expiry_date && (
                      <>
                        {" "}
                        &nbsp;&bull;&nbsp; <span className="font-bold text-[#102A43]">Expiry:</span>{" "}
                        {fmtDate(data.expiry_date)}
                      </>
                    )}{" "}
                    &nbsp;&bull;&nbsp; <span className="font-bold text-[#102A43]">Version:</span>{" "}
                    {data.version_number || "1.0"}
                  </div>
                </>
              )}

              {/* Introduction */}
              <p
                className="mt-4 font-serif text-[12.5px] leading-relaxed text-[#243B53]"
                dangerouslySetInnerHTML={{ __html: resolvedIntro.html }}
              />

              {/* Party Cards */}
              <div className="mt-4 grid grid-cols-2 gap-4">
                {[
                  { heading: "PARTY A (SERVICE PROVIDER)", p: partyA, accent: "border-t-[#102A43]" },
                  { heading: "PARTY B (CLIENT / INSTITUTION)", p: partyB, accent: "border-t-[#D6A84F]" },
                ].map(({ heading, p, accent }) => (
                  <div
                    key={heading}
                    className={`border border-[#D9E2EC] border-t-2 ${accent} bg-[#F4F7FA] p-3 font-serif text-[11.5px] leading-snug`}
                  >
                    <p className="mb-1.5 font-sans text-[10px] font-bold uppercase tracking-wider text-[#102A43]">
                      {heading}
                    </p>
                    <p className="text-[13px] font-bold text-[#102A43]">{p?.display_name || "—"}</p>
                    {p?.legal_name && (
                      <p>
                        <strong>Legal Name:</strong> {p.legal_name}
                      </p>
                    )}
                    {p?.organization_type && (
                      <p>
                        <strong>Type:</strong> {p.organization_type}
                      </p>
                    )}
                    {p?.affiliation_number && (
                      <p>
                        <strong>Affiliation No.:</strong> {p.affiliation_number}
                      </p>
                    )}
                    {formatAddress(p) && <p className="mt-0.5">{formatAddress(p)}</p>}
                    {(p?.gstin || p?.pan) && (
                      <p className="mt-0.5">
                        {p?.gstin && (
                          <>
                            <strong>GSTIN:</strong> {p.gstin}
                          </>
                        )}
                        {p?.gstin && p?.pan && " | "}
                        {p?.pan && (
                          <>
                            <strong>PAN:</strong> {p.pan}
                          </>
                        )}
                      </p>
                    )}
                    {(p?.email || p?.phone) && (
                      <p className="mt-0.5 text-[10.5px] text-[#334E68]">
                        {[p?.email, p?.phone].filter(Boolean).join(" • ")}
                      </p>
                    )}
                    {p?.representative_name && (
                      <p className="mt-1">
                        <strong>Represented by:</strong> {p.representative_name}
                        {p.representative_designation ? ` (${p.representative_designation})` : ""}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {/* Clauses */}
              <div className="mt-5 space-y-3.5">
                {resolvedClauses.map((clause, i) => (
                  <section
                    key={`${clause.clause_number}-${i}`}
                    className={
                      clause.is_highlighted
                        ? "border border-[#D9E2EC] border-l-[3px] border-l-[#D6A84F] bg-[#FCF9F0] px-3.5 py-2.5"
                        : ""
                    }
                  >
                    <h3 className="font-sans text-[12px] font-bold uppercase tracking-wide text-[#102A43]">
                      {clause.clause_number ? `${clause.clause_number}. ` : ""}
                      {clause.resolvedTitle}
                    </h3>
                    <div
                      className="mt-1 font-serif text-[12px] leading-relaxed text-[#243B53] [&_blockquote]:my-1.5 [&_blockquote]:border-l-2 [&_blockquote]:border-[#D6A84F] [&_blockquote]:bg-[#FCF9F0] [&_blockquote]:px-3 [&_blockquote]:py-1.5 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-1.5 [&_table]:my-2 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-[#D9E2EC] [&_td]:px-2 [&_td]:py-1 [&_td]:text-[11px] [&_th]:border [&_th]:border-[#102A43] [&_th]:bg-[#102A43] [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_th]:text-[11px] [&_th]:text-white [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-1"
                      dangerouslySetInnerHTML={{ __html: clause.resolvedBody }}
                    />
                  </section>
                ))}
              </div>

              {/* Signature Block */}
              <div className="mt-7 pt-2">
                <p className="font-serif text-[12px] text-[#243B53]">
                  IN WITNESS WHEREOF, the parties hereto have executed this Agreement on the date
                  first written above.
                </p>
                <div className="mt-5 grid grid-cols-2 gap-8">
                  {[
                    {
                      label: `For ${paName} (Party A)`,
                      sig: sigA,
                      isPartyA: true,
                      fallbackName: partyA?.representative_name,
                      fallbackDesig: partyA?.representative_designation || "Authorized Signatory",
                    },
                    {
                      label: `For ${pbName} (Party B)`,
                      sig: sigB,
                      isPartyA: false,
                      fallbackName: partyB?.representative_name,
                      fallbackDesig: partyB?.representative_designation || "Authorized Signatory",
                    },
                  ].map(({ label, sig, isPartyA, fallbackName, fallbackDesig }) => (
                    <div key={label}>
                      <p className="font-sans text-[12px] font-bold text-[#102A43]">{label}</p>
                      <div className="flex h-16 items-end gap-2">
                        {(sig?.signature_image_url || (isPartyA && officialSignatureUrl)) && (
                          <img
                            src={sig?.signature_image_url || (isPartyA ? officialSignatureUrl || "" : "")}
                            alt="Signature"
                            className="max-h-14 max-w-[160px] object-contain"
                          />
                        )}
                        {sig?.seal_image_url && (
                          <img
                            src={sig.seal_image_url}
                            alt="Seal"
                            className="max-h-14 max-w-[70px] object-contain"
                          />
                        )}
                      </div>
                      <div className="w-[92%] border-t border-[#102A43] pt-1.5">
                        <p className="font-sans text-[11.5px] font-bold text-[#243B53]">
                          {sig?.signatory_name || fallbackName || "Authorized Signatory"}
                        </p>
                        <p className="text-[10.5px] text-[#627D98]">
                          {sig?.designation || fallbackDesig}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[#627D98]">
                          Date: {sig?.signature_date ? fmtDate(sig.signature_date) : "____________________"}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {(w1?.signatory_name || w2?.signatory_name) && (
                  <div className="mt-6 grid grid-cols-2 gap-8">
                    {[
                      { label: "Witness 1", sig: w1 },
                      { label: "Witness 2", sig: w2 },
                    ].map(({ label, sig }) => (
                      <div key={label}>
                        <p className="font-sans text-[11px] font-bold text-[#334E68]">{label}</p>
                        <div className="h-10" />
                        <div className="w-[92%] border-t border-[#627D98] pt-1">
                          <p className="text-[10.5px] font-semibold text-[#243B53]">
                            {sig?.signatory_name || "____________________"}
                          </p>
                          <p className="text-[10px] text-[#627D98]">
                            {sig?.designation || "Signature & Name"}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="mt-10 pt-4">
              {data.tagline && (
                <p className="mb-1.5 text-center font-sans text-[9px] font-bold uppercase tracking-[0.14em] text-[#334E68]">
                  {data.tagline}
                </p>
              )}
              <div className="flex items-center justify-between border-t border-[#D9E2EC] pt-2 font-serif text-[10px] text-[#627D98]">
                <span>
                  {paName} &amp; {pbName} - {data.agreement_type} | Ref: {data.agreement_number}
                </span>
                <span>Page 1 of {estPages}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
