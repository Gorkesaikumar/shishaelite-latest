import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileCheck2,
  History,
  Info,
  PenTool,
  RefreshCw,
  Save,
  ShieldCheck,
  Upload,
  User,
  X,
} from "lucide-react";
import { AdminLayout } from "@/features/admin/AdminLayout";
import { useAuth } from "@/app/providers/AuthProvider";
import {
  signatureApi,
  type AuthorizedSignatureDetailResponse,
} from "./signatureApi";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXTS = new Set(["png", "jpg", "jpeg", "webp"]);

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function AuthorizedSignaturePage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === "SUPER_ADMIN";

  const [data, setData] = useState<AuthorizedSignatureDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [currentPreviewUrl, setCurrentPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedPreviewUrl, setSelectedPreviewUrl] = useState<string | null>(null);
  const [selectedDims, setSelectedDims] = useState<{ w: number; h: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [previewBg, setPreviewBg] = useState<"paper" | "grid">("grid");

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadSignature = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const detail = await signatureApi.getDetail();
      setData(detail);
      if (detail.has_active_signature) {
        try {
          const blobUrl = await signatureApi.fetchPreviewBlobUrl();
          setCurrentPreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return blobUrl;
          });
        } catch {
          setCurrentPreviewUrl(null);
        }
      } else {
        setCurrentPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      }
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 403) {
        setError("Only Super Admin users are authorized to manage the official signature.");
      } else {
        setError("Unable to load authorized signature details. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isSuperAdmin) {
      void loadSignature();
    } else {
      setLoading(false);
      setError("Only Super Admin users are authorized to manage the official signature.");
    }
    return () => {
      setCurrentPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setSelectedPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [isSuperAdmin, loadSignature]);

  const handleFileCandidate = (file: File | null | undefined) => {
    setSuccessMsg(null);
    if (!file) return;

    setError(null);
    if (file.size <= 0) {
      setError("The selected file is empty.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Signature file size must not exceed 5 MB.");
      return;
    }
    const ext = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() || "" : "";
    if (!ALLOWED_EXTS.has(ext)) {
      setError(`Unsupported format '.${ext || "unknown"}'. Allowed formats: PNG, JPG, JPEG, WebP.`);
      return;
    }
    if (file.type && !["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(file.type.toLowerCase())) {
      setError("Invalid image file type. Only PNG, JPG/JPEG, and WebP images are supported.");
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => {
      if (probe.naturalWidth < 50 || probe.naturalHeight < 20) {
        URL.revokeObjectURL(objectUrl);
        setError(`Image dimensions (${probe.naturalWidth}×${probe.naturalHeight}px) are too small. Minimum: 50×20px.`);
        return;
      }
      setSelectedPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return objectUrl;
      });
      setSelectedDims({ w: probe.naturalWidth, h: probe.naturalHeight });
      setSelectedFile(file);
    };
    probe.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setError("The selected file appears to be corrupted or cannot be read as an image.");
    };
    probe.src = objectUrl;
  };

  const cancelSelection = () => {
    setSelectedFile(null);
    setSelectedDims(null);
    setSelectedPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSave = async () => {
    if (!selectedFile) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const resp = data?.has_active_signature
        ? await signatureApi.replace(selectedFile)
        : await signatureApi.upload(selectedFile);
      setData(resp);
      cancelSelection();
      if (resp.has_active_signature) {
        const blobUrl = await signatureApi.fetchPreviewBlobUrl();
        setCurrentPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return blobUrl;
        });
      }
      setSuccessMsg(resp.message || "Official signature saved successfully.");
    } catch (err: unknown) {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Failed to save official signature. Please verify the file and try again.";
      setError(detail);
    } finally {
      setSaving(false);
    }
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    handleFileCandidate(file);
  };

  const activeSig = data?.signature || null;
  const hasActive = Boolean(data?.has_active_signature && activeSig);

  const previewBgClass =
    previewBg === "grid"
      ? "bg-[linear-gradient(45deg,#f1f5f9_25%,transparent_25%),linear-gradient(-45deg,#f1f5f9_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#f1f5f9_75%),linear-gradient(-45deg,transparent_75%,#f1f5f9_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0px] bg-white"
      : "bg-white";

  return (
    <AdminLayout
      title="Authorized Signature Management"
      subtitle="Upload and manage the official ShikshaElite handwritten signature embedded in newly generated Invoices, MOUs, and SLAs."
      actions={
        isSuperAdmin ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadSignature()}
              disabled={loading || saving}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-sm border border-[#D9E2EC] bg-white px-3 text-xs font-semibold text-[#102B50] transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={saving}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-sm bg-[#102B50] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#0B1E38] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5 text-[#F5B400]" />
              {hasActive ? "Replace Signature" : "Upload New Signature"}
            </button>
          </div>
        ) : undefined
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => handleFileCandidate(e.target.files?.[0])}
        aria-label="Select signature image file"
      />

      <div className="mx-auto max-w-5xl space-y-6">
        {/* Alerts */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-sm border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div className="flex-1">{error}</div>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
              className="cursor-pointer text-red-500 hover:text-red-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-sm border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div className="flex-1">{successMsg}</div>
            <button
              type="button"
              onClick={() => setSuccessMsg(null)}
              aria-label="Dismiss notice"
              className="cursor-pointer text-emerald-600 hover:text-emerald-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Security & Usage Info */}
        <div className="flex items-start gap-3 rounded-sm border border-[#D9E2EC] border-l-4 border-l-[#C7A35A] bg-white px-4 py-3.5 shadow-sm">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#102B50]" />
          <div className="text-xs leading-relaxed text-slate-600">
            <p className="font-bold text-[#102B50]">
              Protected Official Asset &bull; Automatic PDF Embedding
            </p>
            <p className="mt-0.5">
              Stored securely in private persistent storage (never in public directories). Newly generated{" "}
              <strong className="text-[#102B50]">Invoices</strong>,{" "}
              <strong className="text-[#102B50]">MOUs</strong>, and{" "}
              <strong className="text-[#102B50]">SLAs</strong> automatically embed the active signature.
              Previously issued PDFs remain permanently unchanged when you replace the signature.
            </p>
          </div>
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Current Signature Preview Card */}
          <div className="rounded-sm border border-[#E5E9F0] bg-white shadow-sm lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E9F0] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <PenTool className="h-4 w-4 text-[#102B50]" />
                <h2 className="text-sm font-bold text-[#102B50]">Current Signature Preview</h2>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-sm border border-[#E5E9F0] bg-slate-50 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setPreviewBg("grid")}
                    className={`cursor-pointer rounded-sm px-2 py-0.5 transition-colors ${
                      previewBg === "grid"
                        ? "bg-white text-[#102B50] shadow-sm"
                        : "text-slate-500 hover:text-[#102B50]"
                    }`}
                  >
                    Transparency
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewBg("paper")}
                    className={`cursor-pointer rounded-sm px-2 py-0.5 transition-colors ${
                      previewBg === "paper"
                        ? "bg-white text-[#102B50] shadow-sm"
                        : "text-slate-500 hover:text-[#102B50]"
                    }`}
                  >
                    White Paper
                  </button>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    hasActive
                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                      : "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      hasActive ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                  />
                  {hasActive ? "Active" : "Not Uploaded"}
                </span>
              </div>
            </div>

            <div className="p-5">
              {loading ? (
                <div className="flex h-48 items-center justify-center rounded-sm border border-dashed border-[#D9E2EC] bg-slate-50">
                  <RefreshCw className="h-5 w-5 animate-spin text-slate-400" />
                </div>
              ) : hasActive && currentPreviewUrl ? (
                <div className="space-y-4">
                  <div
                    className={`flex min-h-[190px] flex-col items-center justify-center rounded-sm border border-[#D9E2EC] p-6 ${previewBgClass}`}
                  >
                    <img
                      src={currentPreviewUrl}
                      alt="Official ShikshaElite Authorized Signature"
                      className="max-h-28 max-w-full object-contain"
                    />
                    <div className="mt-4 w-56 border-t border-[#334E68] pt-1.5 text-center">
                      <p className="text-[11px] font-bold text-[#102B50]">Authorized Signatory</p>
                      <p className="text-[10px] text-slate-500">For ShikshaElite</p>
                    </div>
                  </div>

                  {/* Metadata */}
                  <dl className="grid grid-cols-1 gap-3 rounded-sm border border-[#E5E9F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2">
                    <div className="flex items-start gap-2">
                      <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C7A35A]" />
                      <div>
                        <dt className="font-semibold text-slate-500">Last Updated</dt>
                        <dd className="mt-0.5 font-bold text-[#102B50]">
                          {formatDateTime(activeSig?.updated_at)}
                        </dd>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <User className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C7A35A]" />
                      <div>
                        <dt className="font-semibold text-slate-500">Uploaded By</dt>
                        <dd className="mt-0.5 font-bold text-[#102B50]">
                          {activeSig?.uploaded_by_name || activeSig?.uploaded_by_email || "Super Admin"}
                        </dd>
                        {activeSig?.uploaded_by_email && (
                          <dd className="text-[11px] text-slate-500">{activeSig.uploaded_by_email}</dd>
                        )}
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <FileCheck2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C7A35A]" />
                      <div>
                        <dt className="font-semibold text-slate-500">File Details</dt>
                        <dd className="mt-0.5 font-medium text-[#102B50]">
                          {activeSig?.original_filename}
                        </dd>
                        <dd className="text-[11px] text-slate-500">
                          {activeSig?.width_px}×{activeSig?.height_px}px &bull;{" "}
                          {formatBytes(activeSig?.file_size_bytes || 0)} &bull;{" "}
                          {activeSig?.content_type?.replace("image/", "").toUpperCase()}
                        </dd>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C7A35A]" />
                      <div>
                        <dt className="font-semibold text-slate-500">Embedded Documents</dt>
                        <dd className="mt-0.5 font-medium text-[#102B50]">
                          Invoices, MOUs &amp; SLAs
                        </dd>
                        <dd className="text-[11px] text-slate-500">New documents use this version</dd>
                      </div>
                    </div>
                  </dl>
                </div>
              ) : (
                <div className="flex h-48 flex-col items-center justify-center rounded-sm border border-dashed border-[#D9E2EC] bg-[#F8FAFC] px-6 text-center">
                  <PenTool className="mb-2 h-8 w-8 text-slate-300" />
                  <p className="text-sm font-bold text-[#102B50]">No official signature uploaded yet</p>
                  <p className="mt-1 max-w-sm text-xs text-slate-500">
                    Upload the transparent PNG version of ShikshaElite&apos;s authorized signature so it
                    appears automatically in generated Invoices, MOUs, and SLAs.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Upload / Replace Panel */}
          <div className="rounded-sm border border-[#E5E9F0] bg-white shadow-sm lg:col-span-5">
            <div className="flex items-center gap-2.5 border-b border-[#E5E9F0] px-5 py-3.5">
              <Upload className="h-4 w-4 text-[#102B50]" />
              <h2 className="text-sm font-bold text-[#102B50]">
                {hasActive ? "Replace Signature" : "Upload New Signature"}
              </h2>
            </div>

            <div className="space-y-4 p-5">
              {!selectedFile ? (
                <div
                  role="button"
                  tabIndex={isSuperAdmin ? 0 : -1}
                  onClick={() => isSuperAdmin && fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (isSuperAdmin && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (isSuperAdmin) setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={isSuperAdmin ? onDrop : undefined}
                  className={`flex min-h-[190px] cursor-pointer flex-col items-center justify-center rounded-sm border-2 border-dashed px-5 py-6 text-center transition-colors ${
                    dragActive
                      ? "border-[#F5B400] bg-[#FCF9F0]"
                      : "border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#102B50] hover:bg-slate-50"
                  }`}
                >
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#102B50]/10 text-[#102B50]">
                    <Upload className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-bold text-[#102B50]">
                    Drop signature image here or click to browse
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    PNG (transparent recommended), JPG, JPEG, or WebP &bull; Max 5 MB
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    disabled={!isSuperAdmin}
                    className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-sm border border-[#102B50] bg-white px-4 text-xs font-bold text-[#102B50] transition-colors hover:bg-[#102B50] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {hasActive ? "Replace Signature" : "Upload New Signature"}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-sm border border-[#D6A84F] bg-[#FCF9F0] p-4">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#9A7424]">
                      New Signature Preview (Unsaved)
                    </p>
                    <div
                      className={`flex min-h-[120px] items-center justify-center rounded-sm border border-[#E5E9F0] p-4 ${previewBgClass}`}
                    >
                      {selectedPreviewUrl && (
                        <img
                          src={selectedPreviewUrl}
                          alt="Selected signature preview"
                          className="max-h-24 max-w-full object-contain"
                        />
                      )}
                    </div>
                    <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-600">
                      <span className="truncate font-semibold text-[#102B50]">
                        {selectedFile.name}
                      </span>
                      <span className="shrink-0 pl-2">
                        {selectedDims ? `${selectedDims.w}×${selectedDims.h}px • ` : ""}
                        {formatBytes(selectedFile.size)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSave()}
                      disabled={saving}
                      className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-sm bg-[#102B50] px-4 text-xs font-bold text-white transition-colors hover:bg-[#0B1E38] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {saving ? (
                        <>
                          <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#F5B400]" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <Save className="h-3.5 w-3.5 text-[#F5B400]" />
                          Save Changes
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={cancelSelection}
                      disabled={saving}
                      className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-[#D9E2EC] bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <ul className="space-y-1.5 border-t border-[#E5E9F0] pt-3 text-[11px] text-slate-500">
                <li>&bull; Prefer a transparent PNG for seamless rendering on PDFs.</li>
                <li>&bull; Original handwriting and dark ink proportions are preserved.</li>
                <li>&bull; SVG and executable formats are strictly rejected.</li>
                <li>&bull; Every upload and replacement is recorded in Audit Logs.</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Version History */}
        {data?.history && data.history.length > 0 && (
          <div className="rounded-sm border border-[#E5E9F0] bg-white shadow-sm">
            <div className="flex items-center gap-2.5 border-b border-[#E5E9F0] px-5 py-3.5">
              <History className="h-4 w-4 text-[#102B50]" />
              <h2 className="text-sm font-bold text-[#102B50]">Signature Version History</h2>
              <span className="ml-auto text-[11px] font-medium text-slate-500">
                Archived versions remain tied to historical issued documents
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E9F0] bg-[#F8FAFC] text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-2.5">Status</th>
                    <th className="px-4 py-2.5">File Name</th>
                    <th className="px-4 py-2.5">Dimensions</th>
                    <th className="px-4 py-2.5">Size</th>
                    <th className="px-4 py-2.5">Uploaded By</th>
                    <th className="px-5 py-2.5">Uploaded At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E9F0]">
                  {data.history.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            item.is_active
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-[#102B50]">
                        {item.original_filename || "signature.png"}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">
                        {item.width_px}×{item.height_px}px
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">
                        {formatBytes(item.file_size_bytes)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {item.uploaded_by_name || item.uploaded_by_email || "Super Admin"}
                      </td>
                      <td className="px-5 py-3 tabular-nums text-slate-600">
                        {formatDateTime(item.updated_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
