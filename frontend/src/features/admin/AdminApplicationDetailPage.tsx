import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Award,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  GraduationCap,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Printer,
  Send,
  User as UserIcon,
  X,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { AdminLayout } from "@/features/admin/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DocumentPreviewModal, type PreviewableDocument } from "@/components/ui/DocumentPreviewModal";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { AdminApplicationDetail, ApplicationDocumentMeta } from "@/types";

type TabKey =
  | "overview"
  | "personal"
  | "education"
  | "experience"
  | "skills"
  | "documents"
  | "answers"
  | "timeline";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "personal", label: "Personal Information" },
  { key: "education", label: "Education" },
  { key: "experience", label: "Experience" },
  { key: "skills", label: "Skills & Certifications" },
  { key: "documents", label: "Resume & Documents" },
  { key: "answers", label: "Application Answers" },
  { key: "timeline", label: "Activity Timeline" },
];

const STATUS_BADGE_VARIANT: Record<string, "blue" | "gold" | "success" | "secondary" | "destructive"> = {
  SUBMITTED: "secondary",
  VIEWED: "blue",
  SHORTLISTED: "gold",
  INTERVIEW: "blue",
  OFFERED: "gold",
  HIRED: "success",
  REJECTED: "destructive",
  WITHDRAWN: "secondary",
};

function valOrNotProvided(val: unknown): string {
  if (val === undefined || val === null) return "Not Provided";
  const str = String(val).trim();
  return str.length > 0 ? str : "Not Provided";
}

function formatBytes(bytes: number): string {
  if (!bytes) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function normalizeApiPath(url: string): string {
  return url.replace(/^\/api\/v1/, "");
}

function getFileExt(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx >= 0 ? filename.slice(idx + 1).toUpperCase() : "FILE";
}

function InfoField({ label, value }: { label: string; value: unknown }) {
  const text = valOrNotProvided(value);
  return (
    <div className="border-b border-slate-100 pb-2.5">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`mt-1 text-sm ${text === "Not Provided" ? "italic text-slate-400" : "font-medium text-[#102B50]"}`}>
        {text}
      </p>
    </div>
  );
}

