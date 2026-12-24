import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  AlertCircle,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  FilePlus2,
  GitBranch,
  Pause,
  Play,
  Shield,
  Sparkles,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAuth } from "@/app/providers/AuthProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmployerLayout } from "./EmployerLayout";
import type { Job, JobApplication, NotificationItem, PaginatedResponse, TaxonomyBundle } from "@/types";

export type EmployerSection =
  | "overview"
  | "jobs-create"
  | "jobs"
  | "jobs-drafts"
  | "jobs-pending"
  | "jobs-published"
  | "jobs-expired"
  | "applicants"
  | "shortlisted"
  | "interviews"
  | "offers"
  | "profile"
  | "branches"
  | "team"
  | "analytics"
  | "notifications"
  | "security";

const sectionTitles: Record<EmployerSection, string> = {
  overview: "Recruitment Dashboard",
  "jobs-create": "Post a New Vacancy",
  jobs: "Manage Jobs",
  "jobs-drafts": "Draft Jobs",
  "jobs-pending": "Pending Admin Approval",
  "jobs-published": "Published Jobs",
  "jobs-expired": "Expired Jobs",
  applicants: "Applicants Pipeline",
  shortlisted: "Shortlisted Candidates",
  interviews: "Interview Schedule",
  offers: "Offers & Hiring",
  profile: "Institution Profile",
  branches: "Branches & Campuses",
  team: "Recruiter & Team Management",
  analytics: "Hiring Analytics",
  notifications: "Notifications",
  security: "Security & Sessions",
};

