import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  Bell,
  Bookmark,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  GraduationCap,
  MapPin,
  Shield,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAuth } from "@/app/providers/AuthProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { CandidateLayout } from "./CandidateLayout";
import { MAX_RESUME_SIZE_BYTES } from "./teacherRegistrationApi";
import { formatSalary } from "@/lib/utilities/cn";
import type {
  CandidateProfile,
  Job,
  JobApplication,
  NotificationItem,
  PaginatedResponse,
  SavedJobItem,
} from "@/types";

export type CandidateSection =
  | "overview"
  | "profile"
  | "resume"
  | "applications"
  | "saved-jobs"
  | "preferences"
  | "notifications"
  | "settings"
  | "security";

interface DashboardPayload {
  profile: CandidateProfile & {
    skills?: Array<{ id: string; skill: string; proficiency: string; years_of_experience: number }>;
  };
  completion: {
    score: number;
    missing_fields: string[];
  };
  application_stats: {
    total: number;
    under_review: number;
    shortlisted: number;
    interviews: number;
    offers: number;
  };
  recent_applications: JobApplication[];
  recommended_jobs: Job[];
  recommendation_hint: string | null;
  saved_jobs: SavedJobItem[];
  saved_jobs_count: number;
  notifications: NotificationItem[];
  unread_notifications_count: number;
}

interface SessionItem {
  id: string;
  device_name: string;
  device_type: string;
  browser: string;
  operating_system: string;
  created_at: string;
  last_activity_at: string;
  expires_at: string;
  is_active: boolean;
  is_current: boolean;
}

const sectionTitles: Record<CandidateSection, string> = {
  overview: "Dashboard Overview",
  profile: "My Profile, Education & Skills",
  resume: "Resume & Document Vault",
  applications: "My Applications",
  "saved-jobs": "Saved Jobs",
  preferences: "Career Preferences & Visibility",
  notifications: "Notifications",
  settings: "Account Settings",
  security: "Security & Active Sessions",
};