export function AdminApplicationDetailPage() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [downloadError, setDownloadError] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [photoBlobUrl, setPhotoBlobUrl] = useState<string>("");
  const [previewDoc, setPreviewDoc] = useState<PreviewableDocument | null>(null);

  // Status update modal state
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [targetStatus, setTargetStatus] = useState("");
  const [statusRemarks, setStatusRemarks] = useState("");
  const [statusError, setStatusError] = useState("");
  const [statusSuccess, setStatusSuccess] = useState("");

  // Internal remark composer
  const [newRemark, setNewRemark] = useState("");
  const [remarkMessage, setRemarkMessage] = useState("");

  const {
    data: app,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<AdminApplicationDetail>({
    queryKey: ["admin", "application-detail", applicationId],
    queryFn: async () => (await apiClient.get(`/applications/admin-list/${applicationId}/`)).data,
    enabled: Boolean(applicationId),
    retry: false,
  });

  // Load candidate photo securely using authenticated blob request
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    const loadPhoto = async () => {
      if (!app?.photo_meta?.download_url) {
        setPhotoBlobUrl("");
        return;
      }
      try {
        const res = await apiClient.get(normalizeApiPath(app.photo_meta.preview_url), {
          responseType: "blob",
        });
        if (!active) return;
        objectUrl = URL.createObjectURL(res.data);
        setPhotoBlobUrl(objectUrl);
      } catch {
        if (active) setPhotoBlobUrl("");
      }
    };
    loadPhoto();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [app?.photo_meta?.download_url, app?.photo_meta?.preview_url]);

  const statusMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post(`/applications/admin-list/${applicationId}/update-status/`, {
          status: targetStatus,
          remarks: statusRemarks,
        })
      ).data,
    onSuccess: (updated) => {
      queryClient.setQueryData(["admin", "application-detail", applicationId], updated);
      queryClient.invalidateQueries({ queryKey: ["admin", "applications"] });
      setStatusModalOpen(false);
      setStatusRemarks("");
      setStatusError("");
      setStatusSuccess(`Application status updated to ${updated.status}.`);
      setTimeout(() => setStatusSuccess(""), 4000);
    },
    onError: (err: any) => {
      setStatusError(
        err?.response?.data?.detail || "Unable to update application status."
      );
    },
  });

  const remarkMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post(`/applications/admin-list/${applicationId}/remarks/`, {
          remarks: newRemark,
        })
      ).data,
    onSuccess: (updated) => {
      queryClient.setQueryData(["admin", "application-detail", applicationId], updated);
      setNewRemark("");
      setRemarkMessage("Internal remark saved to timeline.");
      setTimeout(() => setRemarkMessage(""), 3000);
    },
  });

  const handleSecureDownload = async (doc: PreviewableDocument) => {
    setDownloadError("");
    setDownloadingId(doc.id);
    try {
      const url = normalizeApiPath(doc.download_url);
      const res = await apiClient.get(url, { responseType: "blob" });
      const blob = new Blob([res.data], {
        type: doc.content_type || String(res.headers["content-type"] || "application/octet-stream"),
      });
      const objectUrl = URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = doc.original_filename || "document";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err: any) {
      setDownloadError(
        err?.response?.status === 404
          ? "The requested document file could not be found in private storage."
          : "You do not have permission or the file could not be downloaded right now."
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleOpenPreview = (doc: ApplicationDocumentMeta) => {
    setDownloadError("");
    setPreviewDoc({
      id: doc.id,
      title: doc.title,
      original_filename: doc.original_filename,
      file_size: doc.file_size,
      content_type: doc.content_type,
      preview_url: doc.preview_url,
      download_url: doc.download_url,
    });
  };

  const openStatusModal = (preset?: string) => {
    if (!app) return;
    setStatusError("");
    setTargetStatus(preset || app.allowed_status_transitions?.[0] || app.status);
    setStatusRemarks("");
    setStatusModalOpen(true);
  };

  const handlePrint = () => {
    window.print();
  };

  const pInfo = (app?.personal_info || {}) as Record<string, string>;
  const addInfo = (app?.additional_info || {}) as Record<string, string>;
  const profile = app?.candidate_profile;
  const nameParts = (app?.candidate_name || "").trim().split(/\s+/);
  const firstNameDisplay = pInfo.first_name_legal || nameParts[0] || "Not Provided";
  const lastNameDisplay = pInfo.last_name || (nameParts.length > 1 ? nameParts.slice(1).join(" ") : "");
  const initials = (app?.candidate_name || "C")
    .split(/\s+/)
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <AdminLayout
      title="Application Details"
      subtitle={app ? `${app.reference_id || app.id.slice(0, 8).toUpperCase()} • ${app.job_title}` : "Candidate application record"}
    >
      <div className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/admin/applications"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#102B50] hover:text-[#2459A6]"
          >
            <ChevronLeft className="h-4 w-4" />
            Back to Applications
          </Link>
        </div>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-80 w-full" />
          </div>
        ) : isError || !app ? (
          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardContent className="p-12 text-center">
              <AlertCircle className="mx-auto h-10 w-10 text-red-600" />
              <h2 className="mt-3 text-lg font-bold text-[#102B50]">
                {(error as any)?.response?.status === 403
                  ? "Access Denied"
                  : "Application Not Found"}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {(error as any)?.response?.status === 403
                  ? "You do not have permission to view this candidate application."
                  : "The requested application ID could not be loaded or does not exist."}
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <Link to="/admin/applications">
                  <Button variant="primary">Back to Applications</Button>
                </Link>
                <Button variant="outline" onClick={() => refetch()}>
                  Retry
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            {statusSuccess && (
              <div className="no-print flex items-center gap-2 border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {statusSuccess}
              </div>
            )}
            {downloadError && (
              <div className="no-print flex items-center justify-between gap-2 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <span className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {downloadError}
                </span>
                <button
                  type="button"
                  onClick={() => setDownloadError("")}
                  className="cursor-pointer p-1 hover:bg-red-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* HEADER CARD */}
            <Card className="rounded-sm border-[#E5E9F0] shadow-none">
              <CardContent className="p-6">
                <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
                  <div className="flex items-start gap-4">
                    {photoBlobUrl ? (
                      <img
                        src={photoBlobUrl}
                        alt={app.candidate_name}
                        className="h-16 w-16 shrink-0 rounded-sm border border-[#E5E9F0] object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-sm bg-[#071B4D] text-lg font-extrabold text-[#F4B400]">
                        {initials}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-xl font-extrabold text-[#102B50]">{app.candidate_name}</h2>
                        <Badge variant={STATUS_BADGE_VARIANT[app.status] || "blue"}>{app.status}</Badge>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-[#2459A6]">{app.job_title}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="h-3.5 w-3.5 text-slate-400" />
                          {app.organisation_name}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          Applied {new Date(app.applied_at).toLocaleDateString()}
                        </span>
                        <span className="font-mono text-slate-500">
                          ID: {app.reference_id || app.id.slice(0, 8).toUpperCase()}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Header Actions */}
                  <div className="no-print flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!app.resume_meta || downloadingId === app.resume_meta?.id}
                      onClick={() => app.resume_meta && handleSecureDownload(app.resume_meta)}
                      className="gap-1.5"
                      title={!app.resume_meta ? "No resume uploaded for this application" : "Download original resume"}
                    >
                      {downloadingId === app.resume_meta?.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      Download Resume
                    </Button>

                    <Button variant="outline" size="sm" onClick={handlePrint} className="gap-1.5">
                      <Printer className="h-3.5 w-3.5" />
                      Print Application
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      disabled={(app.allowed_status_transitions || []).length === 0}
                      onClick={() => openStatusModal()}
                      className="border-[#071B4D] text-[#071B4D] hover:bg-[#071B4D] hover:text-white"
                    >
                      Update Status
                    </Button>
                  </div>
                </div>
                {!app.resume_meta && (
                  <p className="mt-3 text-xs font-medium text-amber-700">
                    No resume file is attached to this application.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* NAVIGATION TABS */}
            <div className="no-print overflow-x-auto border-b border-[#E5E9F0] bg-white">
              <div className="flex min-w-max">
                {TABS.map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`cursor-pointer border-b-2 px-4 py-3 text-xs font-bold uppercase tracking-wider transition-colors ${
                        active
                          ? "border-[#F4B400] bg-[#F8FAFC] text-[#071B4D]"
                          : "border-transparent text-slate-600 hover:bg-[#F8FAFC] hover:text-[#071B4D]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* TAB PANELS */}
            <div className="no-print">
              {/* 1. OVERVIEW */}
              {activeTab === "overview" && (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                    <CardContent className="p-5">
                      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                        <UserIcon className="h-4 w-4 text-[#2459A6]" /> Personal Details
                      </h3>
                      <p className="mt-3 text-sm font-bold text-[#102B50]">{app.candidate_name}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                        <Mail className="h-3.5 w-3.5" /> {pInfo.preferred_email || app.candidate_email}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                        <Phone className="h-3.5 w-3.5" /> {pInfo.full_phone || app.candidate_mobile || "Not Provided"}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                        <MapPin className="h-3.5 w-3.5" />{" "}
                        {[pInfo.city || profile?.city, pInfo.state || profile?.state].filter(Boolean).join(", ") || "Not Provided"}
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                    <CardContent className="p-5">
                      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                        <Briefcase className="h-4 w-4 text-[#2459A6]" /> Applied Job
                      </h3>
                      <p className="mt-3 text-sm font-bold text-[#102B50]">{app.job_detail?.title || app.job_title}</p>
                      <p className="mt-1 text-xs text-slate-600">{app.organisation_name}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {app.job_detail?.category_name} • {app.job_detail?.city}, {app.job_detail?.state}
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                    <CardContent className="p-5">
                      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                        <GraduationCap className="h-4 w-4 text-[#2459A6]" /> Education Summary
                      </h3>
                      <p className="mt-3 text-2xl font-extrabold text-[#102B50] tabular-nums">
                        {profile?.educations?.length || 0}
                      </p>
                      <p className="text-xs text-slate-600">
                        {profile?.educations?.[0]?.qualification || addInfo.education_summary?.split("\n")[0] || "No records added"}
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                    <CardContent className="p-5">
                      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                        <Briefcase className="h-4 w-4 text-[#2459A6]" /> Work Experience
                      </h3>
                      <p className="mt-3 text-2xl font-extrabold text-[#102B50] tabular-nums">
                        {profile?.total_experience_years ?? app.candidate_experience ?? 0} yrs
                      </p>
                      <p className="text-xs text-slate-600">
                        {profile?.current_designation || app.candidate_designation || "Not specified"}
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                    <CardContent className="p-5">
                      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                        <FileText className="h-4 w-4 text-[#2459A6]" /> Resume Availability
                      </h3>
                      <p className="mt-3 text-sm font-bold text-[#102B50]">
                        {app.resume_meta ? "Available" : "Not Uploaded"}
                      </p>
                      <p className="mt-1 truncate text-xs text-slate-600">
                        {app.resume_meta ? `${app.resume_meta.original_filename} (${formatBytes(app.resume_meta.file_size)})` : "No resume attached"}
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                    <CardContent className="p-5">
                      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                        <Clock className="h-4 w-4 text-[#2459A6]" /> Application Status
                      </h3>
                      <div className="mt-3">
                        <Badge variant={STATUS_BADGE_VARIANT[app.status] || "blue"}>{app.status}</Badge>
                      </div>
                      <p className="mt-2 text-xs text-slate-600">
                        {app.status_history?.length || 0} recorded timeline events
                      </p>
                    </CardContent>
                  </Card>
                </div>
              )}

              {/* 2. PERSONAL INFORMATION */}
              {activeTab === "personal" && (
                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="space-y-8 p-6">
                    <div>
                      <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-[#071B4D]">
                        Basic Details
                      </h3>
                      <div className="grid gap-5 md:grid-cols-2">
                        <InfoField label="First Name (Legal)" value={firstNameDisplay} />
                        <InfoField label="First Name (Preferred)" value={pInfo.first_name_preferred} />
                        <InfoField label="Middle Name" value={pInfo.middle_name} />
                        <InfoField label="Last Name" value={lastNameDisplay} />
                        <InfoField label="Email Address" value={pInfo.preferred_email || app.candidate_email} />
                        <InfoField label="Mobile Number" value={pInfo.full_phone || app.candidate_mobile} />
                        <InfoField label="Date of Birth" value={pInfo.date_of_birth} />
                        <InfoField label="Gender" value={pInfo.gender} />
                      </div>
                    </div>

                    <div>
                      <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-[#071B4D]">
                        Address Information
                      </h3>
                      <div className="grid gap-5 md:grid-cols-2">
                        <InfoField label="Address Line 1" value={pInfo.address_line_1} />
                        <InfoField label="Address Line 2" value={pInfo.address_line_2} />
                        <InfoField label="Country" value={pInfo.country || "India"} />
                        <InfoField label="State / Province" value={pInfo.state || profile?.state} />
                        <InfoField label="City" value={pInfo.city || profile?.city} />
                        <InfoField label="Postal Code" value={pInfo.postal_code} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* 3. EDUCATION */}
              {activeTab === "education" && (
                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="space-y-4 p-6">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#071B4D]">
                      Educational Qualifications
                    </h3>
                    {profile?.educations?.length ? (
                      <div className="space-y-3">
                        {profile.educations.map((edu) => (
                          <div key={edu.id} className="border border-slate-200 bg-[#F8FAFC] p-4">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-bold text-[#102B50]">{edu.qualification}</p>
                                <p className="mt-0.5 text-xs text-slate-600">{edu.institution}</p>
                                {edu.subject_specialisation && (
                                  <p className="mt-1 text-xs text-slate-500">
                                    Specialization: {edu.subject_specialisation}
                                  </p>
                                )}
                              </div>
                              <div className="text-right">
                                <p className="text-xs font-bold text-[#102B50] tabular-nums">
                                  {edu.completion_year || "Year N/A"}
                                </p>
                                {edu.is_teacher_training && (
                                  <Badge variant="success" className="mt-1">Teacher Training</Badge>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : addInfo.education_summary ? (
                      <div className="whitespace-pre-line border border-slate-200 bg-[#F8FAFC] p-4 text-sm text-slate-700">
                        {addInfo.education_summary}
                      </div>
                    ) : (
                      <p className="text-sm italic text-slate-500">No education records provided.</p>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* 4. EXPERIENCE */}
              {activeTab === "experience" && (
                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="space-y-4 p-6">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#071B4D]">
                      Work Experience
                    </h3>
                    {profile?.experiences?.length ? (
                      <div className="space-y-3">
                        {profile.experiences.map((exp) => (
                          <div key={exp.id} className="border border-slate-200 bg-[#F8FAFC] p-4">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-bold text-[#102B50]">{exp.role_title}</p>
                                <p className="text-xs font-medium text-[#2459A6]">{exp.employer_name}</p>
                                {exp.employment_type && (
                                  <p className="mt-0.5 text-xs text-slate-500">
                                    {exp.employment_type.replace("_", " ")}
                                  </p>
                                )}
                              </div>
                              <div className="text-right text-xs text-slate-600 tabular-nums">
                                {exp.start_date} – {exp.is_current ? "Present" : exp.end_date || "N/A"}
                                {exp.is_current && (
                                  <div className="mt-1">
                                    <Badge variant="success">Currently Working</Badge>
                                  </div>
                                )}
                              </div>
                            </div>
                            {exp.responsibilities && (
                              <p className="mt-2.5 whitespace-pre-line text-xs leading-5 text-slate-700">
                                {exp.responsibilities}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : addInfo.experience_summary ? (
                      <div className="whitespace-pre-line border border-slate-200 bg-[#F8FAFC] p-4 text-sm text-slate-700">
                        {addInfo.experience_summary}
                      </div>
                    ) : (
                      <p className="text-sm italic text-slate-500">No professional experience provided.</p>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* 5. SKILLS & CERTIFICATIONS */}
              {activeTab === "skills" && (
                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="space-y-6 p-6">
                    <div>
                      <h3 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#071B4D]">
                        <Award className="h-4 w-4 text-[#2459A6]" /> Skills &amp; Subject Expertise
                      </h3>
                      {profile?.skills?.length ? (
                        <div className="flex flex-wrap gap-2">
                          {profile.skills.map((s) => (
                            <span
                              key={s.id}
                              className="border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#102B50]"
                            >
                              {s.skill} • {s.proficiency} ({s.years_of_experience}y)
                            </span>
                          ))}
                        </div>
                      ) : addInfo.skills ? (
                        <p className="text-sm text-[#102B50]">{addInfo.skills}</p>
                      ) : (
                        <p className="text-sm italic text-slate-500">No skills recorded.</p>
                      )}
                    </div>

                    {((profile?.teaching_subjects || []).length > 0 || (profile?.languages_known || []).length > 0) && (
                      <div className="grid gap-5 border-t border-slate-100 pt-5 md:grid-cols-2">
                        <InfoField label="Teaching Subjects" value={(profile?.teaching_subjects || []).join(", ")} />
                        <InfoField label="Languages Known" value={(profile?.languages_known || []).join(", ")} />
                      </div>
                    )}

                    <div className="border-t border-slate-100 pt-5">
                      <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-[#071B4D]">
                        Certifications
                      </h3>
                      <p className="text-sm text-[#102B50]">
                        {valOrNotProvided(addInfo.certifications)}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* 6. RESUME & DOCUMENTS */}
              {activeTab === "documents" && (
                <div className="space-y-4">
                  <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                    <CardContent className="p-6">
                      <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-[#071B4D]">
                        Primary Application Resume
                      </h3>
                      {app.resume_meta ? (
                        <div className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 bg-[#F8FAFC] p-4">
                          <div className="flex items-start gap-3">
                            <FileText className="mt-0.5 h-6 w-6 text-[#2459A6]" />
                            <div>
                              <p className="text-sm font-bold text-[#102B50]">
                                {app.resume_meta.original_filename}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-600">
                                {getFileExt(app.resume_meta.original_filename)} •{" "}
                                {formatBytes(app.resume_meta.file_size)}
                                {app.resume_meta.uploaded_at
                                  ? ` • Uploaded ${new Date(app.resume_meta.uploaded_at).toLocaleDateString()}`
                                  : ""}
                              </p>
                              <Badge variant="success" className="mt-2">Available</Badge>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenPreview(app.resume_meta!)}
                              className="gap-1.5"
                            >
                              <Eye className="h-3.5 w-3.5" /> Preview
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={downloadingId === app.resume_meta.id}
                              onClick={() => handleSecureDownload(app.resume_meta!)}
                              className="gap-1.5"
                            >
                              <Download className="h-3.5 w-3.5" /> Download Resume
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                          No resume has been uploaded for this application.
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                    <CardContent className="p-6">
                      <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-[#071B4D]">
                        All Candidate Documents
                      </h3>
                      {app.documents?.length ? (
                        <div className="space-y-3">
                          {app.documents.map((doc) => (
                            <div
                              key={doc.id}
                              className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 p-4"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-[#102B50]">
                                  {doc.title || doc.original_filename}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {doc.doc_type} • {getFileExt(doc.original_filename)} •{" "}
                                  {formatBytes(doc.file_size)}
                                  {doc.uploaded_at
                                    ? ` • ${new Date(doc.uploaded_at).toLocaleDateString()}`
                                    : ""}
                                </p>
                              </div>
                              <div className="flex gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleOpenPreview(doc)}
                                  className="gap-1"
                                >
                                  <Eye className="h-3.5 w-3.5" /> Preview
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={downloadingId === doc.id}
                                  onClick={() => handleSecureDownload(doc)}
                                  className="gap-1"
                                >
                                  <Download className="h-3.5 w-3.5" /> Download
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm italic text-slate-500">No documents uploaded by this candidate.</p>
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}

              {/* 7. APPLICATION ANSWERS */}
              {activeTab === "answers" && (
                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="space-y-6 p-6">
                    <div>
                      <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-[#071B4D]">
                        Job-Specific Questions &amp; Answers
                      </h3>
                      {app.resolved_questions?.length ? (
                        <div className="space-y-3">
                          {app.resolved_questions.map((item) => (
                            <div key={item.id} className="border border-slate-200 bg-[#F8FAFC] p-4">
                              <p className="text-xs font-bold text-slate-600">{item.label}</p>
                              <p className="mt-1.5 text-sm font-medium text-[#102B50]">
                                {Array.isArray(item.answer)
                                  ? item.answer.join(", ")
                                  : valOrNotProvided(item.answer)}
                              </p>
                              {item.download_url && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSecureDownload({
                                      id: item.document_id || item.id,
                                      title: item.label,
                                      original_filename: String(item.answer || "attachment"),
                                      file_size: 0,
                                      content_type: "application/octet-stream",
                                      download_url: item.download_url!,
                                      preview_url: `${item.download_url!}?preview=1`,
                                    })
                                  }
                                  className="mt-2 inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#2459A6] hover:underline"
                                >
                                  <Download className="h-3.5 w-3.5" /> Download Attachment
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm italic text-slate-500">
                          No job-specific screening answers were submitted.
                        </p>
                      )}
                    </div>

                    {app.cover_note && (
                      <div className="border-t border-slate-100 pt-5">
                        <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-[#071B4D]">
                          Candidate Cover Note
                        </h3>
                        <p className="whitespace-pre-line text-sm leading-6 text-slate-700">{app.cover_note}</p>
                      </div>
                    )}

                    <div className="border-t border-slate-100 pt-5">
                      <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-[#071B4D]">
                        Additional Candidate Information
                      </h3>
                      <div className="grid gap-5 md:grid-cols-2">
                        <InfoField label="Notice Period" value={addInfo.notice_period || `${profile?.notice_period_days || 30} days`} />
                        <InfoField label="Expected Salary" value={addInfo.expected_salary || profile?.expected_salary_amount} />
                        <InfoField
                          label="LinkedIn Profile"
                          value={
                            addInfo.linkedin_url ? (
                              <a
                                href={addInfo.linkedin_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[#2459A6] hover:underline"
                              >
                                {addInfo.linkedin_url} <ExternalLink className="h-3 w-3" />
                              </a>
                            ) as unknown as string : undefined
                          }
                        />
                        <InfoField label="Portfolio URL" value={addInfo.portfolio_url} />
                        <InfoField
                          label="Declaration / Consent"
                          value={app.declaration_accepted ? "Accepted by candidate" : "Not recorded"}
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* 8. ACTIVITY TIMELINE */}
              {activeTab === "timeline" && (
                <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
                  <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                    <CardContent className="p-6">
                      <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-[#071B4D]">
                        Application Activity &amp; Status History
                      </h3>
                      {app.status_history?.length ? (
                        <ol className="space-y-4 border-l-2 border-[#E5E9F0] pl-5">
                          {app.status_history.map((evt) => (
                            <li key={evt.id} className="relative">
                              <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-white bg-[#071B4D]" />
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant={STATUS_BADGE_VARIANT[evt.to_status] || "blue"}>
                                  {evt.to_status}
                                </Badge>
                                <span className="text-xs text-slate-500 tabular-nums">
                                  {new Date(evt.changed_at).toLocaleString()}
                                </span>
                              </div>
                              {evt.changed_by_name && (
                                <p className="mt-1 text-xs font-medium text-slate-600">
                                  Updated by {evt.changed_by_name}
                                  {evt.changed_by_role ? ` (${evt.changed_by_role})` : ""}
                                </p>
                              )}
                              {evt.notes && (
                                <p className="mt-1 text-sm text-[#102B50]">{evt.notes}</p>
                              )}
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p className="text-sm italic text-slate-500">No status history recorded yet.</p>
                      )}
                    </CardContent>
                  </Card>

                  {/* Admin Action & Remarks Panel */}
                  <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                    <CardContent className="space-y-5 p-6">
                      <div>
                        <h3 className="text-sm font-bold uppercase tracking-wider text-[#071B4D]">
                          Quick Actions
                        </h3>
                        <div className="mt-3 flex flex-col gap-2">
                          {(app.allowed_status_transitions || []).length > 0 ? (
                            app.allowed_status_transitions.map((next) => (
                              <Button
                                key={next}
                                variant={next === "REJECTED" ? "destructive" : "outline"}
                                size="sm"
                                className="justify-start"
                                onClick={() => openStatusModal(next)}
                              >
                                Move to {next}
                              </Button>
                            ))
                          ) : (
                            <p className="text-xs text-slate-500">
                              No further transitions available from {app.status}.
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-slate-100 pt-4">
                        <h3 className="text-sm font-bold uppercase tracking-wider text-[#071B4D]">
                          Add Internal Remark
                        </h3>
                        <Textarea
                          rows={3}
                          value={newRemark}
                          onChange={(e) => setNewRemark(e.target.value)}
                          placeholder="Add confidential hiring notes..."
                          className="mt-2"
                        />
                        {remarkMessage && (
                          <p className="mt-1.5 text-xs text-emerald-700">{remarkMessage}</p>
                        )}
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={!newRemark.trim() || remarkMutation.isPending}
                          onClick={() => remarkMutation.mutate()}
                          className="mt-3 gap-1.5"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Save Remark
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>

            {/* PRINT-FRIENDLY SHEET (Hidden on screen, visible on print) */}
            <div className="application-print-sheet hidden bg-white p-8 text-[#102B50] print:block">
              <div className="border-b-2 border-[#071B4D] pb-4">
                <h1 className="text-2xl font-extrabold">ShikshaElite — Candidate Application</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Reference: {app.reference_id || app.id} • Status: {app.status} • Applied:{" "}
                  {new Date(app.applied_at).toLocaleDateString()}
                </p>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
                <p><strong>Candidate:</strong> {app.candidate_name}</p>
                <p><strong>Applied Job:</strong> {app.job_title}</p>
                <p><strong>Email:</strong> {pInfo.preferred_email || app.candidate_email}</p>
                <p><strong>Phone:</strong> {pInfo.full_phone || app.candidate_mobile || "Not Provided"}</p>
                <p><strong>Institution:</strong> {app.organisation_name}</p>
                <p><strong>Location:</strong> {[pInfo.city || profile?.city, pInfo.state || profile?.state].filter(Boolean).join(", ") || "Not Provided"}</p>
              </div>
              {profile?.educations?.length ? (
                <div className="mt-6">
                  <h2 className="border-b border-slate-300 pb-1 text-base font-bold">Education</h2>
                  <ul className="mt-2 space-y-1 text-sm">
                    {profile.educations.map((e) => (
                      <li key={e.id}>{e.qualification} — {e.institution} ({e.completion_year || "N/A"})</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {profile?.experiences?.length ? (
                <div className="mt-6">
                  <h2 className="border-b border-slate-300 pb-1 text-base font-bold">Experience</h2>
                  <ul className="mt-2 space-y-1 text-sm">
                    {profile.experiences.map((e) => (
                      <li key={e.id}>{e.role_title} at {e.employer_name} ({e.start_date} – {e.is_current ? "Present" : e.end_date || "N/A"})</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {app.resolved_questions?.length ? (
                <div className="mt-6">
                  <h2 className="border-b border-slate-300 pb-1 text-base font-bold">Application Answers</h2>
                  <div className="mt-2 space-y-2 text-sm">
                    {app.resolved_questions.map((q) => (
                      <p key={q.id}><strong>{q.label}:</strong> {Array.isArray(q.answer) ? q.answer.join(", ") : valOrNotProvided(q.answer)}</p>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            {/* STATUS UPDATE CONFIRMATION MODAL */}
            {statusModalOpen && (
              <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                <div className="w-full max-w-md border border-[#E5E9F0] bg-white p-6 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h3 className="text-base font-bold text-[#102B50]">Update Application Status</h3>
                    <button
                      type="button"
                      onClick={() => setStatusModalOpen(false)}
                      className="cursor-pointer p-1 text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-4 space-y-4">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#102B50]">New Status</label>
                      <select
                        value={targetStatus}
                        onChange={(e) => setTargetStatus(e.target.value)}
                        className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#102B50]"
                      >
                        {app.allowed_status_transitions.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    {(targetStatus === "REJECTED" || targetStatus === "HIRED") && (
                      <div className="border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                        {targetStatus === "REJECTED"
                          ? "Confirm: This will mark the candidate application as REJECTED and record the event in the timeline."
                          : "Confirm: This will mark the candidate as HIRED for this vacancy."}
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#102B50]">
                        Remarks (Optional)
                      </label>
                      <Textarea
                        rows={3}
                        value={statusRemarks}
                        onChange={(e) => setStatusRemarks(e.target.value)}
                        placeholder="Add remarks for the timeline audit trail..."
                      />
                    </div>

                    {statusError && <p className="text-xs font-semibold text-red-600">{statusError}</p>}

                    <div className="flex justify-end gap-2 pt-2">
                      <Button variant="outline" size="sm" onClick={() => setStatusModalOpen(false)}>
                        Cancel
                      </Button>
                      <Button
                        variant={targetStatus === "REJECTED" ? "destructive" : "primary"}
                        size="sm"
                        disabled={statusMutation.isPending}
                        onClick={() => statusMutation.mutate()}
                      >
                        {statusMutation.isPending ? "Saving..." : `Confirm ${targetStatus}`}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <DocumentPreviewModal
              document={previewDoc}
              onClose={() => setPreviewDoc(null)}
              onDownload={handleSecureDownload}
            />
          </>
        )}
      </div>
    </AdminLayout>
  );
}