export function EmployerDashboardPage({
  section = "overview",
}: {
  section?: EmployerSection;
}) {
  const { user, refetchUser } = useAuth();
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState("");
  const [postError, setPostError] = useState("");

  const { data: org } = useQuery({
    queryKey: ["employer", "organisation"],
    queryFn: async () => (await apiClient.get("/employers/organisation/")).data,
  });

  const { data: analytics } = useQuery({
    queryKey: ["employer", "analytics"],
    queryFn: async () => (await apiClient.get("/admin/employer-analytics/")).data,
  });

  const { data: jobs } = useQuery<PaginatedResponse<Job>>({
    queryKey: ["employer", "jobs"],
    queryFn: async () => (await apiClient.get("/jobs/employer/")).data,
  });

  const { data: applications } = useQuery<PaginatedResponse<JobApplication>>({
    queryKey: ["employer", "applications"],
    queryFn: async () => (await apiClient.get("/applications/employer/")).data,
  });

  const { data: interviews } = useQuery<
    PaginatedResponse<{
      id: string;
      application: string;
      scheduled_at: string;
      mode: string;
      location_or_link: string;
      status: string;
      notes: string;
    }>
  >({
    queryKey: ["employer", "interviews"],
    queryFn: async () => (await apiClient.get("/interviews/")).data,
    enabled: section === "interviews" || section === "overview",
  });

  const { data: branches } = useQuery<
    PaginatedResponse<{ id: string; name: string; city: string; state: string; address: string; contact_person: string }>
  >({
    queryKey: ["employer", "branches"],
    queryFn: async () => (await apiClient.get("/employers/branches/")).data,
    enabled: section === "branches" || section === "jobs-create",
  });

  const { data: recruiters } = useQuery<
    PaginatedResponse<{
      id: string;
      user_email: string;
      user_name: string;
      member_role: string;
      designation: string;
      can_post_jobs: boolean;
      can_manage_applicants: boolean;
      is_active: boolean;
    }>
  >({
    queryKey: ["employer", "recruiters"],
    queryFn: async () => (await apiClient.get("/employers/recruiters/")).data,
    enabled: section === "team",
  });

  const { data: taxonomy } = useQuery<TaxonomyBundle>({
    queryKey: ["taxonomy", "bundle"],
    queryFn: async () => (await apiClient.get("/taxonomy/bundle/")).data,
    enabled: section === "jobs-create",
  });

  const { data: notifications } = useQuery<PaginatedResponse<NotificationItem>>({
    queryKey: ["employer", "notifications"],
    queryFn: async () => (await apiClient.get("/notifications/my/")).data,
    enabled: section === "notifications",
  });

  const { data: sessionsData } = useQuery<{
    sessions: Array<{ id: string; device_name: string; device_type: string; last_activity_at: string; is_current: boolean }>;
  }>({
    queryKey: ["auth", "sessions"],
    queryFn: async () => (await apiClient.get("/auth/sessions/")).data,
    enabled: section === "security",
  });

  const [jobForm, setJobForm] = useState({
    title: "",
    track: "TEACHING",
    category_name: "Secondary (TGT)",
    subject_or_department: "",
    reporting_designation: "",
    board_curriculum: "CBSE",
    branch: "",
    city: "",
    state: "",
    min_experience_years: 1,
    max_experience_years: "",
    qualification_required: "B.Ed., Post Graduate",
    salary_min: "",
    salary_max: "",
    salary_period: "MONTHLY",
    is_salary_negotiable: false,
    has_accommodation: false,
    has_food: false,
    employment_type: "FULL_TIME",
    work_mode: "ON_SITE",
    interview_mode: "In-Person / Video",
    closing_date: "",
    description: "",
    confirm_accurate_no_fee: true,
    submit_for_review: true,
  });

  const [orgForm, setOrgForm] = useState<any>(null);
  const activeOrgForm = orgForm || {
    name: org?.name || "",
    website: org?.website || "",
    city: org?.city || "",
    state: org?.state || "",
    address: org?.address || "",
    description: org?.description || "",
  };

  const [branchForm, setBranchForm] = useState({ name: "", address: "", city: "", state: "", contact_person: "" });
  const [recruiterForm, setRecruiterForm] = useState({ full_name: "", email: "", designation: "HR Recruiter", password: "" });

  const refreshAll = (msg?: string) => {
    if (msg) setFeedback(msg);
    queryClient.invalidateQueries({ queryKey: ["employer"] });
  };

  const createJobMutation = useMutation({
    mutationFn: () =>
      apiClient.post("/jobs/employer/", {
        ...jobForm,
        branch: jobForm.branch || null,
        max_experience_years: jobForm.max_experience_years ? Number(jobForm.max_experience_years) : null,
        salary_min: jobForm.salary_min ? Number(jobForm.salary_min) : null,
        salary_max: jobForm.salary_max ? Number(jobForm.salary_max) : null,
        closing_date: jobForm.closing_date || null,
        status: jobForm.submit_for_review ? "PENDING_REVIEW" : "DRAFT",
      }),
    onSuccess: () => {
      setPostError("");
      refreshAll("Vacancy saved successfully.");
    },
    onError: (err: any) => {
      setPostError(err?.response?.data?.detail || err?.response?.data?.message || "Could not save vacancy.");
    },
  });

  const changeJobStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiClient.post(`/jobs/employer/${id}/change_status/`, { status }),
    onSuccess: () => refreshAll("Vacancy status updated."),
  });

  const duplicateJobMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/jobs/employer/${id}/duplicate/`),
    onSuccess: () => refreshAll("Vacancy duplicated as Draft."),
  });

  const updateStageMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiClient.post(`/applications/employer/${id}/update_stage/`, { status }),
    onSuccess: () => refreshAll("Applicant status updated."),
  });

  const scheduleInterviewMutation = useMutation({
    mutationFn: (appId: string) =>
      apiClient.post("/interviews/", {
        application: appId,
        scheduled_at: new Date(Date.now() + 86400 * 1000 * 2).toISOString(),
        mode: "VIDEO",
        location_or_link: "Video link to be shared via email",
      }),
    onSuccess: () => refreshAll("Interview scheduled."),
  });

  const updateOrgMutation = useMutation({
    mutationFn: () => apiClient.patch("/employers/organisation/", activeOrgForm),
    onSuccess: () => refreshAll("Institution profile updated."),
  });

  const addBranchMutation = useMutation({
    mutationFn: () => apiClient.post("/employers/branches/", branchForm),
    onSuccess: () => {
      setBranchForm({ name: "", address: "", city: "", state: "", contact_person: "" });
      refreshAll("Branch added.");
    },
  });

  const addRecruiterMutation = useMutation({
    mutationFn: () => apiClient.post("/employers/recruiters/", recruiterForm),
    onSuccess: () => {
      setRecruiterForm({ full_name: "", email: "", designation: "HR Recruiter", password: "" });
      refreshAll("Recruiter account added.");
    },
  });

  const toggleRecruiterMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/employers/recruiters/${id}/toggle-active/`),
    onSuccess: () => refreshAll("Recruiter access updated."),
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/auth/sessions/${id}/`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["auth", "sessions"] }),
  });

  const logoutAllMutation = useMutation({
    mutationFn: () => apiClient.post("/auth/logout-all/"),
    onSuccess: () => refetchUser(),
  });

  const isVerified = org?.verification_status === "VERIFIED";
  const allJobs = jobs?.results || [];
  const allApps = applications?.results || [];

  const filteredJobs =
    section === "jobs-drafts"
      ? allJobs.filter((j) => j.status === "DRAFT")
      : section === "jobs-pending"
        ? allJobs.filter((j) => j.status === "PENDING_REVIEW")
        : section === "jobs-published"
          ? allJobs.filter((j) => j.status === "ACTIVE")
          : section === "jobs-expired"
            ? allJobs.filter((j) => j.status === "EXPIRED" || j.status === "CLOSED")
            : allJobs;

  const pipelineCounts = [
    { stage: "SUBMITTED", count: allApps.filter((a) => a.status === "SUBMITTED").length },
    { stage: "VIEWED", count: allApps.filter((a) => a.status === "VIEWED").length },
    { stage: "SHORTLISTED", count: allApps.filter((a) => a.status === "SHORTLISTED").length },
    { stage: "INTERVIEW", count: allApps.filter((a) => a.status === "INTERVIEW").length },
    { stage: "OFFERED", count: allApps.filter((a) => a.status === "OFFERED").length },
    { stage: "HIRED", count: allApps.filter((a) => a.status === "HIRED").length },
  ];

  return (
    <EmployerLayout
      title={sectionTitles[section]}
      organisationName={org?.name || user?.organisation_name || undefined}
      verificationStatus={org?.verification_status || "PENDING"}
      actions={
        isVerified ? (
          <Link to="/employer/jobs/create">
            <Button size="sm" className="gap-1.5 rounded-sm bg-[#102B50] text-white hover:bg-[#F5B400] hover:text-[#061329]">
              <FilePlus2 className="h-3.5 w-3.5" /> Post a Job
            </Button>
          </Link>
        ) : null
      }
    >
      {!isVerified && (
        <div className="mb-6 flex items-start gap-3 border-l-4 border-[#F5B400] bg-amber-50 p-4 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-bold">Institution Verification {org?.verification_status || "Pending"}</p>
            <p className="text-xs">
              ShikshaElite administrators are reviewing your institution credentials. Job publishing
              and candidate discovery unlock immediately upon approval.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div className="mb-5 flex items-center justify-between border-l-4 border-[#F5B400] bg-white px-4 py-3 text-xs font-semibold text-[#102B50] shadow-xs">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback("")} className="cursor-pointer text-slate-400">
            Dismiss
          </button>
        </div>
      )}

      {/* OVERVIEW */}
      {section === "overview" && (
        <div className="space-y-6">
          <div className="flex flex-col justify-between gap-4 rounded-sm border-t-4 border-[#F5B400] bg-[#102B50] px-6 py-5 text-white sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                Welcome back, {org?.name || user?.organisation_name || "Institution"}
              </h2>
              <p className="mt-1 text-sm text-blue-100/80">
                Manage your vacancies, review applications and find the right educators for your
                institution.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              {isVerified && (
                <Link
                  to="/employer/jobs/create"
                  className="bg-[#F5B400] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#061329] transition hover:bg-white"
                >
                  Post a New Job →
                </Link>
              )}
              <Link
                to="/employer/applicants"
                className="border border-white/30 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:border-[#F5B400] hover:text-[#F5B400]"
              >
                View Applicants
              </Link>
            </div>
          </div>

          {/* 8 Real KPI Cards */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { label: "Total Jobs", value: analytics?.total_jobs ?? allJobs.length, icon: Briefcase },
              { label: "Active Jobs", value: analytics?.active_jobs ?? 0, icon: CheckCircle2 },
              { label: "Pending Approval", value: allJobs.filter((j) => j.status === "PENDING_REVIEW").length, icon: Clock },
              { label: "Total Applications", value: analytics?.total_applications ?? allApps.length, icon: Users },
              { label: "Shortlisted", value: analytics?.shortlisted ?? 0, icon: UserCheck },
              { label: "Interviews Scheduled", value: analytics?.interviews ?? 0, icon: Calendar },
              { label: "Offers Made", value: allApps.filter((a) => a.status === "OFFERED").length, icon: Sparkles },
              { label: "Hires Completed", value: analytics?.hired ?? 0, icon: Building2 },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <Card key={kpi.label} className="rounded-sm border-[#E5E9F0] shadow-none">
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {kpi.label}
                      </p>
                      <Icon className="h-4 w-4 text-[#2459A6]" strokeWidth={1.75} />
                    </div>
                    <p className="mt-2 text-3xl font-extrabold text-[#102B50] tabular-nums">
                      {kpi.value}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Hiring Pipeline + Recent Jobs */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="rounded-sm border-[#E5E9F0] shadow-none">
              <CardHeader>
                <CardTitle className="text-base text-[#102B50]">Hiring Pipeline</CardTitle>
              </CardHeader>
              <CardContent className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={pipelineCounts}>
                    <XAxis dataKey="stage" fontSize={11} />
                    <YAxis allowDecimals={false} fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#102B50" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="rounded-sm border-[#E5E9F0] shadow-none">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base text-[#102B50]">Recent Job Postings</CardTitle>
                <Link to="/employer/jobs" className="text-xs font-bold text-[#2459A6] hover:underline">
                  Manage All →
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {allJobs.length > 0 ? (
                  allJobs.slice(0, 4).map((job) => (
                    <div key={job.id} className="flex items-center justify-between border border-slate-200 p-3 text-xs">
                      <div>
                        <p className="font-bold text-[#102B50]">{job.title}</p>
                        <p className="text-slate-500">
                          {job.category_name} • {job.city} • {job.application_count} applicants
                        </p>
                      </div>
                      <Badge variant={job.status === "ACTIVE" ? "success" : "warning"}>{job.status}</Badge>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-slate-500">No vacancies created yet.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* POST A JOB (6-Section Form) */}
      {section === "jobs-create" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardContent className="p-6">
            {!isVerified ? (
              <p className="text-sm text-amber-800">
                Your institution must be verified by ShikshaElite before submitting new vacancies.
              </p>
            ) : (
              <form
                className="space-y-6"
                onSubmit={(e) => {
                  e.preventDefault();
                  createJobMutation.mutate();
                }}
              >
                {/* Section 1: Role Details */}
                <div>
                  <h3 className="border-b pb-2 text-sm font-bold uppercase tracking-wider text-[#102B50]">
                    1. Role Details
                  </h3>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <Input
                      required
                      placeholder="Job Title (e.g. PGT Physics)"
                      value={jobForm.title}
                      onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                    />
                    <select
                      value={jobForm.track}
                      onChange={(e) => setJobForm({ ...jobForm, track: e.target.value })}
                      className="h-10 rounded-sm border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="TEACHING">Teaching</option>
                      <option value="NON_TEACHING">Non-Teaching</option>
                      <option value="LEADERSHIP">Leadership</option>
                    </select>
                    <Input
                      required
                      placeholder="Category (e.g. Secondary TGT)"
                      value={jobForm.category_name}
                      onChange={(e) => setJobForm({ ...jobForm, category_name: e.target.value })}
                    />
                    <Input
                      placeholder="Subject / Department"
                      value={jobForm.subject_or_department}
                      onChange={(e) => setJobForm({ ...jobForm, subject_or_department: e.target.value })}
                    />
                    <Input
                      placeholder="Reporting Designation"
                      value={jobForm.reporting_designation}
                      onChange={(e) => setJobForm({ ...jobForm, reporting_designation: e.target.value })}
                    />
                  </div>
                </div>

                {/* Section 2: Institution & Location */}
                <div>
                  <h3 className="border-b pb-2 text-sm font-bold uppercase tracking-wider text-[#102B50]">
                    2. Institution &amp; Campus Details
                  </h3>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <select
                      value={jobForm.board_curriculum}
                      onChange={(e) => setJobForm({ ...jobForm, board_curriculum: e.target.value })}
                      className="h-10 rounded-sm border border-slate-300 bg-white px-3 text-sm"
                    >
                      {(taxonomy?.boards || [{ name: "CBSE" }, { name: "ICSE" }, { name: "IB" }]).map((b) => (
                        <option key={b.name} value={b.name}>{b.name}</option>
                      ))}
                    </select>
                    <select
                      value={jobForm.branch}
                      onChange={(e) => setJobForm({ ...jobForm, branch: e.target.value })}
                      className="h-10 rounded-sm border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="">Main Campus</option>
                      {branches?.results?.map((br) => (
                        <option key={br.id} value={br.id}>{br.name}</option>
                      ))}
                    </select>
                    <Input
                      required
                      placeholder="City"
                      value={jobForm.city}
                      onChange={(e) => setJobForm({ ...jobForm, city: e.target.value })}
                    />
                    <Input
                      required
                      placeholder="State"
                      value={jobForm.state}
                      onChange={(e) => setJobForm({ ...jobForm, state: e.target.value })}
                    />
                  </div>
                </div>

                {/* Section 3 & 4: Eligibility & Compensation */}
                <div>
                  <h3 className="border-b pb-2 text-sm font-bold uppercase tracking-wider text-[#102B50]">
                    3. Eligibility &amp; Compensation
                  </h3>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Input
                      placeholder="Required Qualification"
                      value={jobForm.qualification_required}
                      onChange={(e) => setJobForm({ ...jobForm, qualification_required: e.target.value })}
                    />
                    <Input
                      type="number"
                      placeholder="Min Experience (yrs)"
                      value={jobForm.min_experience_years}
                      onChange={(e) => setJobForm({ ...jobForm, min_experience_years: Number(e.target.value) })}
                    />
                    <Input
                      type="number"
                      placeholder="Min Salary (INR)"
                      value={jobForm.salary_min}
                      onChange={(e) => setJobForm({ ...jobForm, salary_min: e.target.value })}
                    />
                    <Input
                      type="number"
                      placeholder="Max Salary (INR)"
                      value={jobForm.salary_max}
                      onChange={(e) => setJobForm({ ...jobForm, salary_max: e.target.value })}
                    />
                    <select
                      value={jobForm.salary_period}
                      onChange={(e) => setJobForm({ ...jobForm, salary_period: e.target.value })}
                      className="h-10 rounded-sm border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="MONTHLY">INR per month</option>
                      <option value="ANNUAL">INR LPA (Annual)</option>
                    </select>
                    <select
                      value={jobForm.employment_type}
                      onChange={(e) => setJobForm({ ...jobForm, employment_type: e.target.value })}
                      className="h-10 rounded-sm border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="FULL_TIME">Full-Time</option>
                      <option value="PART_TIME">Part-Time</option>
                      <option value="CONTRACT">Contract</option>
                    </select>
                    <Input
                      type="date"
                      value={jobForm.closing_date}
                      onChange={(e) => setJobForm({ ...jobForm, closing_date: e.target.value })}
                    />
                  </div>
                </div>

                {/* Section 5 & 6: Description & Submission */}
                <div>
                  <Textarea
                    required
                    placeholder="Role description, responsibilities, and academic expectations..."
                    value={jobForm.description}
                    onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
                  />
                  {postError && <p className="mt-2 text-xs text-red-600">{postError}</p>}
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Button
                      type="submit"
                      onClick={() => setJobForm((f) => ({ ...f, submit_for_review: true }))}
                      className="bg-[#102B50] text-white hover:bg-[#F5B400] hover:text-[#061329]"
                      disabled={createJobMutation.isPending}
                    >
                      Submit for Admin Review
                    </Button>
                    <Button
                      type="submit"
                      variant="outline"
                      onClick={() => setJobForm((f) => ({ ...f, submit_for_review: false }))}
                      disabled={createJobMutation.isPending}
                    >
                      Save as Draft
                    </Button>
                  </div>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {/* MANAGE JOBS */}
      {section.startsWith("jobs") && section !== "jobs-create" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardContent className="space-y-3 p-6">
            {filteredJobs.length ? (
              filteredJobs.map((job) => (
                <div key={job.id} className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 p-4">
                  <div>
                    <p className="text-sm font-bold text-[#102B50]">{job.title}</p>
                    <p className="text-xs text-slate-500">
                      {job.category_name} • {job.city} • {job.application_count} applicants
                    </p>
                    {job.moderation_notes && (
                      <p className="mt-1 text-xs text-amber-700">Admin Note: {job.moderation_notes}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={job.status === "ACTIVE" ? "success" : "warning"}>{job.status}</Badge>
                    <Button size="sm" variant="outline" onClick={() => duplicateJobMutation.mutate(job.id)}>
                      <Copy className="mr-1 h-3.5 w-3.5" /> Duplicate
                    </Button>
                    {job.status === "ACTIVE" && (
                      <Button size="sm" variant="outline" onClick={() => changeJobStatusMutation.mutate({ id: job.id, status: "PAUSED" })}>
                        <Pause className="mr-1 h-3.5 w-3.5" /> Pause
                      </Button>
                    )}
                    {job.status === "PAUSED" && (
                      <Button size="sm" variant="outline" onClick={() => changeJobStatusMutation.mutate({ id: job.id, status: "ACTIVE" })}>
                        <Play className="mr-1 h-3.5 w-3.5" /> Resume
                      </Button>
                    )}
                    {job.status !== "CLOSED" && (
                      <Button size="sm" variant="ghost" onClick={() => changeJobStatusMutation.mutate({ id: job.id, status: "CLOSED" })}>
                        <XCircle className="mr-1 h-3.5 w-3.5 text-red-600" /> Close
                      </Button>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">No vacancies found in this view.</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* APPLICANTS / SHORTLISTED / OFFERS */}
      {(section === "applicants" || section === "shortlisted" || section === "offers") && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardContent className="space-y-3 p-6">
            {allApps
              .filter((a) =>
                section === "shortlisted"
                  ? a.status === "SHORTLISTED"
                  : section === "offers"
                    ? a.status === "OFFERED" || a.status === "HIRED"
                    : true
              )
              .map((app) => (
                <div key={app.id} className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 p-4">
                  <div>
                    <p className="text-sm font-bold text-[#102B50]">{app.candidate_name}</p>
                    <p className="text-xs text-slate-500">
                      Applied for <strong>{app.job_title}</strong> • {app.candidate_designation} •{" "}
                      {app.candidate_city}
                    </p>
                    {app.resume_download_url && (
                      <a href={app.resume_download_url} className="mt-1 inline-block text-xs font-semibold text-[#2459A6] underline">
                        Download Consented Resume
                      </a>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="blue">{app.status}</Badge>
                    <Button size="sm" variant="outline" onClick={() => updateStageMutation.mutate({ id: app.id, status: "SHORTLISTED" })}>
                      Shortlist
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => scheduleInterviewMutation.mutate(app.id)}>
                      Schedule Interview
                    </Button>
                    <Button size="sm" variant="primary" onClick={() => updateStageMutation.mutate({ id: app.id, status: "OFFERED" })}>
                      Offer
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => updateStageMutation.mutate({ id: app.id, status: "REJECTED" })}>
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            {allApps.length === 0 && <p className="text-sm text-slate-500">No applications received yet.</p>}
          </CardContent>
        </Card>
      )}

      {/* INTERVIEWS */}
      {section === "interviews" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardContent className="space-y-3 p-6">
            {interviews?.results?.length ? (
              interviews.results.map((iv) => (
                <div key={iv.id} className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 p-4 text-xs">
                  <div>
                    <p className="font-bold text-[#102B50]">
                      {iv.mode} Interview • {new Date(iv.scheduled_at).toLocaleString()}
                    </p>
                    <p className="text-slate-500">{iv.location_or_link}</p>
                  </div>
                  <Badge variant="blue">{iv.status}</Badge>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">No interviews scheduled yet.</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* INSTITUTION PROFILE */}
      {section === "profile" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardContent className="space-y-4 p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                placeholder="Institution Name"
                value={activeOrgForm.name}
                onChange={(e) => setOrgForm({ ...activeOrgForm, name: e.target.value })}
              />
              <Input
                placeholder="Website"
                value={activeOrgForm.website}
                onChange={(e) => setOrgForm({ ...activeOrgForm, website: e.target.value })}
              />
              <Input
                placeholder="City"
                value={activeOrgForm.city}
                onChange={(e) => setOrgForm({ ...activeOrgForm, city: e.target.value })}
              />
              <Input
                placeholder="State"
                value={activeOrgForm.state}
                onChange={(e) => setOrgForm({ ...activeOrgForm, state: e.target.value })}
              />
            </div>
            <Textarea
              placeholder="Institution Description"
              value={activeOrgForm.description}
              onChange={(e) => setOrgForm({ ...activeOrgForm, description: e.target.value })}
            />
            <Button
              className="bg-[#102B50] text-white hover:bg-[#F5B400] hover:text-[#061329]"
              onClick={() => updateOrgMutation.mutate()}
            >
              Save Institution Profile
            </Button>
          </CardContent>
        </Card>
      )}

      {/* BRANCHES */}
      {section === "branches" && (
        <div className="space-y-6">
          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base text-[#102B50]">
                <GitBranch className="h-4 w-4 text-[#F5B400]" /> Add School Branch / Campus
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Input placeholder="Branch Name" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} />
              <Input placeholder="City" value={branchForm.city} onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })} />
              <Input placeholder="State" value={branchForm.state} onChange={(e) => setBranchForm({ ...branchForm, state: e.target.value })} />
              <Input placeholder="Address" value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })} />
              <Button className="bg-[#102B50] text-white" onClick={() => branchForm.name && addBranchMutation.mutate()}>
                Add Branch
              </Button>
            </CardContent>
          </Card>

          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardContent className="space-y-3 p-6">
              {branches?.results?.map((b) => (
                <div key={b.id} className="border border-slate-200 p-3 text-xs">
                  <p className="font-bold text-[#102B50]">{b.name}</p>
                  <p className="text-slate-500">{b.address} • {b.city}, {b.state}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TEAM / RECRUITER MANAGEMENT */}
      {section === "team" && (
        <div className="space-y-6">
          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardHeader>
              <CardTitle className="text-base text-[#102B50]">Add Institution Recruiter</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Input placeholder="Full Name" value={recruiterForm.full_name} onChange={(e) => setRecruiterForm({ ...recruiterForm, full_name: e.target.value })} />
              <Input type="email" placeholder="Official Email" value={recruiterForm.email} onChange={(e) => setRecruiterForm({ ...recruiterForm, email: e.target.value })} />
              <Input placeholder="Designation" value={recruiterForm.designation} onChange={(e) => setRecruiterForm({ ...recruiterForm, designation: e.target.value })} />
              <Input type="password" placeholder="Temporary Password" value={recruiterForm.password} onChange={(e) => setRecruiterForm({ ...recruiterForm, password: e.target.value })} />
              <Button className="bg-[#102B50] text-white" onClick={() => addRecruiterMutation.mutate()}>
                Add Recruiter
              </Button>
            </CardContent>
          </Card>

          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardContent className="space-y-3 p-6">
              {recruiters?.results?.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 p-3 text-xs">
                  <div>
                    <p className="font-bold text-[#102B50]">{r.user_name} ({r.designation})</p>
                    <p className="text-slate-500">{r.user_email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={r.is_active ? "success" : "secondary"}>{r.member_role}</Badge>
                    {r.member_role !== "OWNER" && (
                      <Button size="sm" variant="outline" onClick={() => toggleRecruiterMutation.mutate(r.id)}>
                        {r.is_active ? "Revoke Access" : "Restore Access"}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ANALYTICS */}
      {section === "analytics" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardHeader>
            <CardTitle className="text-base text-[#102B50]">Hiring Funnel Analytics</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pipelineCounts}>
                <XAxis dataKey="stage" fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Bar dataKey="count" fill="#2459A6" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* NOTIFICATIONS */}
      {section === "notifications" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-[#102B50]">
              <Bell className="h-4 w-4 text-[#F5B400]" /> Notifications
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {notifications?.results?.length ? (
              notifications.results.map((n) => (
                <div key={n.id} className="border border-slate-200 p-3 text-xs">
                  <p className="font-bold text-[#102B50]">{n.title}</p>
                  <p className="mt-1 text-slate-600">{n.message}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">No notifications yet.</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* SECURITY & SESSIONS */}
      {section === "security" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base text-[#102B50]">
              <Shield className="h-4 w-4 text-[#F5B400]" /> Active Sessions
            </CardTitle>
            <Button size="sm" variant="destructive" onClick={() => logoutAllMutation.mutate()}>
              Logout All Devices
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {sessionsData?.sessions?.map((s) => (
              <div key={s.id} className="flex items-center justify-between border border-slate-200 p-3 text-xs">
                <div>
                  <p className="font-bold text-[#102B50]">
                    {s.device_name} {s.is_current && <Badge variant="gold">Current</Badge>}
                  </p>
                  <p className="text-slate-500">Last activity: {new Date(s.last_activity_at).toLocaleString()}</p>
                </div>
                {!s.is_current && (
                  <Button size="sm" variant="outline" onClick={() => revokeSessionMutation.mutate(s.id)}>
                    Revoke
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </EmployerLayout>
  );
}