export function CandidateDashboardPage({
  section = "overview",
}: {
  section?: CandidateSection;
}) {
  const { user, refetchUser } = useAuth();
  const queryClient = useQueryClient();

  const { data: dashboard, isLoading: dashLoading } = useQuery<DashboardPayload>({
    queryKey: ["candidate", "dashboard"],
    queryFn: async () => (await apiClient.get("/candidates/me/dashboard/")).data,
  });

  const { data: applicationsData } = useQuery<PaginatedResponse<JobApplication>>({
    queryKey: ["candidate", "applications"],
    queryFn: async () => (await apiClient.get("/applications/my/")).data,
    enabled: section === "applications",
  });

  const { data: savedData } = useQuery<PaginatedResponse<SavedJobItem>>({
    queryKey: ["candidate", "saved-jobs"],
    queryFn: async () => (await apiClient.get("/applications/saved/")).data,
    enabled: section === "saved-jobs",
  });

  const { data: notificationsData } = useQuery<PaginatedResponse<NotificationItem>>({
    queryKey: ["candidate", "notifications"],
    queryFn: async () => (await apiClient.get("/notifications/my/")).data,
    enabled: section === "notifications",
  });

  const { data: sessionsData, isLoading: sessionsLoading } = useQuery<{ sessions: SessionItem[] }>({
    queryKey: ["auth", "sessions"],
    queryFn: async () => (await apiClient.get("/auth/sessions/")).data,
    enabled: section === "security",
  });

  const profile = dashboard?.profile;
  const firstName = user?.full_name?.split(" ")[0] || "Educator";

  // Profile edit state
  const [profileForm, setProfileForm] = useState<any>(null);
  const activeProfileForm = profileForm || {
    current_designation: profile?.current_designation || "",
    total_experience_years: profile?.total_experience_years ?? 0,
    city: profile?.city || "",
    state: profile?.state || "",
    bio: profile?.bio || "",
    teaching_subjects: (profile?.teaching_subjects || []).join(", "),
    preferred_locations: (profile?.preferred_locations || []).join(", "),
    expected_salary_amount: profile?.expected_salary_amount ?? "",
    notice_period_days: profile?.notice_period_days ?? 30,
    job_type_preference: profile?.job_type_preference || "FULL_TIME",
    profile_visibility: profile?.profile_visibility || "APPLIED_ONLY",
  };

  // Sub-forms
  const [eduForm, setEduForm] = useState({ qualification: "", institution: "", completion_year: "" });
  const [editingExpId, setEditingExpId] = useState<string | null>(null);
  const [expForm, setExpForm] = useState({
    employer_name: "",
    role_title: "",
    employment_type: "FULL_TIME",
    location: "",
    start_date: "",
    end_date: "",
    is_current: false,
    responsibilities: "",
  });
  const [expError, setExpError] = useState("");
  const [skillForm, setSkillForm] = useState({ skill: "", proficiency: "INTERMEDIATE", years_of_experience: 1 });
  const [pwdForm, setPwdForm] = useState({ current_password: "", new_password: "" });
  const [verifyCode, setVerifyCode] = useState("");
  const [feedback, setFeedback] = useState("");

  const resetExpForm = () => {
    setEditingExpId(null);
    setExpError("");
    setExpForm({
      employer_name: "",
      role_title: "",
      employment_type: "FULL_TIME",
      location: "",
      start_date: "",
      end_date: "",
      is_current: false,
      responsibilities: "",
    });
  };

  const extractApiError = (err: unknown, fallback: string) => {
    const data = (err as { response?: { data?: Record<string, unknown> } })?.response?.data;
    if (!data) return fallback;
    if (typeof data.message === "string" && data.message.trim()) return data.message;
    if (typeof data.detail === "string" && data.detail.trim()) return data.detail;
    const nested = (data.errors && typeof data.errors === "object"
      ? (data.errors as Record<string, unknown>)
      : data);
    const parts = Object.entries(nested).map(([k, v]) =>
      `${k.replace(/_/g, " ")}: ${Array.isArray(v) ? v.join(" ") : String(v)}`
    );
    return parts.length ? parts.join(" • ") : fallback;
  };

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["candidate"] });
  };

  const saveProfileMutation = useMutation({
    mutationFn: () =>
      apiClient.patch("/candidates/me/profile/", {
        current_designation: activeProfileForm.current_designation,
        total_experience_years: Number(activeProfileForm.total_experience_years || 0),
        city: activeProfileForm.city,
        state: activeProfileForm.state,
        bio: activeProfileForm.bio,
        teaching_subjects: String(activeProfileForm.teaching_subjects)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        preferred_locations: String(activeProfileForm.preferred_locations)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        expected_salary_amount: activeProfileForm.expected_salary_amount
          ? Number(activeProfileForm.expected_salary_amount)
          : null,
        notice_period_days: Number(activeProfileForm.notice_period_days || 30),
        job_type_preference: activeProfileForm.job_type_preference,
        profile_visibility: activeProfileForm.profile_visibility,
      }),
    onSuccess: () => {
      setFeedback("Profile saved successfully.");
      invalidateAll();
    },
  });

  const addEducationMutation = useMutation({
    mutationFn: () =>
      apiClient.post("/candidates/educations/", {
        qualification: eduForm.qualification,
        institution: eduForm.institution,
        completion_year: eduForm.completion_year ? Number(eduForm.completion_year) : null,
      }),
    onSuccess: () => {
      setEduForm({ qualification: "", institution: "", completion_year: "" });
      invalidateAll();
    },
  });

  const deleteEducationMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/candidates/educations/${id}/`),
    onSuccess: invalidateAll,
  });

  const saveExperienceMutation = useMutation({
    mutationFn: () => {
      const payload = {
        employer_name: expForm.employer_name.trim(),
        role_title: expForm.role_title.trim(),
        employment_type: expForm.employment_type || "FULL_TIME",
        location: expForm.location.trim(),
        start_date: expForm.start_date || null,
        end_date: expForm.is_current ? null : expForm.end_date || null,
        is_current: expForm.is_current,
        responsibilities: expForm.responsibilities.trim(),
      };
      if (editingExpId) {
        return apiClient.patch(`/candidates/experiences/${editingExpId}/`, payload);
      }
      return apiClient.post("/candidates/experiences/", payload);
    },
    onSuccess: () => {
      setFeedback(
        editingExpId
          ? "Experience updated successfully."
          : "Experience added successfully."
      );
      resetExpForm();
      invalidateAll();
    },
    onError: (err) => {
      setExpError(extractApiError(err, "Unable to save experience record. Please check the entered details."));
    },
  });

  const deleteExperienceMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/candidates/experiences/${id}/`),
    onSuccess: (_res, deletedId) => {
      if (editingExpId === deletedId) resetExpForm();
      setFeedback("Experience removed.");
      invalidateAll();
    },
    onError: (err) => {
      setExpError(extractApiError(err, "Unable to delete experience record."));
    },
  });

  const addSkillMutation = useMutation({
    mutationFn: () => apiClient.post("/candidates/skills/", skillForm),
    onSuccess: () => {
      setSkillForm({ skill: "", proficiency: "INTERMEDIATE", years_of_experience: 1 });
      invalidateAll();
    },
  });

  const deleteSkillMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/candidates/skills/${id}/`),
    onSuccess: invalidateAll,
  });

  const uploadResumeMutation = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("doc_type", "RESUME");
      fd.append("title", file.name);
      fd.append("is_primary_resume", "true");
      return apiClient.post("/candidates/documents/", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
    },
    onSuccess: () => {
      setFeedback("Resume uploaded securely.");
      invalidateAll();
    },
    onError: (err) => {
      setFeedback(extractApiError(err, "Unable to upload resume. Please try again."));
    },
  });

  const setPrimaryMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/candidates/documents/${id}/set-primary/`),
    onSuccess: invalidateAll,
  });

  const deleteDocMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/candidates/documents/${id}/`),
    onSuccess: invalidateAll,
  });

  const withdrawMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/applications/my/${id}/withdraw/`),
    onSuccess: invalidateAll,
  });

  const removeSavedMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/applications/saved/${id}/`),
    onSuccess: invalidateAll,
  });

  const saveJobMutation = useMutation({
    mutationFn: (jobId: string) => apiClient.post("/applications/saved/", { job: jobId }),
    onSuccess: () => {
      setFeedback("Job saved to your Saved Jobs.");
      invalidateAll();
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => apiClient.post("/notifications/my/mark_all_read/"),
    onSuccess: invalidateAll,
  });

  const resendVerifyMutation = useMutation({
    mutationFn: () => apiClient.post<{ message: string; dev_otp?: string }>("/auth/resend-verification/"),
    onSuccess: (res) => {
      setFeedback(
        res.data.dev_otp
          ? `${res.data.message} (Dev OTP: ${res.data.dev_otp})`
          : res.data.message
      );
    },
  });

  const verifyEmailMutation = useMutation({
    mutationFn: () => apiClient.post("/auth/verify-email/", { code: verifyCode }),
    onSuccess: async () => {
      setVerifyCode("");
      setFeedback("Email verified successfully.");
      await refetchUser();
      invalidateAll();
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: () => apiClient.post("/auth/change-password/", pwdForm),
    onSuccess: () => {
      setPwdForm({ current_password: "", new_password: "" });
      setFeedback("Password updated successfully.");
    },
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/auth/sessions/${id}/`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["auth", "sessions"] }),
  });

  const logoutAllMutation = useMutation({
    mutationFn: () => apiClient.post("/auth/logout-all/"),
    onSuccess: async () => {
      await refetchUser();
    },
  });

  return (
    <CandidateLayout
      title={sectionTitles[section]}
      unreadCount={dashboard?.unread_notifications_count ?? 0}
    >
      {feedback && (
        <div className="mb-6 flex items-center justify-between border-l-4 border-[#F5B400] bg-white px-4 py-3 text-sm font-medium text-[#0B1F50] shadow-xs">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback("")}
            className="cursor-pointer text-xs font-bold uppercase text-slate-400 hover:text-[#0B1F50]"
          >
            Dismiss
          </button>
        </div>
      )}

      {dashLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* OVERVIEW */}
          {section === "overview" && dashboard && (
            <div className="space-y-6">
              {/* Welcome Header */}
              <div className="flex flex-col justify-between gap-4 rounded-sm border-t-4 border-[#F5B400] bg-[#0B1F50] px-6 py-5 text-white sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                    Welcome back, {firstName}
                  </h2>
                  <p className="mt-1 text-sm text-blue-100/80">
                    Keep your professional profile updated and discover opportunities that match your
                    career goals.
                  </p>
                </div>
                <Link
                  to="/candidate/profile"
                  className="inline-flex shrink-0 items-center justify-center rounded-sm bg-[#F5B400] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.15em] text-[#061329] transition-colors hover:bg-[#FFCA28]"
                >
                  UPDATE PROFILE →
                </Link>
              </div>

              {/* Application Stats (5 Real DB Metrics) */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
                {[
                  { label: "Total Applications", value: dashboard.application_stats.total, icon: Briefcase },
                  { label: "Under Review", value: dashboard.application_stats.under_review, icon: Clock },
                  { label: "Shortlisted", value: dashboard.application_stats.shortlisted, icon: CheckCircle2 },
                  { label: "Interviews", value: dashboard.application_stats.interviews, icon: Calendar },
                  { label: "Offers", value: dashboard.application_stats.offers, icon: Award },
                ].map((stat) => {
                  const StatIcon = stat.icon;
                  return (
                    <Card key={stat.label} className="h-full rounded-sm border-[#E5E9F0] shadow-none">
                      <CardContent className="flex h-full flex-col justify-between p-5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A8798]">
                            {stat.label}
                          </p>
                          <StatIcon className="h-4 w-4 shrink-0 text-[#0B1F50]/50" strokeWidth={1.75} />
                        </div>
                        <p className="mt-3 text-3xl font-extrabold text-[#0B1F50] tabular-nums">
                          {stat.value}
                        </p>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* Profile Completion + Visibility */}
              <div className="grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A8798]">
                          Profile Completion
                        </p>
                        <p className="mt-1 text-2xl font-extrabold text-[#0B1F50] tabular-nums">
                          {dashboard.completion.score}% Complete
                        </p>
                      </div>
                      <Link to="/candidate/profile">
                        <Button size="sm" className="rounded-sm bg-[#0B1F50] px-4 text-xs font-bold text-white hover:bg-[#F5B400] hover:text-[#061329]">
                          Complete Profile
                        </Button>
                      </Link>
                    </div>
                    <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full bg-[#F5B400] transition-all"
                        style={{ width: `${dashboard.completion.score}%` }}
                      />
                    </div>
                    {dashboard.completion.missing_fields.length > 0 && (
                      <ul className="mt-4 grid gap-2 text-xs text-[#172B4D] sm:grid-cols-2">
                        {dashboard.completion.missing_fields.map((item) => {
                          const lower = item.toLowerCase();
                          const targetRoute = lower.includes("verify")
                            ? "/candidate/settings"
                            : lower.includes("resume")
                              ? "/candidate/resume"
                              : lower.includes("preferred")
                                ? "/candidate/preferences"
                                : "/candidate/profile";
                          return (
                            <li key={item}>
                              <Link
                                to={targetRoute}
                                className="inline-flex items-center gap-2 text-slate-600 transition-colors hover:text-[#0B1F50] hover:underline"
                              >
                                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F5B400]" />
                                <span>{item}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </CardContent>
                </Card>

                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="flex h-full flex-col justify-between p-6">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A8798]">
                        Profile Visibility
                      </p>
                      <p className="mt-2 text-lg font-extrabold tracking-tight text-[#0B1F50]">
                        {profile?.profile_visibility.replace("_", " ")}
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-[#7A8798]">
                        Verified ShikshaElite employers can only view your resume when you apply or
                        enable verified employer discovery.
                      </p>
                    </div>
                    <Link
                      to="/candidate/preferences"
                      className="mt-4 inline-block text-xs font-bold uppercase tracking-wider text-[#0B1F50] underline hover:text-[#F5B400]"
                    >
                      Manage Visibility →
                    </Link>
                  </CardContent>
                </Card>
              </div>

              {/* Recent Applications + Recommended Jobs */}
              <div className="grid gap-5 lg:grid-cols-2">
                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between border-b border-[#E5E9F0] pb-3">
                      <h3 className="text-base font-bold text-[#0B1F50]">Recent Applications</h3>
                      <Link
                        to="/candidate/applications"
                        className="text-xs font-bold uppercase tracking-wider text-[#0B1F50] hover:text-[#F5B400]"
                      >
                        View All →
                      </Link>
                    </div>
                    <div className="mt-4 space-y-3">
                      {dashboard.recent_applications.length > 0 ? (
                        dashboard.recent_applications.map((app) => (
                          <div
                            key={app.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#E5E9F0] p-4"
                          >
                            <div className="min-w-0">
                              <Link
                                to={`/jobs/${app.job_slug}`}
                                className="block truncate text-sm font-bold text-[#0B1F50] hover:text-[#F5B400]"
                              >
                                {app.job_title}
                              </Link>
                              <p className="truncate text-xs text-[#7A8798]">
                                {app.organisation_name} • {new Date(app.applied_at).toLocaleDateString()}
                              </p>
                            </div>
                            <div className="flex items-center gap-3">
                              <Badge variant="blue">{app.status}</Badge>
                              <Link
                                to={`/jobs/${app.job_slug}`}
                                className="text-xs font-semibold text-[#0B1F50] underline hover:text-[#F5B400]"
                              >
                                View Details
                              </Link>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="rounded-sm border border-dashed border-[#E5E9F0] bg-[#F5F6FA] p-5 text-center">
                          <p className="text-sm font-bold text-[#0B1F50]">No applications yet.</p>
                          <p className="mt-1 text-xs text-[#7A8798]">
                            Start exploring verified education opportunities and submit your first
                            application.
                          </p>
                          <Link
                            to="/jobs"
                            className="mt-3 inline-flex items-center bg-[#0B1F50] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[#F5B400] hover:text-[#061329]"
                          >
                            Explore Jobs →
                          </Link>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between border-b border-[#E5E9F0] pb-3">
                      <h3 className="text-base font-bold text-[#0B1F50]">Recommended Jobs</h3>
                      <Link
                        to="/jobs"
                        className="text-xs font-bold uppercase tracking-wider text-[#0B1F50] hover:text-[#F5B400]"
                      >
                        Explore All →
                      </Link>
                    </div>
                    <div className="mt-4 space-y-3">
                      {dashboard.recommended_jobs.length > 0 ? (
                        dashboard.recommended_jobs.slice(0, 4).map((job) => (
                          <div
                            key={job.id}
                            className="rounded-sm border border-[#E5E9F0] p-4 transition-colors hover:border-[#0B1F50]"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <Link
                                  to={`/jobs/${job.slug}`}
                                  className="text-sm font-bold text-[#0B1F50] hover:text-[#F5B400]"
                                >
                                  {job.title}
                                </Link>
                                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#7A8798]">
                                  <span>{job.organisation_name}</span>
                                  <span>•</span>
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="h-3 w-3" /> {job.city}
                                  </span>
                                  <span>•</span>
                                  <span>{job.employment_type.replace("_", "-")}</span>
                                  {job.published_at && (
                                    <>
                                      <span>•</span>
                                      <span>{new Date(job.published_at).toLocaleDateString()}</span>
                                    </>
                                  )}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <Link
                                  to={`/jobs/${job.slug}`}
                                  className="border border-[#0B1F50] px-2.5 py-1 text-[11px] font-bold text-[#0B1F50] transition-colors hover:bg-[#0B1F50] hover:text-white"
                                >
                                  View Job
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => saveJobMutation.mutate(job.id)}
                                  className="cursor-pointer border border-[#E5E9F0] px-2.5 py-1 text-[11px] font-semibold text-[#172B4D] transition-colors hover:border-[#F5B400] hover:text-[#0B1F50]"
                                >
                                  Save Job
                                </button>
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="rounded-sm border border-dashed border-[#E5E9F0] bg-[#F5F6FA] p-5 text-center">
                          <p className="text-sm font-bold text-[#0B1F50]">
                            No matching published vacancies right now.
                          </p>
                          <p className="mt-1 text-xs text-[#7A8798]">
                            Complete your skills and career preferences to receive better job
                            recommendations.
                          </p>
                          <Link
                            to="/candidate/preferences"
                            className="mt-3 inline-flex items-center bg-[#0B1F50] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[#F5B400] hover:text-[#061329]"
                          >
                            Update Preferences →
                          </Link>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* PROFILE */}
          {section === "profile" && (
            <div className="space-y-6">
              <Card className="rounded-none border-slate-200">
                <CardContent className="p-6">
                  <h2 className="text-lg font-bold text-[#0B1F50]">Personal &amp; Teaching Profile</h2>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#0B1F50]">
                        Current Designation
                      </label>
                      <Input
                        value={activeProfileForm.current_designation}
                        onChange={(e) =>
                          setProfileForm({ ...activeProfileForm, current_designation: e.target.value })
                        }
                        placeholder="e.g. PGT Mathematics"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#0B1F50]">
                        Total Experience (Years)
                      </label>
                      <Input
                        type="number"
                        value={activeProfileForm.total_experience_years}
                        onChange={(e) =>
                          setProfileForm({ ...activeProfileForm, total_experience_years: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#0B1F50]">City</label>
                      <Input
                        value={activeProfileForm.city}
                        onChange={(e) => setProfileForm({ ...activeProfileForm, city: e.target.value })}
                        placeholder="Bengaluru"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#0B1F50]">State</label>
                      <Input
                        value={activeProfileForm.state}
                        onChange={(e) => setProfileForm({ ...activeProfileForm, state: e.target.value })}
                        placeholder="Karnataka"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-[#0B1F50]">
                        Subjects / Functional Areas (comma-separated)
                      </label>
                      <Input
                        value={activeProfileForm.teaching_subjects}
                        onChange={(e) =>
                          setProfileForm({ ...activeProfileForm, teaching_subjects: e.target.value })
                        }
                        placeholder="Mathematics, Physics, Academic Coordination"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-[#0B1F50]">
                        Professional Summary
                      </label>
                      <Textarea
                        value={activeProfileForm.bio}
                        onChange={(e) => setProfileForm({ ...activeProfileForm, bio: e.target.value })}
                        placeholder="Briefly describe your academic achievements and teaching philosophy..."
                      />
                    </div>
                  </div>
                  <Button
                    className="mt-4 rounded-none bg-[#0B1F50] text-xs font-bold uppercase tracking-wider text-white hover:bg-[#F5B400] hover:text-[#061329]"
                    onClick={() => saveProfileMutation.mutate()}
                    disabled={saveProfileMutation.isPending}
                  >
                    {saveProfileMutation.isPending ? "Saving..." : "Save Profile"}
                  </Button>
                </CardContent>
              </Card>

              {/* Education + Experience + Skills */}
              <div className="grid gap-6 lg:grid-cols-3">
                <Card className="rounded-none border-slate-200">
                  <CardContent className="p-6">
                    <h3 className="flex items-center gap-2 text-base font-bold text-[#0B1F50]">
                      <GraduationCap className="h-4 w-4 text-[#F5B400]" />
                      Education
                    </h3>
                    <div className="mt-3 space-y-2">
                      {profile?.educations.map((edu) => (
                        <div key={edu.id} className="flex items-center justify-between border p-2.5 text-xs">
                          <div>
                            <p className="font-bold text-[#0B1F50]">{edu.qualification}</p>
                            <p className="text-slate-500">{edu.institution}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => deleteEducationMutation.mutate(edu.id)}
                            className="cursor-pointer text-slate-400 hover:text-red-600"
                            aria-label="Delete education"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 space-y-2 border-t pt-3">
                      <Input
                        placeholder="Degree (e.g. M.Sc., B.Ed.)"
                        value={eduForm.qualification}
                        onChange={(e) => setEduForm({ ...eduForm, qualification: e.target.value })}
                      />
                      <Input
                        placeholder="Institution / University"
                        value={eduForm.institution}
                        onChange={(e) => setEduForm({ ...eduForm, institution: e.target.value })}
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => eduForm.qualification && eduForm.institution && addEducationMutation.mutate()}
                      >
                        Add Education
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <Card className="rounded-none border-slate-200">
                  <CardContent className="p-6">
                    <h3 className="flex items-center gap-2 text-base font-bold text-[#0B1F50]">
                      <Briefcase className="h-4 w-4 text-[#F5B400]" />
                      Experience
                    </h3>
                    <div className="mt-3 space-y-2">
                      {profile?.experiences?.length ? (
                        profile.experiences.map((exp) => (
                          <div key={exp.id} className="border border-slate-200 p-2.5 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-bold text-[#0B1F50]">{exp.role_title}</p>
                                <p className="text-slate-600">
                                  {exp.employer_name}
                                  {exp.location ? ` • ${exp.location}` : ""}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-400">
                                  {(exp.employment_type || "FULL_TIME").replace(/_/g, " ")} •{" "}
                                  {exp.start_date
                                    ? `${exp.start_date} – ${exp.is_current ? "Present" : exp.end_date || "Not Provided"}`
                                    : "Dates not specified"}
                                </p>
                                {exp.responsibilities && (
                                  <p className="mt-1 whitespace-pre-line text-[11px] text-slate-500">
                                    {exp.responsibilities}
                                  </p>
                                )}
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingExpId(exp.id);
                                    setExpError("");
                                    setExpForm({
                                      employer_name: exp.employer_name || "",
                                      role_title: exp.role_title || "",
                                      employment_type: exp.employment_type || "FULL_TIME",
                                      location: exp.location || "",
                                      start_date: exp.start_date || "",
                                      end_date: exp.end_date || "",
                                      is_current: Boolean(exp.is_current),
                                      responsibilities: exp.responsibilities || "",
                                    });
                                  }}
                                  className="cursor-pointer text-[11px] font-semibold text-[#0B1F50] hover:underline"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteExperienceMutation.mutate(exp.id)}
                                  className="cursor-pointer text-slate-400 hover:text-red-600"
                                  aria-label="Delete experience"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs italic text-slate-400">No experience records added yet.</p>
                      )}
                    </div>
                    <div className="mt-4 space-y-2 border-t pt-3">
                      {expError && (
                        <p className="rounded bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700">
                          {expError}
                        </p>
                      )}
                      <Input
                        placeholder="School / Institution / Company *"
                        value={expForm.employer_name}
                        onChange={(e) => setExpForm({ ...expForm, employer_name: e.target.value })}
                      />
                      <Input
                        placeholder="Role Title / Designation *"
                        value={expForm.role_title}
                        onChange={(e) => setExpForm({ ...expForm, role_title: e.target.value })}
                      />
                      <select
                        value={expForm.employment_type}
                        onChange={(e) => setExpForm({ ...expForm, employment_type: e.target.value })}
                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
                      >
                        <option value="FULL_TIME">Full-Time</option>
                        <option value="PART_TIME">Part-Time</option>
                        <option value="CONTRACT">Contract</option>
                        <option value="VISITING">Visiting Faculty</option>
                        <option value="INTERNSHIP">Internship</option>
                      </select>
                      <Input
                        placeholder="Location (City, State)"
                        value={expForm.location}
                        onChange={(e) => setExpForm({ ...expForm, location: e.target.value })}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                            Start Date {editingExpId ? "" : "*"}
                          </label>
                          <Input
                            type="date"
                            value={expForm.start_date}
                            onChange={(e) => setExpForm({ ...expForm, start_date: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                            End Date
                          </label>
                          <Input
                            type="date"
                            disabled={expForm.is_current}
                            value={expForm.is_current ? "" : expForm.end_date}
                            onChange={(e) => setExpForm({ ...expForm, end_date: e.target.value })}
                          />
                        </div>
                      </div>
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={expForm.is_current}
                          onChange={(e) =>
                            setExpForm({
                              ...expForm,
                              is_current: e.target.checked,
                              end_date: e.target.checked ? "" : expForm.end_date,
                            })
                          }
                        />
                        Currently working here
                      </label>
                      <Textarea
                        placeholder="Key responsibilities / subjects & classes taught"
                        value={expForm.responsibilities}
                        onChange={(e) => setExpForm({ ...expForm, responsibilities: e.target.value })}
                        rows={2}
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={saveExperienceMutation.isPending}
                          onClick={() => {
                            setExpError("");
                            if (!expForm.employer_name.trim() || !expForm.role_title.trim()) {
                              setExpError("Institution name and role title are required.");
                              return;
                            }
                            if (!editingExpId && !expForm.start_date) {
                              setExpError("Start date is required.");
                              return;
                            }
                            if (!expForm.is_current && expForm.start_date && expForm.end_date && expForm.end_date < expForm.start_date) {
                              setExpError("End date cannot be earlier than start date.");
                              return;
                            }
                            saveExperienceMutation.mutate();
                          }}
                        >
                          {saveExperienceMutation.isPending
                            ? "Saving..."
                            : editingExpId
                              ? "Update Experience"
                              : "Add Experience"}
                        </Button>
                        {editingExpId && (
                          <Button size="sm" variant="ghost" onClick={resetExpForm}>
                            Cancel
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="rounded-none border-slate-200">
                  <CardContent className="p-6">
                    <h3 className="flex items-center gap-2 text-base font-bold text-[#0B1F50]">
                      <Star className="h-4 w-4 text-[#F5B400]" />
                      Skills
                    </h3>
                    <div className="mt-3 space-y-2">
                      {profile?.skills?.map((s) => (
                        <div key={s.id} className="flex items-center justify-between border p-2.5 text-xs">
                          <div>
                            <p className="font-bold text-[#0B1F50]">{s.skill}</p>
                            <p className="text-slate-500">
                              {s.proficiency} • {s.years_of_experience} yrs
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => deleteSkillMutation.mutate(s.id)}
                            className="cursor-pointer text-slate-400 hover:text-red-600"
                            aria-label="Delete skill"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 space-y-2 border-t pt-3">
                      <Input
                        placeholder="Skill (e.g. CBSE Curriculum)"
                        value={skillForm.skill}
                        onChange={(e) => setSkillForm({ ...skillForm, skill: e.target.value })}
                      />
                      <select
                        value={skillForm.proficiency}
                        onChange={(e) => setSkillForm({ ...skillForm, proficiency: e.target.value })}
                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
                      >
                        <option value="BEGINNER">Beginner</option>
                        <option value="INTERMEDIATE">Intermediate</option>
                        <option value="ADVANCED">Advanced</option>
                        <option value="EXPERT">Expert</option>
                      </select>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => skillForm.skill && addSkillMutation.mutate()}
                      >
                        Add Skill
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* RESUME */}
          {section === "resume" && (
            <Card className="rounded-none border-slate-200">
              <CardContent className="p-6">
                <h2 className="text-lg font-bold text-[#0B1F50]">Secure Private Resume Vault</h2>
                <p className="mt-1 text-xs text-slate-600">
                  PDF, DOC, or DOCX up to 2 MB. Stored privately and accessible only to you and
                  institutions you apply to.
                </p>

                <label className="mt-5 inline-flex cursor-pointer items-center gap-2 bg-[#0B1F50] px-5 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#F5B400] hover:text-[#061329]">
                  <Upload className="h-4 w-4" />
                  <span>{uploadResumeMutation.isPending ? "Uploading..." : "Upload Resume"}</span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > MAX_RESUME_SIZE_BYTES) {
                        setFeedback("File size must be 2 MB or less.");
                        e.target.value = "";
                        return;
                      }
                      uploadResumeMutation.mutate(file);
                    }}
                  />
                </label>

                <div className="mt-6 space-y-3">
                  {profile?.documents.length ? (
                    profile.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 p-4"
                      >
                        <div className="flex items-center gap-3">
                          <FileText className="h-5 w-5 text-[#0B1F50]" />
                          <div>
                            <p className="text-sm font-bold text-[#0B1F50]">{doc.original_filename}</p>
                            <p className="text-xs text-slate-500">
                              {(doc.file_size / 1024).toFixed(1)} KB
                              {doc.is_primary_resume && " • Primary Resume"}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {!doc.is_primary_resume && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setPrimaryMutation.mutate(doc.id)}
                            >
                              Set Primary
                            </Button>
                          )}
                          <a
                            href={doc.download_url}
                            className="inline-flex h-9 items-center gap-1 border border-slate-300 px-3 text-xs font-semibold text-[#0B1F50] hover:bg-slate-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </a>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => deleteDocMutation.mutate(doc.id)}
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500">No resumes uploaded yet.</p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* APPLICATIONS */}
          {section === "applications" && (
            <Card className="rounded-none border-slate-200">
              <CardContent className="p-6">
                <h2 className="text-lg font-bold text-[#0B1F50]">My Job Applications</h2>
                <div className="mt-4 space-y-3">
                  {applicationsData?.results?.length ? (
                    applicationsData.results.map((app) => (
                      <div
                        key={app.id}
                        className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 p-4"
                      >
                        <div>
                          <Link
                            to={`/jobs/${app.job_slug}`}
                            className="text-sm font-bold text-[#0B1F50] hover:text-[#F5B400]"
                          >
                            {app.job_title}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {app.organisation_name} • Applied {new Date(app.applied_at).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge variant="blue">{app.status}</Badge>
                          {app.status !== "WITHDRAWN" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => withdrawMutation.mutate(app.id)}
                            >
                              Withdraw
                            </Button>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500">You have not applied to any vacancies yet.</p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* SAVED JOBS */}
          {section === "saved-jobs" && (
            <Card className="rounded-none border-slate-200">
              <CardContent className="p-6">
                <h2 className="flex items-center gap-2 text-lg font-bold text-[#0B1F50]">
                  <Bookmark className="h-5 w-5 text-[#F5B400]" />
                  Saved Vacancies
                </h2>
                <div className="mt-4 space-y-3">
                  {savedData?.results?.length ? (
                    savedData.results.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 p-4"
                      >
                        <div>
                          <Link
                            to={`/jobs/${item.job_detail.slug}`}
                            className="text-sm font-bold text-[#0B1F50] hover:text-[#F5B400]"
                          >
                            {item.job_detail.title}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {item.job_detail.organisation_name} • {item.job_detail.city} •{" "}
                            {formatSalary(
                              item.job_detail.salary_min,
                              item.job_detail.salary_max,
                              item.job_detail.salary_period
                            )}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => removeSavedMutation.mutate(item.id)}
                        >
                          Remove
                        </Button>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500">No saved vacancies yet.</p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* PREFERENCES */}
          {section === "preferences" && (
            <Card className="rounded-none border-slate-200">
              <CardContent className="p-6">
                <h2 className="text-lg font-bold text-[#0B1F50]">Career Preferences &amp; Visibility</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#0B1F50]">
                      Preferred Locations (comma-separated)
                    </label>
                    <Input
                      value={activeProfileForm.preferred_locations}
                      onChange={(e) =>
                        setProfileForm({ ...activeProfileForm, preferred_locations: e.target.value })
                      }
                      placeholder="Hyderabad, Bengaluru, Remote"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#0B1F50]">
                      Preferred Employment Type
                    </label>
                    <select
                      value={activeProfileForm.job_type_preference}
                      onChange={(e) =>
                        setProfileForm({ ...activeProfileForm, job_type_preference: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="FULL_TIME">Full-Time</option>
                      <option value="PART_TIME">Part-Time</option>
                      <option value="CONTRACT">Contract</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#0B1F50]">
                      Expected Monthly/Annual Salary (INR)
                    </label>
                    <Input
                      type="number"
                      value={activeProfileForm.expected_salary_amount}
                      onChange={(e) =>
                        setProfileForm({ ...activeProfileForm, expected_salary_amount: e.target.value })
                      }
                      placeholder="e.g. 65000"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#0B1F50]">
                      Profile Visibility
                    </label>
                    <select
                      value={activeProfileForm.profile_visibility}
                      onChange={(e) =>
                        setProfileForm({ ...activeProfileForm, profile_visibility: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="PRIVATE">Private (Only me)</option>
                      <option value="APPLIED_ONLY">Employers I apply to</option>
                      <option value="VERIFIED_EMPLOYERS">Verified ShikshaElite employers</option>
                    </select>
                  </div>
                </div>
                <Button
                  className="mt-5 rounded-none bg-[#0B1F50] text-xs font-bold uppercase tracking-wider text-white hover:bg-[#F5B400] hover:text-[#061329]"
                  onClick={() => saveProfileMutation.mutate()}
                >
                  Save Preferences
                </Button>
              </CardContent>
            </Card>
          )}

          {/* NOTIFICATIONS */}
          {section === "notifications" && (
            <Card className="rounded-none border-slate-200">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-[#0B1F50]">
                    <Bell className="h-5 w-5 text-[#F5B400]" />
                    Notifications
                  </h2>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => markAllReadMutation.mutate()}
                  >
                    Mark All Read
                  </Button>
                </div>
                <div className="mt-4 space-y-3">
                  {notificationsData?.results?.length ? (
                    notificationsData.results.map((n) => (
                      <div
                        key={n.id}
                        className={`border p-4 ${n.is_read ? "border-slate-200 bg-white" : "border-[#F5B400] bg-amber-50/40"}`}
                      >
                        <p className="text-sm font-bold text-[#0B1F50]">{n.title}</p>
                        <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                        <p className="mt-2 text-[11px] text-slate-400">
                          {new Date(n.created_at).toLocaleString()}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500">No notifications yet.</p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* ACCOUNT SETTINGS */}
          {section === "settings" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="rounded-none border-slate-200">
                <CardContent className="p-6">
                  <h2 className="text-lg font-bold text-[#0B1F50]">Email Verification</h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Status:{" "}
                    {user?.is_email_verified ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                      </span>
                    ) : (
                      <span className="font-bold text-amber-700">Pending Verification</span>
                    )}
                  </p>
                  {!user?.is_email_verified && (
                    <div className="mt-4 space-y-3">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => resendVerifyMutation.mutate()}
                      >
                        Send Verification Code
                      </Button>
                      <div className="flex gap-2">
                        <Input
                          placeholder="Enter 6-digit code"
                          value={verifyCode}
                          onChange={(e) => setVerifyCode(e.target.value)}
                        />
                        <Button size="sm" onClick={() => verifyEmailMutation.mutate()}>
                          Verify
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="rounded-none border-slate-200">
                <CardContent className="p-6">
                  <h2 className="text-lg font-bold text-[#0B1F50]">Change Password</h2>
                  <div className="mt-4 space-y-3">
                    <Input
                      type="password"
                      placeholder="Current Password"
                      value={pwdForm.current_password}
                      onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
                    />
                    <Input
                      type="password"
                      placeholder="New Password (min 8 chars)"
                      value={pwdForm.new_password}
                      onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
                    />
                    <Button
                      className="rounded-none bg-[#0B1F50] text-xs font-bold uppercase tracking-wider text-white hover:bg-[#F5B400] hover:text-[#061329]"
                      onClick={() => changePasswordMutation.mutate()}
                      disabled={changePasswordMutation.isPending}
                    >
                      Update Password
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* SECURITY & SESSIONS */}
          {section === "security" && (
            <Card className="rounded-none border-slate-200">
              <CardContent className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-bold text-[#0B1F50]">
                      <Shield className="h-5 w-5 text-[#F5B400]" />
                      Active Devices &amp; Sessions
                    </h2>
                    <p className="mt-1 text-xs text-slate-600">
                      Last login:{" "}
                      {user?.date_joined ? new Date(user.date_joined).toLocaleString() : "N/A"}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => logoutAllMutation.mutate()}
                    disabled={logoutAllMutation.isPending}
                  >
                    Logout All Devices
                  </Button>
                </div>

                <div className="mt-5 space-y-3">
                  {sessionsLoading ? (
                    <Skeleton className="h-24 w-full" />
                  ) : sessionsData?.sessions?.length ? (
                    sessionsData.sessions.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 p-4"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold text-[#0B1F50]">
                              {s.device_name || `${s.browser} on ${s.operating_system}`}
                            </p>
                            {s.is_current && <Badge variant="gold">Current Session</Badge>}
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {s.device_type.toUpperCase()} • Last active:{" "}
                            {new Date(s.last_activity_at).toLocaleString()}
                          </p>
                        </div>
                        {!s.is_current && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => revokeSessionMutation.mutate(s.id)}
                          >
                            Revoke Session
                          </Button>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500">No active sessions recorded.</p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </CandidateLayout>
  );
}
