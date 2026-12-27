import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Award,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronLeft,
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
  User as UserIcon,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { AdminLayout } from "@/features/admin/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { JobApplication, PaginatedResponse } from "@/types";

type TabKey =
  | "overview"
  | "personal"
  | "education"
  | "experience"
  | "skills"
  | "documents"
  | "applications";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "personal", label: "Personal Information" },
  { key: "education", label: "Education" },
  { key: "experience", label: "Experience" },
  { key: "skills", label: "Skills & Certifications" },
  { key: "documents", label: "Resume & Documents" },
  { key: "applications", label: "Applications" },
];

interface CandidateDocumentMeta {
  id: string;
  doc_type: string;
  title: string;
  original_filename: string;
  file_size: number;
  is_primary_resume: boolean;
  uploaded_at: string;
  content_type: string;
  extension: string;
  is_previewable: boolean;
  download_url: string;
  preview_url: string;
}

interface CandidateEducation {
  id: string;
  qualification: string;
  institution: string;
  completion_year: number | null;
  subject_specialisation: string;
  is_teacher_training: boolean;
  created_at: string;
}

interface CandidateExperience {
  id: string;
  employer_name: string;
  role_title: string;
  location?: string;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
  employment_type: string;
  responsibilities: string;
}

interface CandidateSkill {
  id: string;
  skill: string;
  proficiency: string;
  years_of_experience: number;
}

interface AdminCandidateDetail {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  mobile_number: string;
  is_email_verified: boolean;
  is_mobile_verified: boolean;
  is_active: boolean;
  date_joined: string;
  last_login: string | null;
  primary_category: string;
  candidate_category?: string;
  total_experience_range?: string;
  previous_institution?: string;
  previous_designation?: string;
  classes_previously_taught?: string[];
  subjects_previously_taught?: string[];
  last_drawn_salary?: number | null;
  reason_for_leaving?: string;
  current_designation: string;
  total_experience_years: string | number;
  current_employer: string;
  preferred_role: string;
  bio: string;
  city: string;
  state: string;
  teaching_subjects: string[];
  grade_levels: string[];
  curriculum_boards: string[];
  languages_known: string[];
  class_size_experience: string;
  teaching_methodology: string;
  non_teaching_department: string;
  job_skills: string[];
  tools_systems: string[];
  functional_experience: string;
  preferred_locations: string[];
  willing_to_relocate: boolean;
  expected_salary_amount: number | null;
  expected_salary_period: string;
  notice_period_days: number;
  availability_status: string;
  job_type_preference: string;
  profile_visibility: string;
  consent_employer_access: boolean;
  completeness_score: number;
  updated_at: string;
  educations: CandidateEducation[];
  experiences: CandidateExperience[];
  skills: CandidateSkill[];
  documents: CandidateDocumentMeta[];
  resume: CandidateDocumentMeta | null;
  photo: CandidateDocumentMeta | null;
  completion: {
    score: number;
    missing_fields: string[];
    sections: Array<{ key: string; label: string; status: string }>;
  };
  applications_count: number;
}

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

