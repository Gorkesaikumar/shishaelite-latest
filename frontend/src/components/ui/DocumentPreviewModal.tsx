import { useEffect, useState } from "react";
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  X,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";

export interface PreviewableDocument {
  id: string;
  title?: string;
  original_filename: string;
  file_size: number;
  content_type?: string;
  preview_url: string;
  download_url: string;
}

interface DocumentPreviewModalProps {
  document: PreviewableDocument | null;
  onClose: () => void;
  onDownload?: (doc: PreviewableDocument) => void;
}

function normalizeApiPath(url: string): string {
  return url.replace(/^\/api\/v1/, "");
}

function formatBytes(bytes: number): string {
  if (!bytes) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx >= 0 ? filename.slice(idx + 1).toLowerCase() : "";
}

function resolveMimeType(doc: PreviewableDocument, headerType?: string): string {
  const cleanHeader = (headerType || "").split(";")[0].trim().toLowerCase();
  if (doc.content_type && doc.content_type !== "application/octet-stream") {
    return doc.content_type.toLowerCase();
  }
  if (cleanHeader && cleanHeader !== "application/octet-stream") {
    return cleanHeader;
  }
  const ext = getFileExtension(doc.original_filename);
  if (ext === "pdf") return "application/pdf";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return "application/octet-stream";
}

function detectPreviewKind(mimeType: string, filename: string): "pdf" | "image" | "unsupported" {
  const ext = getFileExtension(filename);
  if (mimeType === "application/pdf" || ext === "pdf") return "pdf";
  if (
    mimeType.startsWith("image/") ||
    ["jpg", "jpeg", "png", "webp", "gif"].includes(ext)
  ) {
    return "image";
  }
  return "unsupported";
}

export function DocumentPreviewModal({
  document: doc,
  onClose,
  onDownload,
}: DocumentPreviewModalProps) {
  const [blobUrl, setBlobUrl] = useState<string>("");
  const [mimeType, setMimeType] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");
  const [downloading, setDownloading] = useState(false);

  // Close on Escape key & lock body scroll while open
  useEffect(() => {
    if (!doc) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = window.document.body.style.overflow;
    window.document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [doc, onClose]);

  // Fetch file as authenticated Blob and revoke object URL on close/unmount
  useEffect(() => {
    if (!doc) {
      setBlobUrl("");
      setMimeType("");
      setError("");
      setLoading(false);
      return;
    }

    let cancelled = false;
    let objectUrl = "";

    const loadDocument = async () => {
      setLoading(true);
      setError("");
      setBlobUrl("");

      try {
        const path = normalizeApiPath(doc.preview_url || `${doc.download_url}?mode=preview`);
        const res = await apiClient.get(path, { responseType: "blob" });
        if (cancelled) return;

        const resolvedType = resolveMimeType(doc, String(res.headers["content-type"] || ""));
        const blob = new Blob([res.data], { type: resolvedType });
        objectUrl = URL.createObjectURL(blob);

        setMimeType(resolvedType);
        setBlobUrl(objectUrl);
      } catch (err: unknown) {
        if (cancelled) return;
        const statusCode = (err as { response?: { status?: number } })?.response?.status;
        if (statusCode === 404) {
          setError("The requested document could not be found in private storage.");
        } else if (statusCode === 403) {
          setError("You do not have permission to preview this document.");
        } else {
          setError("Unable to load document preview right now. Please try downloading instead.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadDocument();

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [doc]);

  if (!doc) return null;

  const displayName = doc.original_filename || doc.title || "Document";
  const extLabel = getFileExtension(displayName).toUpperCase() || "FILE";
  const previewKind = detectPreviewKind(mimeType, displayName);

  const handleDownloadClick = async () => {
    if (onDownload) {
      onDownload(doc);
      return;
    }
    setDownloading(true);
    try {
      const path = normalizeApiPath(doc.download_url);
      const res = await apiClient.get(path, { responseType: "blob" });
      const resolvedType = resolveMimeType(doc, String(res.headers["content-type"] || ""));
      const blob = new Blob([res.data], { type: resolvedType });
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = displayName;
      window.document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#071B4D]/75 p-3 sm:p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="document-preview-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-sm border border-[#E5E9F0] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E9F0] bg-[#F8FAFC] px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-[#E5E9F0] bg-white text-[#2459A6]">
              {previewKind === "image" ? (
                <ImageIcon className="h-5 w-5" />
              ) : (
                <FileText className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="document-preview-modal-title"
                className="truncate text-sm font-bold text-[#102B50] sm:text-base"
                title={displayName}
              >
                {displayName}
              </h2>
              <p className="text-xs text-slate-500">
                {extLabel}
                {doc.file_size ? ` • ${formatBytes(doc.file_size)}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {blobUrl && (
              <a
                href={blobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#102B50] transition-colors hover:border-[#2459A6] hover:bg-[#F1F5F9]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open in New Tab
              </a>
            )}

            <Button
              variant="primary"
              size="sm"
              disabled={downloading}
              onClick={handleDownloadClick}
              className="gap-1.5 rounded-sm"
            >
              {downloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Download
            </Button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm border border-transparent text-slate-500 transition-colors hover:border-slate-200 hover:bg-white hover:text-[#102B50] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2459A6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="relative flex flex-1 items-center justify-center overflow-auto bg-slate-100">
          {loading ? (
            <div className="flex flex-col items-center gap-3 p-8 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#2459A6]" />
              <p className="text-sm font-medium text-[#102B50]">Loading document preview…</p>
            </div>
          ) : error ? (
            <div className="max-w-md rounded-sm border border-red-200 bg-white p-8 text-center shadow-sm">
              <AlertCircle className="mx-auto h-10 w-10 text-red-600" />
              <h3 className="mt-3 text-base font-bold text-[#102B50]">Preview Unavailable</h3>
              <p className="mt-1.5 text-sm text-slate-600">{error}</p>
              <div className="mt-5 flex justify-center gap-2">
                <Button variant="primary" size="sm" onClick={handleDownloadClick} className="gap-1.5">
                  <Download className="h-3.5 w-3.5" /> Download File
                </Button>
                <Button variant="outline" size="sm" onClick={onClose}>
                  Close
                </Button>
              </div>
            </div>
          ) : blobUrl && previewKind === "pdf" ? (
            <iframe
              src={blobUrl}
              title={displayName}
              className="h-full w-full border-0 bg-white"
            />
          ) : blobUrl && previewKind === "image" ? (
            <div className="flex h-full w-full items-center justify-center p-4 sm:p-8">
              <img
                src={blobUrl}
                alt={displayName}
                className="max-h-full max-w-full rounded-sm border border-[#E5E9F0] bg-white object-contain shadow-sm"
              />
            </div>
          ) : blobUrl ? (
            <div className="max-w-md rounded-sm border border-[#E5E9F0] bg-white p-8 text-center shadow-sm">
              <FileText className="mx-auto h-10 w-10 text-[#2459A6]" />
              <h3 className="mt-3 text-base font-bold text-[#102B50]">
                Preview Not Supported for {extLabel}
              </h3>
              <p className="mt-1.5 text-sm text-slate-600">
                This file type cannot be rendered inline in the browser. Download the file to view it locally.
              </p>
              <div className="mt-5 flex justify-center gap-2">
                <Button variant="primary" size="sm" onClick={handleDownloadClick} className="gap-1.5">
                  <Download className="h-3.5 w-3.5" /> Download File
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