function formatDocType(docType: string): string {
  switch (docType) {
    case "RESUME":
      return "Resume / CV";
    case "PHOTO":
      return "Profile Photograph";
    case "CERTIFICATE":
      return "Educational / Training Certificate";
    case "PORTFOLIO":
      return "Portfolio / Work Sample";
    default:
      return "Supporting Document";
  }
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

function TagGroup({ label, items, emptyText = "Not Provided" }: { label: string; items: string[]; emptyText?: string }) {
  return (
    <div>
      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
      {items?.length ? (
        <div className="flex flex-wrap gap-2">
          {items.map((item) => (
            <span
              key={item}
              className="rounded-sm border border-[#D9E2EC] bg-[#F4F7FA] px-2.5 py-1 text-xs font-medium text-[#102B50]"
            >
              {item}
            </span>
          ))}
        </div>
      ) : (
        <p className="text-xs italic text-slate-400">{emptyText}</p>
      )}
    </div>
  );
}

export function AdminCandidateDetailPage() {
  const { candidateId } = useParams<{ candidateId: string }>();

  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [downloadNotice, setDownloadNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [photoBlobUrl, setPhotoBlobUrl] = useState<string>("");
  const [previewDoc, setPreviewDoc] = useState<{ doc: CandidateDocumentMeta; url: string } | null>(null);
  const [appsPage, setAppsPage] = useState(1);

  const {
    data: candidate,
    isLoading,
    isError,
    refetch,
  } = useQuery<AdminCandidateDetail>({
    queryKey: ["admin", "candidate-detail", candidateId],
    queryFn: async () => (await apiClient.get(`/candidates/admin-list/${candidateId}/profile/`)).data,
    enabled: Boolean(candidateId),
    retry: false,
  });

  const {
    data: applicationsData,
    isLoading: appsLoading,
  } = useQuery<PaginatedResponse<JobApplication>>({
    queryKey: ["admin", "candidate-applications", candidateId, appsPage],
    queryFn: async () =>
      (await apiClient.get(`/candidates/admin-list/${candidateId}/applications/?page=${appsPage}`)).data,
    enabled: Boolean(candidateId) && activeTab === "applications",
  });

  // Load candidate profile photo securely through authenticated blob request
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    const loadPhoto = async () => {
      if (!candidate?.photo?.preview_url) {
        setPhotoBlobUrl("");
        return;
      }
      try {
        const res = await apiClient.get(normalizeApiPath(candidate.photo.preview_url), {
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
  }, [candidate?.photo?.preview_url]);

  // Clean up preview blob URL when closed or unmounted
  useEffect(() => {
    return () => {
      if (previewDoc?.url) URL.revokeObjectURL(previewDoc.url);
    };
  }, [previewDoc]);

  const handleSecureFileAction = async (
    doc: CandidateDocumentMeta,
    mode: "download" | "open" | "inline-preview"
  ) => {
    setDownloadNotice(null);
    setBusyDocId(doc.id);
    try {
      const url = normalizeApiPath(mode === "download" ? doc.download_url : doc.preview_url);
      const res = await apiClient.get(url, { responseType: "blob" });
      const blob = new Blob([res.data], {
        type: doc.content_type || String(res.headers["content-type"] || "application/octet-stream"),
      });
      const objectUrl = URL.createObjectURL(blob);

      if (mode === "inline-preview") {
        if (previewDoc?.url) URL.revokeObjectURL(previewDoc.url);
        setPreviewDoc({ doc, url: objectUrl });
      } else if (mode === "open") {
        window.open(objectUrl, "_blank", "noopener,noreferrer");
        setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      } else {
        const a = document.createElement("a");
        a.href = objectUrl;
        a.download = doc.original_filename || "document";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(objectUrl);
        setDownloadNotice({
          type: "success",
          text: `Downloaded "${doc.original_filename}".`,
        });
      }
    } catch (err: unknown) {
      const statusCode = (err as { response?: { status?: number } })?.response?.status;
      setDownloadNotice({
        type: "error",
        text:
          statusCode === 404
            ? "The requested document file could not be found in private storage."
            : "You do not have permission or the file could not be accessed right now.",
      });
    } finally {
      setBusyDocId(null);
    }
  };

  const handlePrint = () => window.print();

  const nameParts = (candidate?.full_name || "").trim().split(/\s+/);
  const firstName = nameParts[0] || "";
  const middleName = nameParts.length > 2 ? nameParts.slice(1, -1).join(" ") : "";
  const lastName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : "";

  const certificates = (candidate?.documents || []).filter((d) => d.doc_type === "CERTIFICATE");
  const additionalDocs = (candidate?.documents || []).filter(
    (d) => d.id !== candidate?.resume?.id && d.doc_type !== "PHOTO"
  );

  return (
    <AdminLayout
      title="Candidate Profile"
      subtitle="Inspect complete candidate credentials, documents, resume, and application history."
      actions={
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Link to="/admin/candidates">
            <Button variant="outline" size="sm" className="gap-1.5 rounded-sm">
              <ChevronLeft className="h-3.5 w-3.5" />
              Back to Candidate Directory
            </Button>
          </Link>
          <Button
            variant="primary"
            size="sm"
            className="gap-1.5 rounded-sm"
            disabled={!candidate?.resume || busyDocId === candidate?.resume?.id}
            onClick={() => candidate?.resume && handleSecureFileAction(candidate.resume, "download")}
          >
            {busyDocId === candidate?.resume?.id ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Download Resume
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 rounded-sm"
            disabled={!candidate}
            onClick={handlePrint}
          >
            <Printer className="h-3.5 w-3.5" />
            Print Profile
          </Button>
        </div>
      }
    >
      {downloadNotice && (
        <div
          className={`mb-4 flex items-center justify-between border-l-4 bg-white px-4 py-3 text-xs font-semibold shadow-xs print:hidden ${
            downloadNotice.type === "success"
              ? "border-emerald-600 text-emerald-900"
              : "border-rose-600 text-rose-900"
          }`}
        >
          <span>{downloadNotice.text}</span>
          <button
            type="button"
            onClick={() => setDownloadNotice(null)}
            className="cursor-pointer text-slate-400 hover:text-[#102B50]"
          >
            Dismiss
          </button>
        </div>
      )}

      {isLoading && (
        <div className="space-y-4">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      )}

      {isError && (
        <Card className="rounded-sm border-rose-200 bg-rose-50 shadow-none">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-rose-600" />
              <div>
                <p className="text-sm font-bold text-rose-900">Unable to load candidate profile</p>
                <p className="text-xs text-rose-700">
                  The candidate may not exist or you may not have permission to view this record.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
              <Link to="/admin/candidates">
                <Button size="sm" variant="primary">
                  Back to Directory
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {candidate && (
        <div className="space-y-5">
          {/* Header Profile Banner */}
          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardContent className="p-6">
              <div className="flex flex-wrap items-start justify-between gap-5">
                <div className="flex flex-wrap items-start gap-4">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-[#E5E9F0] bg-[#F4F7FA]">
                    {photoBlobUrl ? (
                      <img
                        src={photoBlobUrl}
                        alt={candidate.full_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <UserIcon className="h-9 w-9 text-[#102B50]/50" />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-extrabold text-[#102B50]">
                        {candidate.full_name}
                      </h2>
                      <Badge variant={candidate.is_email_verified ? "success" : "warning"}>
                        {candidate.is_email_verified ? "Email Verified" : "Unverified"}
                      </Badge>
                      <Badge variant="blue">{candidate.primary_category.replace(/_/g, " ")}</Badge>
                    </div>
                    <p className="text-sm font-medium text-slate-600">
                      {candidate.current_designation || "Designation not provided"}
                      {candidate.current_employer ? ` • ${candidate.current_employer}` : ""}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5 text-[#2459A6]" />
                        {candidate.email}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 text-[#2459A6]" />
                        {valOrNotProvided(candidate.mobile_number)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#2459A6]" />
                        {[candidate.city, candidate.state].filter(Boolean).join(", ") || "Location not set"}
                      </span>
                      {candidate.date_joined && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-[#2459A6]" />
                          Joined {new Date(candidate.date_joined).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Profile Completeness Meter */}
                <div className="min-w-[180px] rounded-sm border border-[#E5E9F0] bg-[#F8FAFC] p-3.5">
                  <div className="flex items-center justify-between gap-3 text-xs font-bold text-[#102B50]">
                    <span>Profile Completeness</span>
                    <span className="tabular-nums">{candidate.completion?.score ?? candidate.completeness_score}%</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full bg-[#2459A6] transition-all"
                      style={{ width: `${candidate.completion?.score ?? candidate.completeness_score}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    {candidate.applications_count} application(s) submitted
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Navigation Tabs (hidden in print) */}
          <div className="flex flex-wrap gap-1 border-b border-[#E5E9F0] print:hidden">
            {TABS.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`cursor-pointer border-b-2 px-4 py-2.5 text-xs font-bold transition-colors ${
                    active
                      ? "border-[#2459A6] text-[#102B50]"
                      : "border-transparent text-slate-500 hover:text-[#102B50]"
                  }`}
                >
                  {tab.label}
                  {tab.key === "applications" && candidate.applications_count > 0 && (
                    <span className="ml-1.5 rounded-sm bg-[#F4F7FA] px-1.5 py-0.5 text-[10px] text-[#2459A6]">
                      {candidate.applications_count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* OVERVIEW TAB */}
          {activeTab === "overview" && (
            <div className="space-y-5 print:hidden">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Personal Details</p>
                      <UserIcon className="h-4 w-4 text-[#2459A6]" />
                    </div>
                    <p className="mt-2 text-sm font-bold text-[#102B50]">{candidate.full_name}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {[candidate.city, candidate.state].filter(Boolean).join(", ") || "Location not provided"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Availability: {valOrNotProvided(candidate.availability_status)}
                    </p>
                  </CardContent>
                </Card>

                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Education</p>
                      <GraduationCap className="h-4 w-4 text-[#2459A6]" />
                    </div>
                    <p className="mt-2 text-sm font-bold text-[#102B50]">
                      {candidate.educations.length} Record(s)
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {candidate.educations[0]?.qualification || "No qualification added"}
                    </p>
                  </CardContent>
                </Card>

                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Experience</p>
                      <Briefcase className="h-4 w-4 text-[#2459A6]" />
                    </div>
                    <p className="mt-2 text-sm font-bold text-[#102B50]">
                      {candidate.total_experience_years || 0} Year(s) Total
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {candidate.experiences.length} Position(s) recorded
                    </p>
                  </CardContent>
                </Card>

                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Skills</p>
                      <Award className="h-4 w-4 text-[#2459A6]" />
                    </div>
                    <p className="mt-2 text-sm font-bold text-[#102B50]">
                      {candidate.skills.length +
                        (candidate.teaching_subjects?.length || 0) +
                        (candidate.job_skills?.length || 0)}{" "}
                      Skill / Subject Tag(s)
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {certificates.length} Certificate(s) uploaded
                    </p>
                  </CardContent>
                </Card>

                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Resume Availability</p>
                      <FileText className="h-4 w-4 text-[#2459A6]" />
                    </div>
                    <p className="mt-2 text-sm font-bold text-[#102B50]">
                      {candidate.resume ? "Resume Uploaded" : "Not Uploaded"}
                    </p>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {candidate.resume
                        ? `${candidate.resume.original_filename} (${formatBytes(candidate.resume.file_size)})`
                        : "No resume uploaded by this candidate."}
                    </p>
                  </CardContent>
                </Card>

                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Profile Completeness</p>
                      <CheckCircle2 className="h-4 w-4 text-[#2459A6]" />
                    </div>
                    <div className="mt-2 space-y-1">
                      {candidate.completion?.sections.map((s) => (
                        <div key={s.key} className="flex items-center justify-between text-xs">
                          <span className="text-slate-600">{s.label}</span>
                          <span
                            className={`font-semibold ${
                              s.status === "Complete"
                                ? "text-emerald-700"
                                : s.status === "Missing"
                                  ? "text-rose-700"
                                  : "text-amber-700"
                            }`}
                          >
                            {s.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {candidate.bio && (
                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="p-5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Professional Summary / Bio
                    </p>
                    <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{candidate.bio}</p>
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {/* PERSONAL INFORMATION TAB */}
          {activeTab === "personal" && (
            <Card className="rounded-sm border-[#E5E9F0] shadow-none print:hidden">
              <CardContent className="space-y-6 p-6">
                <div>
                  <h3 className="mb-4 text-sm font-bold text-[#102B50]">Basic Information</h3>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <InfoField label="First Name" value={firstName} />
                    <InfoField label="Middle Name" value={middleName} />
                    <InfoField label="Last Name" value={lastName} />
                    <InfoField label="Full Name" value={candidate.full_name} />
                    <InfoField label="Email Address" value={candidate.email} />
                    <InfoField label="Mobile Number" value={candidate.mobile_number} />
                    <InfoField label="Primary Category" value={candidate.primary_category.replace(/_/g, " ")} />
                    <InfoField label="Preferred Role" value={candidate.preferred_role} />
                    <InfoField label="Availability Status" value={candidate.availability_status} />
                    <InfoField label="Notice Period (Days)" value={candidate.notice_period_days} />
                    <InfoField label="Job Type Preference" value={candidate.job_type_preference?.replace(/_/g, " ")} />
                    <InfoField
                      label="Expected Salary"
                      value={
                        candidate.expected_salary_amount
                          ? `INR ${candidate.expected_salary_amount.toLocaleString()} (${candidate.expected_salary_period})`
                          : ""
                      }
                    />
                    <InfoField label="Willing to Relocate" value={candidate.willing_to_relocate ? "Yes" : "No"} />
                    <InfoField label="Profile Visibility" value={candidate.profile_visibility?.replace(/_/g, " ")} />
                    <InfoField
                      label="Account Registered"
                      value={candidate.date_joined ? new Date(candidate.date_joined).toLocaleString() : ""}
                    />
                  </div>
                </div>

                <div>
                  <h3 className="mb-4 text-sm font-bold text-[#102B50]">Location & Preferences</h3>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <InfoField label="Country" value="India" />
                    <InfoField label="State" value={candidate.state} />
                    <InfoField label="City" value={candidate.city} />
                    <InfoField
                      label="Preferred Locations"
                      value={candidate.preferred_locations?.join(", ")}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* EDUCATION TAB */}
          {activeTab === "education" && (
            <Card className="rounded-sm border-[#E5E9F0] shadow-none print:hidden">
              <CardContent className="p-6">
                <h3 className="mb-4 text-sm font-bold text-[#102B50]">Educational Qualifications</h3>
                {candidate.educations.length ? (
                  <div className="space-y-4">
                    {candidate.educations.map((edu) => (
                      <div key={edu.id} className="rounded-sm border border-[#E5E9F0] p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-[#102B50]">{edu.qualification}</p>
                            <p className="text-xs font-medium text-slate-600">{edu.institution}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            {edu.is_teacher_training && <Badge variant="blue">Teacher Training</Badge>}
                            {edu.completion_year && (
                              <Badge variant="secondary">Class of {edu.completion_year}</Badge>
                            )}
                          </div>
                        </div>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <InfoField label="Specialization" value={edu.subject_specialisation} />
                          <InfoField label="Year of Passing" value={edu.completion_year} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm italic text-slate-500">No educational qualifications provided.</p>
                )}
              </CardContent>
            </Card>
          )}

          {/* EXPERIENCE TAB */}
          {activeTab === "experience" && (
            <Card className="rounded-sm border-[#E5E9F0] shadow-none print:hidden">
              <CardContent className="p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#102B50]">Professional Experience</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    {candidate.total_experience_range && (
                      <Badge variant="blue">{candidate.total_experience_range}</Badge>
                    )}
                    <Badge variant="secondary">
                      Total Experience: {candidate.total_experience_years || 0} Year(s)
                    </Badge>
                  </div>
                </div>
                {candidate.experiences.length ? (
                  <div className="space-y-4">
                    {candidate.experiences.map((exp) => (
                      <div key={exp.id} className="rounded-sm border border-[#E5E9F0] p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-[#102B50]">{exp.role_title}</p>
                            <p className="text-xs font-medium text-slate-600">
                              {exp.employer_name}
                              {exp.location ? ` • ${exp.location}` : ""}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="secondary">{(exp.employment_type || "FULL_TIME").replace(/_/g, " ")}</Badge>
                            {exp.is_current && <Badge variant="success">Currently Working</Badge>}
                          </div>
                        </div>
                        <p className="mt-2 text-xs text-slate-500">
                          {exp.start_date
                            ? `${exp.start_date} – ${exp.is_current ? "Present" : exp.end_date || "Not Provided"}`
                            : "Dates not specified"}
                        </p>
                        <div className="mt-3">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Responsibilities
                          </p>
                          <p className="mt-1 whitespace-pre-line text-sm text-slate-700">
                            {valOrNotProvided(exp.responsibilities)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : candidate.previous_institution || candidate.previous_designation ? (
                  <div className="rounded-sm border border-[#E5E9F0] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#102B50]">
                          {valOrNotProvided(candidate.previous_designation)}
                        </p>
                        <p className="text-xs font-medium text-slate-600">
                          {valOrNotProvided(candidate.previous_institution)}
                        </p>
                      </div>
                      <Badge variant="secondary">Registration Summary</Badge>
                    </div>
                    <p className="mt-2 text-xs text-slate-500">Dates not specified</p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <InfoField
                        label="Classes Previously Taught"
                        value={candidate.classes_previously_taught?.join(", ")}
                      />
                      <InfoField
                        label="Subjects Previously Taught"
                        value={candidate.subjects_previously_taught?.join(", ")}
                      />
                      {candidate.last_drawn_salary ? (
                        <InfoField
                          label="Last Drawn Salary"
                          value={`INR ${candidate.last_drawn_salary.toLocaleString()}`}
                        />
                      ) : null}
                      {candidate.reason_for_leaving ? (
                        <InfoField
                          label="Reason for Leaving"
                          value={candidate.reason_for_leaving}
                        />
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm italic text-slate-500">No professional experience provided.</p>
                )}

                {candidate.experiences.length > 0 &&
                  (candidate.classes_previously_taught?.length ||
                    candidate.subjects_previously_taught?.length ||
                    candidate.last_drawn_salary ||
                    candidate.reason_for_leaving) && (
                    <div className="mt-5 border-t border-[#E5E9F0] pt-4">
                      <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Additional Registration Experience Details
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <InfoField
                          label="Classes Previously Taught"
                          value={candidate.classes_previously_taught?.join(", ")}
                        />
                        <InfoField
                          label="Subjects Previously Taught"
                          value={candidate.subjects_previously_taught?.join(", ")}
                        />
                        {candidate.last_drawn_salary ? (
                          <InfoField
                            label="Last Drawn Salary"
                            value={`INR ${candidate.last_drawn_salary.toLocaleString()}`}
                          />
                        ) : null}
                        {candidate.reason_for_leaving ? (
                          <InfoField
                            label="Reason for Leaving"
                            value={candidate.reason_for_leaving}
                          />
                        ) : null}
                      </div>
                    </div>
                  )}
              </CardContent>
            </Card>
          )}

          {/* SKILLS & CERTIFICATIONS TAB */}
          {activeTab === "skills" && (
            <div className="space-y-5 print:hidden">
              <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                <CardContent className="space-y-5 p-6">
                  <h3 className="text-sm font-bold text-[#102B50]">Skills & Expertise</h3>

                  {candidate.skills.length > 0 && (
                    <div>
                      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Verified / Structured Skills
                      </p>
                      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                        {candidate.skills.map((s) => (
                          <div
                            key={s.id}
                            className="flex items-center justify-between rounded-sm border border-[#E5E9F0] px-3 py-2 text-xs"
                          >
                            <span className="font-semibold text-[#102B50]">{s.skill}</span>
                            <span className="text-slate-500">
                              {s.proficiency} • {s.years_of_experience} yr
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <TagGroup label="Teaching Subjects" items={candidate.teaching_subjects || []} />
                  <TagGroup label="Professional / Job Skills" items={candidate.job_skills || []} />
                  <TagGroup label="Tools & Technologies" items={candidate.tools_systems || []} />
                  <TagGroup label="Languages Known" items={candidate.languages_known || []} />
                  <TagGroup label="Grade Levels" items={candidate.grade_levels || []} />
                  <TagGroup label="Curriculum Boards" items={candidate.curriculum_boards || []} />
                </CardContent>
              </Card>

              <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                <CardContent className="p-6">
                  <h3 className="mb-4 text-sm font-bold text-[#102B50]">Certifications & Training Attachments</h3>
                  {certificates.length ? (
                    <div className="space-y-3">
                      {certificates.map((cert) => (
                        <div
                          key={cert.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#E5E9F0] p-4"
                        >
                          <div>
                            <p className="text-sm font-bold text-[#102B50]">{cert.title}</p>
                            <p className="text-xs text-slate-500">
                              {cert.original_filename} • {cert.extension} • {formatBytes(cert.file_size)} • Uploaded{" "}
                              {new Date(cert.uploaded_at).toLocaleDateString()}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {cert.is_previewable && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 rounded-sm"
                                disabled={busyDocId === cert.id}
                                onClick={() => handleSecureFileAction(cert, "open")}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Preview
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="primary"
                              className="gap-1.5 rounded-sm"
                              disabled={busyDocId === cert.id}
                              onClick={() => handleSecureFileAction(cert, "download")}
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm italic text-slate-500">No certifications uploaded yet.</p>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* RESUME & DOCUMENTS TAB */}
          {activeTab === "documents" && (
            <div className="space-y-5 print:hidden">
              <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                <CardContent className="p-6">
                  <h3 className="mb-4 text-sm font-bold text-[#102B50]">Candidate Resume</h3>
                  {candidate.resume ? (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-sm border border-[#2459A6]/25 bg-[#F8FAFC] p-4">
                        <div className="flex items-start gap-3">
                          <FileText className="mt-0.5 h-6 w-6 text-[#2459A6]" />
                          <div>
                            <p className="text-sm font-bold text-[#102B50]">
                              {candidate.resume.original_filename}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              Format: {candidate.resume.extension} • Size: {formatBytes(candidate.resume.file_size)} •
                              Uploaded: {new Date(candidate.resume.uploaded_at).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {candidate.resume.is_previewable && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 rounded-sm"
                                disabled={busyDocId === candidate.resume.id}
                                onClick={() => handleSecureFileAction(candidate.resume!, "inline-preview")}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Preview Resume
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 rounded-sm"
                                disabled={busyDocId === candidate.resume.id}
                                onClick={() => handleSecureFileAction(candidate.resume!, "open")}
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Open Resume
                              </Button>
                            </>
                          )}
                          <Button
                            size="sm"
                            variant="primary"
                            className="gap-1.5 rounded-sm"
                            disabled={busyDocId === candidate.resume.id}
                            onClick={() => handleSecureFileAction(candidate.resume!, "download")}
                          >
                            {busyDocId === candidate.resume.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Download className="h-3.5 w-3.5" />
                            )}
                            Download Resume
                          </Button>
                        </div>
                      </div>

                      {previewDoc && previewDoc.doc.id === candidate.resume.id && (
                        <div className="overflow-hidden rounded-sm border border-[#E5E9F0]">
                          <div className="flex items-center justify-between border-b border-[#E5E9F0] bg-[#F8FAFC] px-4 py-2 text-xs">
                            <span className="font-semibold text-[#102B50]">
                              Preview: {previewDoc.doc.original_filename}
                            </span>
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(null)}
                              className="cursor-pointer font-semibold text-slate-500 hover:text-[#102B50]"
                            >
                              Close Preview
                            </button>
                          </div>
                          <iframe
                            src={previewDoc.url}
                            title={`Resume preview for ${candidate.full_name}`}
                            className="h-[640px] w-full bg-white"
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm italic text-slate-500">No resume uploaded by this candidate.</p>
                  )}
                </CardContent>
              </Card>

              <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                <CardContent className="p-6">
                  <h3 className="mb-4 text-sm font-bold text-[#102B50]">Additional Uploaded Documents</h3>
                  {additionalDocs.length ? (
                    <div className="space-y-3">
                      {additionalDocs.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#E5E9F0] p-4"
                        >
                          <div>
                            <p className="text-sm font-bold text-[#102B50]">{doc.title}</p>
                            <p className="text-xs text-slate-500">
                              {formatDocType(doc.doc_type)} • {doc.original_filename} • {doc.extension} •{" "}
                              {formatBytes(doc.file_size)} • Uploaded{" "}
                              {new Date(doc.uploaded_at).toLocaleDateString()}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {doc.is_previewable && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 rounded-sm"
                                disabled={busyDocId === doc.id}
                                onClick={() => handleSecureFileAction(doc, "open")}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Preview
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="primary"
                              className="gap-1.5 rounded-sm"
                              disabled={busyDocId === doc.id}
                              onClick={() => handleSecureFileAction(doc, "download")}
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm italic text-slate-500">No additional documents uploaded.</p>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* APPLICATIONS TAB */}
          {activeTab === "applications" && (
            <Card className="rounded-sm border-[#E5E9F0] shadow-none print:hidden">
              <CardContent className="p-6">
                <h3 className="mb-4 text-sm font-bold text-[#102B50]">Application History</h3>
                {appsLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-16 w-full" />
                  </div>
                ) : applicationsData?.results?.length ? (
                  <div className="space-y-3">
                    {applicationsData.results.map((app) => (
                      <div
                        key={app.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#E5E9F0] p-4"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#102B50]">{app.job_title}</p>
                          <p className="text-xs text-slate-500">
                            {app.organisation_name} • Applied{" "}
                            {new Date(app.applied_at).toLocaleDateString()}
                            {app.reference_id ? ` • ${app.reference_id}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="blue">{app.status}</Badge>
                          <Link to={`/admin/applications/${app.id}`}>
                            <Button size="sm" variant="outline" className="rounded-sm">
                              View Application
                            </Button>
                          </Link>
                        </div>
                      </div>
                    ))}

                    {(applicationsData.next || applicationsData.previous) && (
                      <div className="flex items-center justify-end gap-2 pt-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!applicationsData.previous}
                          onClick={() => setAppsPage((p) => Math.max(1, p - 1))}
                        >
                          Previous
                        </Button>
                        <span className="text-xs text-slate-500">Page {appsPage}</span>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!applicationsData.next}
                          onClick={() => setAppsPage((p) => p + 1)}
                        >
                          Next
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm italic text-slate-500">No job applications submitted by this candidate.</p>
                )}
              </CardContent>
            </Card>
          )}

          {/* PRINT-FRIENDLY SUMMARY (only visible when printing) */}
          <div className="hidden space-y-6 print:block">
            <div className="border-b-2 border-[#102B50] pb-3">
              <h1 className="text-xl font-bold text-[#102B50]">{candidate.full_name}</h1>
              <p className="text-xs text-slate-600">
                {candidate.email} • {valOrNotProvided(candidate.mobile_number)} •{" "}
                {[candidate.city, candidate.state].filter(Boolean).join(", ") || "Location not set"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Category: {candidate.primary_category} • Completeness: {candidate.completion?.score ?? candidate.completeness_score}% •
                Resume: {candidate.resume ? "Available" : "Not Uploaded"}
              </p>
            </div>
            <div>
              <h2 className="mb-2 text-sm font-bold text-[#102B50]">Educational Qualifications</h2>
              {candidate.educations.length ? (
                <ul className="space-y-1 text-xs">
                  {candidate.educations.map((e) => (
                    <li key={e.id}>
                      <strong>{e.qualification}</strong> — {e.institution}
                      {e.completion_year ? ` (${e.completion_year})` : ""}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs italic text-slate-500">Not Provided</p>
              )}
            </div>
            <div>
              <h2 className="mb-2 text-sm font-bold text-[#102B50]">Professional Experience</h2>
              {candidate.experiences.length ? (
                <ul className="space-y-1 text-xs">
                  {candidate.experiences.map((exp) => (
                    <li key={exp.id}>
                      <strong>{exp.role_title}</strong> at {exp.employer_name} (
                      {exp.start_date
                        ? `${exp.start_date} – ${exp.is_current ? "Present" : exp.end_date || "Not Provided"}`
                        : "Dates not specified"}
                      )
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs italic text-slate-500">No professional experience provided.</p>
              )}
            </div>
            <div>
              <h2 className="mb-2 text-sm font-bold text-[#102B50]">Skills & Subjects</h2>
              <p className="text-xs">
                {[
                  ...candidate.skills.map((s) => s.skill),
                  ...(candidate.teaching_subjects || []),
                  ...(candidate.job_skills || []),
                ].join(", ") || "Not Provided"}
              </p>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
