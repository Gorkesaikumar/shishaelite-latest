import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  Activity,
  AlertTriangle,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FolderPlus,
  Loader2,
  Shield,
  Trash2,
  User as UserIcon,
  Users,
  X,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAuth } from "@/app/providers/AuthProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminLayout } from "./AdminLayout";
import type { Job, JobApplication, PaginatedResponse, TaxonomyBundle, User } from "@/types";

export type AdminSection =
  | "overview"
  | "jobs"
  | "jobs-pending"
  | "jobs-approved"
  | "jobs-rejected"
  | "jobs-expired"
  | "employers"
  | "candidates"
  | "applications"
  | "taxonomy"
  | "notifications"
  | "reports"
  | "audit-logs"
  | "users"
  | "settings"
  | "security";

const sectionMeta: Record<AdminSection, { title: string; subtitle: string }> = {
  overview: {
    title: "Dashboard Overview",
    subtitle: "Monitor recruitment operations, manage institutions and maintain platform quality.",
  },
  jobs: { title: "Job Management", subtitle: "Manage all platform vacancies across every status." },
  "jobs-pending": { title: "Job Moderation Queue", subtitle: "Review and moderate vacancies awaiting approval." },
  "jobs-approved": { title: "Approved Active Jobs", subtitle: "Published vacancies live on ShikshaElite." },
  "jobs-rejected": { title: "Rejected Jobs", subtitle: "Vacancies rejected during moderation." },
  "jobs-expired": { title: "Expired Jobs", subtitle: "Vacancies past their closing date." },
  employers: { title: "Employers & Institutions", subtitle: "Verify schools, colleges, and educational trusts." },
  candidates: { title: "Candidate Directory", subtitle: "Manage registered educators and account status." },
  applications: { title: "Application Management", subtitle: "Track candidate applications across institutions." },
  taxonomy: { title: "Categories & Taxonomy", subtitle: "Manage teaching, non-teaching, leadership & master lists." },
  notifications: { title: "Notifications & Email Templates", subtitle: "Inspect notification templates and delivery logs." },
  reports: { title: "Reports & Analytics", subtitle: "Operational metrics and authorized CSV exports." },
  "audit-logs": { title: "Audit Logs", subtitle: "Append-only security and moderation audit trail." },
  users: { title: "Admin Users & Roles", subtitle: "Manage internal ShikshaElite administrators and staff." },
  settings: { title: "Platform Settings", subtitle: "Global platform configuration keys." },
  security: { title: "Security & Sessions", subtitle: "Manage your active administrator sessions." },
};

export function AdminDashboardPage({ section = "overview" }: { section?: AdminSection }) {
  const queryClient = useQueryClient();
  const { user, refetchUser } = useAuth();
  const [searchTerm, setSearchTerm] = useState("");
  const [feedback, setFeedback] = useState("");
  const [confirmAction, setConfirmAction] = useState<{
    label: string;
    onConfirm: () => void;
  } | null>(null);
  const [publishDateTarget, setPublishDateTarget] = useState<{
    job: Job;
    newClosingDate: string;
  } | null>(null);
  const [bulkApproveOpen, setBulkApproveOpen] = useState(false);
  const [bulkApproveResult, setBulkApproveResult] = useState<{
    message: string;
    execution_result: string;
    scope: string;
    search: string;
    total_pending: number;
    total_eligible: number;
    approved_count: number;
    failed_count: number;
    skipped_count: number;
    approved: Array<{ id: string; title: string; status: string; organisation_name: string }>;
    failed: Array<{ id: string; title: string; reason: string }>;
    skipped: Array<{ id: string; title: string; reason: string }>;
    audit_log_id: string;
  } | null>(null);
  const [bulkEmployersOpen, setBulkEmployersOpen] = useState(false);
  const [bulkEmployersResult, setBulkEmployersResult] = useState<{
    message: string;
    execution_result: string;
    scope: string;
    search: string;
    total_pending: number;
    total_eligible: number;
    approved_count: number;
    failed_count: number;
    skipped_count: number;
    approved: Array<{ id: string; name: string; status: string }>;
    failed: Array<{ id: string; name: string; reason: string }>;
    skipped: Array<{ id: string; name: string; reason: string }>;
    audit_log_id: string;
  } | null>(null);
  const [approvingEmployerIds, setApprovingEmployerIds] = useState<Set<string>>(() => new Set());
  const [suspendingEmployerIds, setSuspendingEmployerIds] = useState<Set<string>>(() => new Set());

  const [newTaxName, setNewTaxName] = useState("");
  const [taxEndpoint, setTaxEndpoint] = useState("teaching-categories");
  const [newAdminForm, setNewAdminForm] = useState({
    full_name: "",
    email: "",
    role: "MODERATOR",
    password: "",
  });

  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: async () => (await apiClient.get("/admin/overview/")).data,
  });

  const jobStatusFilter =
    section === "jobs-pending"
      ? "PENDING_REVIEW"
      : section === "jobs-approved"
        ? "APPROVED"
        : section === "jobs-rejected"
          ? "REJECTED"
          : section === "jobs-expired"
            ? "EXPIRED"
            : "";

  const { data: jobs } = useQuery<PaginatedResponse<Job>>({
    queryKey: ["admin", "jobs", jobStatusFilter, searchTerm],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (jobStatusFilter) params.set("status", jobStatusFilter);
      if (searchTerm.trim()) params.set("search", searchTerm.trim());
      return (await apiClient.get(`/jobs/admin-moderation/?${params.toString()}`)).data;
    },
    enabled:
      section === "overview" ||
      section.startsWith("jobs"),
  });

  const canBulkApprove = Boolean(
    user && (user.role === "SUPER_ADMIN" || user.role === "ADMIN")
  );
  const trimmedSearch = searchTerm.trim();

  const { data: bulkApprovePreview, isLoading: bulkPreviewLoading } = useQuery<{
    scope: "all_pending" | "filtered_pending";
    search: string;
    total_pending: number;
    eligible_count: number;
    excluded_count: number;
    excluded_reasons: Array<{ reason: string; count: number }>;
  }>({
    queryKey: ["admin", "jobs", "bulk-approve-preview", trimmedSearch],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (trimmedSearch) params.set("search", trimmedSearch);
      const qs = params.toString();
      return (await apiClient.get(`/jobs/admin-moderation/bulk-approve-preview/${qs ? `?${qs}` : ""}`)).data;
    },
    enabled: section === "jobs-pending" && canBulkApprove,
  });

  const eligiblePendingCount = bulkApprovePreview?.eligible_count ?? 0;

  const { data: bulkEmployersPreview, isLoading: bulkEmployersPreviewLoading } = useQuery<{
    scope: "all_pending" | "filtered_pending";
    search: string;
    total_institutions: number;
    total_pending: number;
    eligible_count: number;
    excluded_count: number;
    excluded_reasons: Array<{ reason: string; count: number }>;
  }>({
    queryKey: ["admin", "employers", "bulk-approve-preview", trimmedSearch],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (trimmedSearch) params.set("search", trimmedSearch);
      const qs = params.toString();
      return (await apiClient.get(`/employers/admin-list/bulk-approve-preview/${qs ? `?${qs}` : ""}`)).data;
    },
    enabled: section === "employers" && canBulkApprove,
  });

  const eligiblePendingEmployersCount = bulkEmployersPreview?.eligible_count ?? 0;

  const { data: employers } = useQuery<
    PaginatedResponse<{
      id: string;
      name: string;
      organisation_type: string;
      city: string;
      state: string;
      verification_status: string;
      official_email: string;
      contact_person: string;
      created_at: string;
    }>
  >({
    queryKey: ["admin", "employers", searchTerm],
    queryFn: async () =>
      (await apiClient.get(`/employers/admin-list/${searchTerm ? `?search=${encodeURIComponent(searchTerm)}` : ""}`)).data,
    enabled: section === "overview" || section === "employers",
  });

  const { data: candidates } = useQuery<
    PaginatedResponse<{
      id: string;
      full_name: string;
      email: string;
      mobile_number: string;
      primary_category: string;
      preferred_role: string;
      city: string;
      state: string;
      completeness_score: number;
      is_email_verified: boolean;
    }>
  >({
    queryKey: ["admin", "candidates", searchTerm],
    queryFn: async () =>
      (await apiClient.get(`/candidates/admin-list/${searchTerm ? `?search=${encodeURIComponent(searchTerm)}` : ""}`)).data,
    enabled: section === "candidates",
  });

  const { data: applications } = useQuery<PaginatedResponse<JobApplication>>({
    queryKey: ["admin", "applications", searchTerm],
    queryFn: async () =>
      (await apiClient.get(`/applications/admin-list/${searchTerm ? `?search=${encodeURIComponent(searchTerm)}` : ""}`)).data,
    enabled: section === "applications",
  });

  const { data: taxonomy } = useQuery<TaxonomyBundle>({
    queryKey: ["taxonomy", "bundle"],
    queryFn: async () => (await apiClient.get("/taxonomy/bundle/")).data,
    enabled: section === "taxonomy",
  });

  const { data: templates } = useQuery<PaginatedResponse<{ id: string; code: string; name: string; subject: string; is_active: boolean }>>({
    queryKey: ["admin", "notification-templates"],
    queryFn: async () => (await apiClient.get("/notifications/templates/")).data,
    enabled: section === "notifications",
  });

  const { data: deliveryLogs } = useQuery<PaginatedResponse<{ id: string; recipient_email: string; template_code: string; status: string; created_at: string }>>({
    queryKey: ["admin", "delivery-logs"],
    queryFn: async () => (await apiClient.get("/notifications/delivery-logs/")).data,
    enabled: section === "notifications",
  });

  const { data: auditLogs } = useQuery<
    PaginatedResponse<{
      id: string;
      actor_email: string;
      action: string;
      target_type: string;
      target_id: string;
      created_at: string;
    }>
  >({
    queryKey: ["admin", "audit", searchTerm],
    queryFn: async () =>
      (await apiClient.get(`/audit/logs/${searchTerm ? `?search=${encodeURIComponent(searchTerm)}` : ""}`)).data,
    enabled: section === "overview" || section === "audit-logs",
  });

  const { data: reportedJobs } = useQuery<
    PaginatedResponse<{ id: string; job_title: string; reason: string; status: string }>
  >({
    queryKey: ["admin", "reported-jobs"],
    queryFn: async () => (await apiClient.get("/audit/reported-jobs/")).data,
    enabled: section === "overview",
  });

  const { data: adminUsers } = useQuery<PaginatedResponse<User>>({
    queryKey: ["admin", "users"],
    queryFn: async () => (await apiClient.get("/auth/admin-users/")).data,
    enabled: section === "users",
  });

  const { data: platformSettings } = useQuery<PaginatedResponse<{ id: string; key: string; value: string; description: string }>>({
    queryKey: ["admin", "settings"],
    queryFn: async () => (await apiClient.get("/audit/settings/")).data,
    enabled: section === "settings",
  });

  const { data: sessionsData } = useQuery<{
    sessions: Array<{
      id: string;
      device_name: string;
      device_type: string;
      last_activity_at: string;
      is_current: boolean;
    }>;
  }>({
    queryKey: ["auth", "sessions"],
    queryFn: async () => (await apiClient.get("/auth/sessions/")).data,
    enabled: section === "security",
  });

  const refreshAdmin = (msg?: string) => {
    if (msg) setFeedback(msg);
    queryClient.invalidateQueries({ queryKey: ["admin"] });
  };

  const moderateEmployerMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      if (status === "VERIFIED") {
        setApprovingEmployerIds((prev) => new Set(prev).add(id));
      } else if (status === "SUSPENDED") {
        setSuspendingEmployerIds((prev) => new Set(prev).add(id));
      }
      return (await apiClient.post(`/employers/admin-list/${id}/moderate/`, { verification_status: status })).data;
    },
    onSuccess: (updated, vars) => {
      // Synchronize cached institution row immediately with the actual backend status
      const newStatus = updated?.verification_status || vars.status;
      queryClient.setQueriesData<PaginatedResponse<{ id: string; verification_status: string }>>(
        { queryKey: ["admin", "employers"] },
        (old) => {
          if (!old || !Array.isArray(old.results)) return old;
          return {
            ...old,
            results: old.results.map((item) =>
              item.id === vars.id ? { ...item, verification_status: newStatus } : item
            ),
          };
        }
      );
      refreshAdmin(
        newStatus === "VERIFIED"
          ? `Institution "${updated?.name || ""}" approved and verified.`
          : newStatus === "SUSPENDED"
            ? `Institution "${updated?.name || ""}" suspended.`
            : "Institution verification status updated."
      );
    },
    onError: (err: unknown) => {
      const data = (err as { response?: { data?: { message?: string; detail?: string } } })?.response?.data;
      const msg = data?.message || data?.detail || "Could not update institution status. Please refresh and try again.";
      setFeedback(`Error: ${msg}`);
      queryClient.invalidateQueries({ queryKey: ["admin", "employers"] });
    },
    onSettled: (_data, _err, vars) => {
      if (vars.status === "VERIFIED") {
        setApprovingEmployerIds((prev) => {
          const next = new Set(prev);
          next.delete(vars.id);
          return next;
        });
      } else if (vars.status === "SUSPENDED") {
        setSuspendingEmployerIds((prev) => {
          const next = new Set(prev);
          next.delete(vars.id);
          return next;
        });
      }
    },
  });

  const bulkApproveEmployersMutation = useMutation({
    mutationFn: async (payload: {
      scope: "all_pending" | "filtered_pending" | "selected";
      employer_ids?: string[];
      search?: string;
    }) => {
      return (
        await apiClient.post("/employers/admin-list/bulk-approve/", {
          scope: payload.scope,
          employer_ids: payload.employer_ids || [],
          search: payload.search || "",
        })
      ).data;
    },
    onSuccess: (res) => {
      setBulkEmployersOpen(false);
      // Patch ONLY institutions explicitly returned as approved by the backend
      const approvedMap = new Map<string, string>();
      for (const item of res.approved || []) {
        approvedMap.set(item.id, item.status || "VERIFIED");
      }
      if (approvedMap.size > 0) {
        queryClient.setQueriesData<PaginatedResponse<{ id: string; verification_status: string }>>(
          { queryKey: ["admin", "employers"] },
          (old) => {
            if (!old || !Array.isArray(old.results)) return old;
            return {
              ...old,
              results: old.results.map((item) =>
                approvedMap.has(item.id)
                  ? { ...item, verification_status: approvedMap.get(item.id)! }
                  : item
              ),
            };
          }
        );
      }

      if (res.execution_result === "PARTIAL_FAILURE" || res.execution_result === "FAILED") {
        setBulkEmployersResult(res);
        refreshAdmin();
      } else if (res.skipped_count > 0) {
        setBulkEmployersResult(res);
        refreshAdmin(
          `${res.message} Approved: ${res.approved_count}, Skipped: ${res.skipped_count}.`
        );
      } else {
        setBulkEmployersResult(null);
        refreshAdmin(
          res.approved_count > 0
            ? `${res.message} Successfully approved ${res.approved_count} of ${res.total_eligible} eligible institution(s).`
            : res.message
        );
      }
    },
    onError: (err: unknown) => {
      setBulkEmployersOpen(false);
      const data = (err as { response?: { data?: { message?: string; detail?: string } } })?.response?.data;
      const msg = data?.message || data?.detail || "Bulk institution approval failed. Please refresh and try again.";
      setFeedback(`Error: ${msg}`);
    },
  });

  const moderateJobMutation = useMutation({
    mutationFn: async ({
      id,
      action,
      status,
      notes,
      closing_date,
    }: {
      id: string;
      action?: string;
      status?: string;
      notes?: string;
      closing_date?: string;
    }) => {
      if (action === "APPROVE") return (await apiClient.post(`/jobs/admin-moderation/${id}/approve/`, { moderation_notes: notes || "" })).data;
      if (action === "PUBLISH")
        return (
          await apiClient.post(`/jobs/admin-moderation/${id}/publish/`, {
            moderation_notes: notes || "",
            ...(closing_date ? { closing_date } : {}),
          })
        ).data;
      if (action === "UNPUBLISH") return (await apiClient.post(`/jobs/admin-moderation/${id}/unpublish/`, { moderation_notes: notes || "" })).data;
      if (action === "REOPEN") return (await apiClient.post(`/jobs/admin-moderation/${id}/reopen/`, { moderation_notes: notes || "" })).data;
      return (await apiClient.post(`/jobs/admin-moderation/${id}/moderate/`, { action, status, moderation_notes: notes || "" })).data;
    },
    onSuccess: (_res, vars) => {
      const labelMap: Record<string, string> = {
        APPROVE: "Job approved and is now eligible for publishing.",
        PUBLISH: "Job published and is now live publicly.",
        UNPUBLISH: "Job unpublished and removed from public search.",
        REOPEN: "Job reopened and moved back to Pending Review.",
        CLARIFY: "Clarification requested from the recruiter.",
        REJECT: "Job rejected.",
      };
      setPublishDateTarget(null);
      refreshAdmin(labelMap[vars.action || ""] || "Job moderation status updated.");
    },
    onError: (err: unknown) => {
      const data = (err as { response?: { data?: { message?: string; detail?: string } } })?.response?.data;
      const msg = data?.message || data?.detail || "Could not complete job action. Please refresh and try again.";
      setFeedback(`Error: ${msg}`);
    },
  });

  const duplicateJobAdminMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/jobs/admin-moderation/${id}/duplicate/`),
    onSuccess: () => refreshAdmin("Job duplicated as Draft."),
    onError: () => setFeedback("Error: Failed to duplicate job."),
  });

  const bulkApproveMutation = useMutation({
    mutationFn: async (payload: {
      scope: "all_pending" | "filtered_pending" | "selected";
      job_ids?: string[];
      search?: string;
    }) => {
      return (
        await apiClient.post("/jobs/admin-moderation/bulk-approve/", {
          scope: payload.scope,
          job_ids: payload.job_ids || [],
          search: payload.search || "",
        })
      ).data;
    },
    onSuccess: (res) => {
      setBulkApproveOpen(false);
      if (res.execution_result === "PARTIAL_FAILURE" || res.execution_result === "FAILED") {
        setBulkApproveResult(res);
        refreshAdmin();
      } else if (res.skipped_count > 0) {
        setBulkApproveResult(res);
        refreshAdmin(
          `${res.message} Approved: ${res.approved_count}, Skipped: ${res.skipped_count}.`
        );
      } else {
        setBulkApproveResult(null);
        refreshAdmin(
          res.approved_count > 0
            ? `${res.message} Successfully approved ${res.approved_count} of ${res.total_eligible} eligible job(s).`
            : res.message
        );
      }
    },
    onError: (err: unknown) => {
      setBulkApproveOpen(false);
      const data = (err as { response?: { data?: { message?: string; detail?: string } } })?.response?.data;
      const msg = data?.message || data?.detail || "Bulk approval failed. Please refresh and try again.";
      setFeedback(`Error: ${msg}`);
    },
  });

  const resolveReportMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient.post(`/audit/reported-jobs/${id}/resolve/`, { status: "RESOLVED" }),
    onSuccess: () => refreshAdmin("Report marked as resolved."),
  });

  const addTaxonomyMutation = useMutation({
    mutationFn: () =>
      apiClient.post(`/taxonomy/${taxEndpoint}/`, {
        name: newTaxName.trim(),
        slug: newTaxName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        is_active: true,
      }),
    onSuccess: () => {
      setNewTaxName("");
      setFeedback("Taxonomy item added.");
      queryClient.invalidateQueries({ queryKey: ["taxonomy"] });
    },
  });

  const deleteTaxonomyMutation = useMutation({
    mutationFn: ({ endpoint, id }: { endpoint: string; id: number }) =>
      apiClient.delete(`/taxonomy/${endpoint}/${id}/`),
    onSuccess: () => {
      setFeedback("Taxonomy item deleted.");
      queryClient.invalidateQueries({ queryKey: ["taxonomy"] });
    },
  });

  const createAdminUserMutation = useMutation({
    mutationFn: () => apiClient.post("/auth/admin-users/", newAdminForm),
    onSuccess: () => {
      setNewAdminForm({ full_name: "", email: "", role: "MODERATOR", password: "" });
      refreshAdmin("Administrator account created.");
    },
  });

  const toggleAdminActiveMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/auth/admin-users/${id}/toggle-active/`),
    onSuccess: () => refreshAdmin("Staff status updated."),
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/auth/sessions/${id}/`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["auth", "sessions"] }),
  });

  const logoutAllMutation = useMutation({
    mutationFn: () => apiClient.post("/auth/logout-all/"),
    onSuccess: () => refetchUser(),
  });

  const meta = sectionMeta[section];

  return (
    <AdminLayout
      title={meta.title}
      subtitle={meta.subtitle}
      actions={
        <div className="flex flex-wrap gap-2">
          {section.startsWith("jobs") && canBulkApprove && (
            <Link to="/admin/jobs/create">
              <Button size="sm" className="gap-1.5 rounded-sm bg-[#102B50] text-white hover:bg-[#1a3e70]">
                + Create Job
              </Button>
            </Link>
          )}
          {section === "jobs-pending" && canBulkApprove && (
            <Button
              size="sm"
              variant="primary"
              className="gap-1.5 rounded-sm"
              disabled={
                bulkApproveMutation.isPending ||
                bulkPreviewLoading ||
                eligiblePendingCount === 0
              }
              onClick={() => setBulkApproveOpen(true)}
            >
              {bulkApproveMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              {bulkApproveMutation.isPending
                ? "Approving..."
                : `Approve All (${eligiblePendingCount})`}
            </Button>
          )}
          {section === "employers" && canBulkApprove && (
            <Button
              size="sm"
              variant="primary"
              className="gap-1.5 rounded-sm"
              disabled={
                bulkApproveEmployersMutation.isPending ||
                bulkEmployersPreviewLoading ||
                eligiblePendingEmployersCount === 0
              }
              onClick={() => setBulkEmployersOpen(true)}
            >
              {bulkApproveEmployersMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              {bulkApproveEmployersMutation.isPending
                ? "Approving..."
                : `Approve All (${eligiblePendingEmployersCount})`}
            </Button>
          )}
          <a href="/api/v1/admin/reports/export/?type=jobs">
            <Button variant="outline" size="sm" className="gap-1.5 rounded-sm">
              <Download className="h-3.5 w-3.5" /> Export Jobs
            </Button>
          </a>
          <a href="/api/v1/admin/reports/export/?type=employers">
            <Button variant="outline" size="sm" className="gap-1.5 rounded-sm">
              <Download className="h-3.5 w-3.5" /> Export Employers
            </Button>
          </a>
        </div>
      }
    >
      {feedback && (
        <div className="mb-5 flex items-center justify-between border-l-4 border-[#F5B400] bg-white px-4 py-3 text-xs font-semibold text-[#102B50] shadow-xs">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback("")}
            className="cursor-pointer text-slate-400 hover:text-[#102B50]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Extend Closing Date & Publish Modal */}
      {publishDateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md border-t-4 border-[#F5B400] bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-[#102B50]">Update Closing Date to Publish</h3>
            <p className="mt-2 text-xs text-slate-600">
              <strong>{publishDateTarget.job.title}</strong> has a past closing date (
              <span className="font-semibold text-rose-700">{publishDateTarget.job.closing_date}</span>).
              Set a new future closing date before publishing it publicly.
            </p>
            <div className="mt-4">
              <label htmlFor="new-closing-date" className="mb-1 block text-xs font-semibold text-[#102B50]">
                New Closing Date
              </label>
              <Input
                id="new-closing-date"
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={publishDateTarget.newClosingDate}
                onChange={(e) =>
                  setPublishDateTarget({ ...publishDateTarget, newClosingDate: e.target.value })
                }
                className="h-9 text-xs"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setPublishDateTarget(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={!publishDateTarget.newClosingDate || moderateJobMutation.isPending}
                className="bg-[#102B50] text-white hover:bg-[#F5B400] hover:text-[#061329]"
                onClick={() =>
                  moderateJobMutation.mutate({
                    id: publishDateTarget.job.id,
                    action: "PUBLISH",
                    closing_date: publishDateTarget.newClosingDate,
                  })
                }
              >
                {moderateJobMutation.isPending ? "Publishing..." : "Update Date & Publish"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Approve Confirmation Modal */}
      {bulkApproveOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-approve-title"
        >
          <div className="w-full max-w-lg border-t-4 border-[#2459A6] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="bulk-approve-title" className="text-base font-bold text-[#102B50]">
                  Approve All Pending Jobs?
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  You are about to approve all eligible pending job postings currently awaiting moderation.
                  Once approved, these jobs will become eligible for publication according to the existing
                  job publishing workflow.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close confirmation dialog"
                disabled={bulkApproveMutation.isPending}
                onClick={() => setBulkApproveOpen(false)}
                className="cursor-pointer rounded-sm p-1 text-slate-400 hover:bg-slate-100 hover:text-[#102B50] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-sm border border-[#E5E9F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#334E68]">
              <strong>Scope:</strong>{" "}
              {trimmedSearch
                ? `All pending jobs matching "${trimmedSearch}" across all pages.`
                : "All pending jobs in the moderation queue across all pages."}
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3">
              <div className="rounded-sm border border-[#E5E9F0] p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Total Pending
                </p>
                <p className="mt-1 text-xl font-extrabold text-[#102B50] tabular-nums">
                  {bulkApprovePreview?.total_pending ?? 0}
                </p>
              </div>
              <div className="rounded-sm border border-[#2459A6]/25 bg-[#2459A6]/5 p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#2459A6]">
                  Eligible
                </p>
                <p className="mt-1 text-xl font-extrabold text-[#2459A6] tabular-nums">
                  {bulkApprovePreview?.eligible_count ?? 0}
                </p>
              </div>
              <div className="rounded-sm border border-amber-200 bg-amber-50/70 p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                  Excluded
                </p>
                <p className="mt-1 text-xl font-extrabold text-amber-800 tabular-nums">
                  {bulkApprovePreview?.excluded_count ?? 0}
                </p>
              </div>
            </div>

            {(bulkApprovePreview?.excluded_count ?? 0) > 0 && (
              <div className="mt-3 rounded-sm border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <p className="font-semibold">Excluded jobs will remain untouched:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {bulkApprovePreview?.excluded_reasons.map((item) => (
                    <li key={item.reason}>
                      {item.reason} ({item.count})
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                className="rounded-sm"
                disabled={bulkApproveMutation.isPending}
                onClick={() => setBulkApproveOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                className="gap-1.5 rounded-sm"
                disabled={bulkApproveMutation.isPending || eligiblePendingCount === 0}
                onClick={() =>
                  bulkApproveMutation.mutate({
                    scope: trimmedSearch ? "filtered_pending" : "all_pending",
                    search: trimmedSearch,
                  })
                }
              >
                {bulkApproveMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                {bulkApproveMutation.isPending
                  ? "Approving..."
                  : "Confirm & Approve All"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Approve Result Summary Modal (partial failure / skipped details) */}
      {bulkApproveResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-approve-result-title"
        >
          <div className="w-full max-w-lg border-t-4 border-[#F5B400] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="bulk-approve-result-title" className="text-base font-bold text-[#102B50]">
                  Bulk Approval Summary
                </h3>
                <p className="mt-1 text-xs text-slate-600">{bulkApproveResult.message}</p>
              </div>
              <button
                type="button"
                aria-label="Close summary dialog"
                onClick={() => setBulkApproveResult(null)}
                className="cursor-pointer rounded-sm p-1 text-slate-400 hover:bg-slate-100 hover:text-[#102B50]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2 text-center">
              <div className="rounded-sm border border-[#E5E9F0] p-2.5">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Eligible</p>
                <p className="mt-0.5 text-lg font-extrabold text-[#102B50] tabular-nums">
                  {bulkApproveResult.total_eligible}
                </p>
              </div>
              <div className="rounded-sm border border-emerald-200 bg-emerald-50 p-2.5">
                <p className="text-[10px] font-semibold uppercase text-emerald-800">Approved</p>
                <p className="mt-0.5 text-lg font-extrabold text-emerald-800 tabular-nums">
                  {bulkApproveResult.approved_count}
                </p>
              </div>
              <div className="rounded-sm border border-rose-200 bg-rose-50 p-2.5">
                <p className="text-[10px] font-semibold uppercase text-rose-800">Failed</p>
                <p className="mt-0.5 text-lg font-extrabold text-rose-800 tabular-nums">
                  {bulkApproveResult.failed_count}
                </p>
              </div>
              <div className="rounded-sm border border-amber-200 bg-amber-50 p-2.5">
                <p className="text-[10px] font-semibold uppercase text-amber-800">Skipped</p>
                <p className="mt-0.5 text-lg font-extrabold text-amber-800 tabular-nums">
                  {bulkApproveResult.skipped_count}
                </p>
              </div>
            </div>

            {bulkApproveResult.failed.length > 0 && (
              <div className="mt-4 max-h-40 overflow-y-auto rounded-sm border border-rose-200 bg-rose-50 p-3 text-xs">
                <p className="font-semibold text-rose-900">Failed Jobs</p>
                <ul className="mt-1 space-y-1 text-rose-800">
                  {bulkApproveResult.failed.map((f) => (
                    <li key={f.id}>
                      <strong>{f.title || f.id}:</strong> {f.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {bulkApproveResult.skipped.length > 0 && (
              <div className="mt-3 max-h-40 overflow-y-auto rounded-sm border border-amber-200 bg-amber-50 p-3 text-xs">
                <p className="font-semibold text-amber-900">Skipped Jobs</p>
                <ul className="mt-1 space-y-1 text-amber-800">
                  {bulkApproveResult.skipped.map((s) => (
                    <li key={s.id}>
                      <strong>{s.title || s.id}:</strong> {s.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              {bulkApproveResult.failed.length > 0 && (
                <Button
                  variant="primary"
                  size="sm"
                  className="rounded-sm"
                  disabled={bulkApproveMutation.isPending}
                  onClick={() =>
                    bulkApproveMutation.mutate({
                      scope: "selected",
                      job_ids: bulkApproveResult.failed.map((f) => f.id),
                    })
                  }
                >
                  {bulkApproveMutation.isPending ? "Retrying..." : "Retry Failed Jobs"}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="rounded-sm"
                onClick={() => setBulkApproveResult(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Approve Employers Confirmation Modal */}
      {bulkEmployersOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-employers-title"
        >
          <div className="w-full max-w-lg border-t-4 border-[#2459A6] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="bulk-employers-title" className="text-base font-bold text-[#102B50]">
                  Approve All Pending Institutions?
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  You are about to approve all eligible institutions currently awaiting verification.
                  Please review the number of institutions before proceeding.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close confirmation dialog"
                disabled={bulkApproveEmployersMutation.isPending}
                onClick={() => setBulkEmployersOpen(false)}
                className="cursor-pointer rounded-sm p-1 text-slate-400 hover:bg-slate-100 hover:text-[#102B50] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-sm border border-[#E5E9F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#334E68]">
              <strong>Scope:</strong>{" "}
              {trimmedSearch
                ? `All pending institutions matching "${trimmedSearch}" across all pages.`
                : "All eligible pending institutions across the entire directory."}
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3">
              <div className="rounded-sm border border-[#E5E9F0] p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Total Institutions
                </p>
                <p className="mt-1 text-xl font-extrabold text-[#102B50] tabular-nums">
                  {bulkEmployersPreview?.total_institutions ?? 0}
                </p>
              </div>
              <div className="rounded-sm border border-[#2459A6]/25 bg-[#2459A6]/5 p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#2459A6]">
                  Eligible Pending
                </p>
                <p className="mt-1 text-xl font-extrabold text-[#2459A6] tabular-nums">
                  {bulkEmployersPreview?.eligible_count ?? 0}
                </p>
              </div>
              <div className="rounded-sm border border-amber-200 bg-amber-50/70 p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                  Excluded
                </p>
                <p className="mt-1 text-xl font-extrabold text-amber-800 tabular-nums">
                  {bulkEmployersPreview?.excluded_count ?? 0}
                </p>
              </div>
            </div>

            {(bulkEmployersPreview?.excluded_count ?? 0) > 0 && (
              <div className="mt-3 rounded-sm border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <p className="font-semibold">Excluded institutions will remain untouched:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {bulkEmployersPreview?.excluded_reasons.map((item) => (
                    <li key={item.reason}>
                      {item.reason} ({item.count})
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                className="rounded-sm"
                disabled={bulkApproveEmployersMutation.isPending}
                onClick={() => setBulkEmployersOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                className="gap-1.5 rounded-sm"
                disabled={bulkApproveEmployersMutation.isPending || eligiblePendingEmployersCount === 0}
                onClick={() =>
                  bulkApproveEmployersMutation.mutate({
                    scope: trimmedSearch ? "filtered_pending" : "all_pending",
                    search: trimmedSearch,
                  })
                }
              >
                {bulkApproveEmployersMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                {bulkApproveEmployersMutation.isPending
                  ? "Approving..."
                  : "Confirm & Approve All"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Approve Employers Summary Modal (partial failure / skipped details) */}
      {bulkEmployersResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-employers-result-title"
        >
          <div className="w-full max-w-lg border-t-4 border-[#F5B400] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="bulk-employers-result-title" className="text-base font-bold text-[#102B50]">
                  Bulk Institution Approval Summary
                </h3>
                <p className="mt-1 text-xs text-slate-600">{bulkEmployersResult.message}</p>
              </div>
              <button
                type="button"
                aria-label="Close summary dialog"
                onClick={() => setBulkEmployersResult(null)}
                className="cursor-pointer rounded-sm p-1 text-slate-400 hover:bg-slate-100 hover:text-[#102B50]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2 text-center">
              <div className="rounded-sm border border-[#E5E9F0] p-2.5">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Eligible</p>
                <p className="mt-0.5 text-lg font-extrabold text-[#102B50] tabular-nums">
                  {bulkEmployersResult.total_eligible}
                </p>
              </div>
              <div className="rounded-sm border border-emerald-200 bg-emerald-50 p-2.5">
                <p className="text-[10px] font-semibold uppercase text-emerald-800">Approved</p>
                <p className="mt-0.5 text-lg font-extrabold text-emerald-800 tabular-nums">
                  {bulkEmployersResult.approved_count}
                </p>
              </div>
              <div className="rounded-sm border border-rose-200 bg-rose-50 p-2.5">
                <p className="text-[10px] font-semibold uppercase text-rose-800">Failed</p>
                <p className="mt-0.5 text-lg font-extrabold text-rose-800 tabular-nums">
                  {bulkEmployersResult.failed_count}
                </p>
              </div>
              <div className="rounded-sm border border-amber-200 bg-amber-50 p-2.5">
                <p className="text-[10px] font-semibold uppercase text-amber-800">Skipped</p>
                <p className="mt-0.5 text-lg font-extrabold text-amber-800 tabular-nums">
                  {bulkEmployersResult.skipped_count}
                </p>
              </div>
            </div>

            {bulkEmployersResult.failed.length > 0 && (
              <div className="mt-4 max-h-40 overflow-y-auto rounded-sm border border-rose-200 bg-rose-50 p-3 text-xs">
                <p className="font-semibold text-rose-900">Failed Institutions</p>
                <ul className="mt-1 space-y-1 text-rose-800">
                  {bulkEmployersResult.failed.map((f) => (
                    <li key={f.id}>
                      <strong>{f.name || f.id}:</strong> {f.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {bulkEmployersResult.skipped.length > 0 && (
              <div className="mt-3 max-h-40 overflow-y-auto rounded-sm border border-amber-200 bg-amber-50 p-3 text-xs">
                <p className="font-semibold text-amber-900">Skipped Institutions</p>
                <ul className="mt-1 space-y-1 text-amber-800">
                  {bulkEmployersResult.skipped.map((s) => (
                    <li key={s.id}>
                      <strong>{s.name || s.id}:</strong> {s.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              {bulkEmployersResult.failed.length > 0 && (
                <Button
                  variant="primary"
                  size="sm"
                  className="rounded-sm"
                  disabled={bulkApproveEmployersMutation.isPending}
                  onClick={() =>
                    bulkApproveEmployersMutation.mutate({
                      scope: "selected",
                      employer_ids: bulkEmployersResult.failed.map((f) => f.id),
                    })
                  }
                >
                  {bulkApproveEmployersMutation.isPending ? "Retrying..." : "Retry Failed Institutions"}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="rounded-sm"
                onClick={() => setBulkEmployersResult(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md border-t-4 border-[#F5B400] bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-[#102B50]">Confirm Administrative Action</h3>
            <p className="mt-2 text-sm text-slate-600">{confirmAction.label}</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setConfirmAction(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                className="bg-[#102B50] text-white hover:bg-[#F5B400] hover:text-[#061329]"
                onClick={() => {
                  confirmAction.onConfirm();
                  setConfirmAction(null);
                }}
              >
                Confirm
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* OVERVIEW */}
      {section === "overview" && (
        <div className="space-y-6">
          {overviewLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-24 w-full" />
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Total Candidates", value: overview?.total_candidates ?? 0, sub: `Verified: ${overview?.verified_candidates ?? 0}`, to: "/admin/candidates", icon: Users },
                { label: "Registered Institutions", value: overview?.total_employers ?? 0, sub: "Verified & pending", to: "/admin/employers", icon: Building2 },
                { label: "Pending Employer Verifications", value: overview?.pending_employer_approvals ?? 0, sub: "Requires review", to: "/admin/employers", icon: ClipboardList },
                { label: "Total Jobs", value: overview?.total_jobs ?? 0, sub: `Expired: ${overview?.expired_jobs ?? 0}`, to: "/admin/jobs", icon: Briefcase },
                { label: "Pending Job Approvals", value: overview?.pending_job_approvals ?? 0, sub: "Moderation queue", to: "/admin/jobs/pending", icon: AlertTriangle },
                { label: "Active Published Jobs", value: overview?.active_vacancies ?? 0, sub: "Live in search", to: "/admin/jobs/approved", icon: CheckCircle2 },
                { label: "Total Applications", value: overview?.total_applications ?? 0, sub: "Across all roles", to: "/admin/applications", icon: FileSpreadsheet },
                { label: "New Reports / Flags", value: overview?.reported_jobs ?? 0, sub: `Failed emails: ${overview?.failed_notifications ?? 0}`, to: "/admin/audit-logs", icon: Shield },
              ].map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <Link key={kpi.label} to={kpi.to} className="block">
                    <Card className="h-full rounded-sm border-[#E5E9F0] shadow-none transition-colors hover:border-[#102B50]">
                      <CardContent className="p-5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            {kpi.label}
                          </p>
                          <Icon className="h-4 w-4 text-[#2459A6]" strokeWidth={1.75} />
                        </div>
                        <p className="mt-2 text-3xl font-extrabold text-[#102B50] tabular-nums">
                          {kpi.value}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">{kpi.sub}</p>
                      </CardContent>
                    </Card>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Charts + Pending Actions */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="rounded-sm border-[#E5E9F0] shadow-none">
              <CardHeader>
                <CardTitle className="text-base text-[#102B50]">Active Vacancies by Track</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview?.jobs_by_track || []}>
                    <XAxis dataKey="track" fontSize={12} />
                    <YAxis allowDecimals={false} fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#102B50" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="rounded-sm border-[#E5E9F0] shadow-none">
              <CardHeader>
                <CardTitle className="text-base text-[#102B50]">Application Pipeline Status</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview?.applications_by_status || []}>
                    <XAxis dataKey="status" fontSize={11} />
                    <YAxis allowDecimals={false} fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#C7A35A" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Pending Actions + Recent Activity */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="rounded-sm border-[#E5E9F0] shadow-none">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base text-[#102B50]">Pending Reports &amp; Flags</CardTitle>
                <Link to="/admin/jobs/pending" className="text-xs font-bold text-[#2459A6] hover:underline">
                  Review Jobs →
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {reportedJobs?.results?.length ? (
                  reportedJobs.results.slice(0, 5).map((r) => (
                    <div key={r.id} className="flex items-center justify-between border border-slate-200 p-3 text-xs">
                      <div>
                        <p className="font-bold text-[#102B50]">{r.job_title}</p>
                        <p className="text-slate-500">{r.reason}</p>
                      </div>
                      {r.status === "OPEN" ? (
                        <Button size="sm" variant="outline" onClick={() => resolveReportMutation.mutate(r.id)}>
                          Resolve
                        </Button>
                      ) : (
                        <Badge variant="success">Resolved</Badge>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-slate-500">No open reported vacancies.</p>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-sm border-[#E5E9F0] shadow-none">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base text-[#102B50]">Recent Platform Activity</CardTitle>
                <Link to="/admin/audit-logs" className="text-xs font-bold text-[#2459A6] hover:underline">
                  Full Audit Log →
                </Link>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {auditLogs?.results?.length ? (
                  auditLogs.results.slice(0, 6).map((log) => (
                    <div key={log.id} className="flex items-center justify-between border-b border-slate-100 pb-2 text-xs">
                      <div>
                        <span className="font-bold text-[#102B50]">{log.action}</span>
                        <span className="ml-2 text-slate-500">{log.actor_email || "System"}</span>
                      </div>
                      <span className="text-slate-400 tabular-nums">
                        {new Date(log.created_at).toLocaleString()}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-slate-500">No recent audit events.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* JOB MANAGEMENT & MODERATION */}
      {section.startsWith("jobs") && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardContent className="p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by job title, institution, city..."
                className="max-w-sm"
              />
              <div className="flex flex-wrap gap-2 text-xs">
                {[
                  { label: "All", to: "/admin/jobs" },
                  { label: "Pending", to: "/admin/jobs/pending" },
                  { label: "Approved", to: "/admin/jobs/approved" },
                  { label: "Rejected", to: "/admin/jobs/rejected" },
                  { label: "Expired", to: "/admin/jobs/expired" },
                ].map((tab) => (
                  <Link
                    key={tab.to}
                    to={tab.to}
                    className="border border-slate-200 px-3 py-1.5 font-semibold text-[#102B50] hover:border-[#F5B400]"
                  >
                    {tab.label}
                  </Link>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {jobs?.results?.length ? (
                jobs.results.map((job) => {
                  const allowed = job.allowed_actions || [];
                  const isPublished = job.status === "ACTIVE";
                  const isApproved = job.status === "APPROVED";
                  const isPending = job.status === "PENDING_REVIEW" || job.status === "CLARIFICATION_REQUESTED";
                  const isRejected = job.status === "REJECTED";
                  const isExpired = job.status === "EXPIRED";
                  const isDraft = job.status === "DRAFT";
                  const isBusy = moderateJobMutation.isPending || duplicateJobAdminMutation.isPending;

                  const statusLabel =
                    job.status === "ACTIVE"
                      ? "PUBLISHED"
                      : job.status === "PENDING_REVIEW"
                        ? "PENDING REVIEW"
                        : job.status === "PAUSED"
                          ? "UNPUBLISHED"
                          : job.status.replace(/_/g, " ");

                  const modeLabel =
                    job.publishing_mode === "ADMIN"
                      ? "ShikshaElite Admin"
                      : job.publishing_mode === "ON_BEHALF_OF_RECRUITER"
                        ? "On Behalf of Recruiter"
                        : "Recruiter";

                  return (
                    <div
                      key={job.id}
                      className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 p-4"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-[#102B50]">{job.title}</p>
                          <span className="rounded-sm bg-[#F4F7FA] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#334E68] border border-[#D9E2EC]">
                            {modeLabel}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          <strong>Owner:</strong> {job.organisation_name} • {job.track} • {job.city}, {job.state} •{" "}
                          {job.employment_type}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {job.created_at ? `Created: ${new Date(job.created_at).toLocaleDateString()}` : ""}
                          {job.closing_date ? (
                            <span className={job.is_expired ? " font-semibold text-rose-600" : ""}>
                              {` • Closing: ${job.closing_date}${job.is_expired ? " (Past)" : ""}`}
                            </span>
                          ) : ""}
                          {job.approved_by_name ? ` • Approved by: ${job.approved_by_name}` : ""}
                          {job.published_by_name ? ` • Published by: ${job.published_by_name}` : ""}
                        </p>
                        {isRejected && job.moderation_notes && (
                          <p className="text-xs text-rose-700">
                            <strong>Reason:</strong> {job.moderation_notes}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={
                            isPublished
                              ? "success"
                              : isApproved
                                ? "blue"
                                : isPending
                                  ? "warning"
                                  : isRejected
                                    ? "destructive"
                                    : "secondary"
                          }
                        >
                          {statusLabel}
                        </Badge>

                        {/* PENDING / CLARIFICATION_REQUESTED: Approve | Clarify | Reject */}
                        {isPending && allowed.includes("APPROVE") && (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmAction({
                                label: `Approve "${job.title}"? Approved jobs become eligible for publishing.`,
                                onConfirm: () =>
                                  moderateJobMutation.mutate({ id: job.id, action: "APPROVE" }),
                              })
                            }
                          >
                            Approve
                          </Button>
                        )}
                        {(isPending || isApproved) && allowed.includes("CLARIFY") && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() =>
                              moderateJobMutation.mutate({ id: job.id, action: "CLARIFY", status: "CLARIFICATION_REQUESTED" })
                            }
                          >
                            Clarify
                          </Button>
                        )}
                        {(isPending || isApproved) && allowed.includes("REJECT") && (
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmAction({
                                label: `Reject vacancy "${job.title}"?`,
                                onConfirm: () =>
                                  moderateJobMutation.mutate({ id: job.id, action: "REJECT", status: "REJECTED" }),
                              })
                            }
                          >
                            Reject
                          </Button>
                        )}

                        {/* APPROVED / DRAFT / PAUSED: Publish */}
                        {(isApproved || isDraft || job.status === "PAUSED") && allowed.includes("PUBLISH") && (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={isBusy}
                            onClick={() => {
                              if (job.is_expired) {
                                const defaultFuture = new Date();
                                defaultFuture.setDate(defaultFuture.getDate() + 30);
                                setPublishDateTarget({
                                  job,
                                  newClosingDate: defaultFuture.toISOString().slice(0, 10),
                                });
                              } else {
                                setConfirmAction({
                                  label: `Publish "${job.title}" under ${job.organisation_name}? It will become publicly visible immediately.`,
                                  onConfirm: () =>
                                    moderateJobMutation.mutate({ id: job.id, action: "PUBLISH" }),
                                });
                              }
                            }}
                          >
                            Publish
                          </Button>
                        )}

                        {/* PUBLISHED (ACTIVE): View Public Job | Unpublish | Duplicate */}
                        {isPublished && (
                          <>
                            <Link to={`/jobs/${job.slug}`} target="_blank" rel="noopener noreferrer">
                              <Button size="sm" variant="outline">
                                View Public Job
                              </Button>
                            </Link>
                            {allowed.includes("UNPUBLISH") && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isBusy}
                                onClick={() =>
                                  setConfirmAction({
                                    label: `Unpublish "${job.title}"? It will be removed from public search immediately.`,
                                    onConfirm: () =>
                                      moderateJobMutation.mutate({ id: job.id, action: "UNPUBLISH" }),
                                  })
                                }
                              >
                                Unpublish
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => duplicateJobAdminMutation.mutate(job.id)}
                            >
                              Duplicate
                            </Button>
                          </>
                        )}

                        {/* REJECTED / EXPIRED: Reopen */}
                        {(isRejected || isExpired) && allowed.includes("REOPEN") && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmAction({
                                label: `Reopen "${job.title}" and move it back to Pending Review?`,
                                onConfirm: () =>
                                  moderateJobMutation.mutate({ id: job.id, action: "REOPEN" }),
                              })
                            }
                          >
                            Reopen
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-sm text-slate-500">No jobs found in this queue.</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* EMPLOYERS & INSTITUTIONS */}
      {section === "employers" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardContent className="p-6">
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search institution name, city, or email..."
              className="mb-4 max-w-sm"
            />
            <div className="space-y-3">
              {employers?.results?.length ? (
                employers.results.map((org) => {
                  const isVerified = org.verification_status === "VERIFIED";
                  const isPending = org.verification_status === "PENDING";
                  const isSuspended = org.verification_status === "SUSPENDED";
                  const isNeedsInfo = org.verification_status === "NEEDS_INFO";
                  const isApproving = approvingEmployerIds.has(org.id);
                  const isSuspending = suspendingEmployerIds.has(org.id);

                  return (
                    <div
                      key={org.id}
                      className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 p-4"
                    >
                      <div>
                        <p className="text-sm font-bold text-[#102B50]">{org.name}</p>
                        <p className="text-xs text-slate-500">
                          {org.organisation_type} • {org.city}, {org.state} • {org.official_email}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={
                            isVerified
                              ? "success"
                              : isPending
                                ? "warning"
                                : "secondary"
                          }
                        >
                          {org.verification_status}
                        </Badge>
                        {isVerified ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled
                            className="gap-1 rounded-sm border-emerald-200 bg-emerald-50 text-emerald-700 opacity-100"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approved
                          </Button>
                        ) : isPending || isNeedsInfo ? (
                          <Button
                            size="sm"
                            variant="primary"
                            className="gap-1.5 rounded-sm"
                            disabled={isApproving || isSuspending || bulkApproveEmployersMutation.isPending}
                            onClick={() =>
                              setConfirmAction({
                                label: `Verify and approve "${org.name}"?`,
                                onConfirm: () =>
                                  moderateEmployerMutation.mutate({ id: org.id, status: "VERIFIED" }),
                              })
                            }
                          >
                            {isApproving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            {isApproving ? "Approving..." : "Approve"}
                          </Button>
                        ) : isSuspended ? null : (
                          <Button size="sm" variant="outline" disabled className="rounded-sm">
                            Not Eligible
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="destructive"
                          className="rounded-sm"
                          disabled={isSuspended || isApproving || isSuspending || bulkApproveEmployersMutation.isPending}
                          onClick={() =>
                            setConfirmAction({
                              label: `Suspend "${org.name}"?`,
                              onConfirm: () =>
                                moderateEmployerMutation.mutate({ id: org.id, status: "SUSPENDED" }),
                            })
                          }
                        >
                          {isSuspending ? "Suspending..." : isSuspended ? "Suspended" : "Suspend"}
                        </Button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-sm text-slate-500">No institutions found.</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* CANDIDATES */}
      {section === "candidates" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardContent className="p-6">
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search candidate name, email, city..."
              className="mb-4 max-w-sm"
            />
            <div className="space-y-3">
              {candidates?.results?.length ? (
                candidates.results.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 p-4"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#102B50]">{c.full_name}</p>
                      <p className="text-xs text-slate-500">
                        {c.email} • {c.primary_category} • {c.city || "Location not set"} • Completeness:{" "}
                        {c.completeness_score}%
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={c.is_email_verified ? "success" : "warning"}>
                        {c.is_email_verified ? "Email Verified" : "Unverified"}
                      </Badge>
                      <Link to={`/admin/candidates/${c.id}`}>
                        <Button size="sm" variant="primary" className="gap-1.5 rounded-sm">
                          <UserIcon className="h-3.5 w-3.5" />
                          View Candidate Profile
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">No candidates found.</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* APPLICATIONS */}
      {section === "applications" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardContent className="p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search candidate, job title, or institution..."
                className="max-w-sm"
              />
              <a href="/api/v1/admin/reports/export/?type=applications">
                <Button variant="outline" size="sm" className="gap-1.5">
                  <Download className="h-3.5 w-3.5" /> Export Applications CSV
                </Button>
              </a>
            </div>
            <div className="space-y-3">
              {applications?.results?.length ? (
                applications.results.map((a) => (
                  <Link
                    key={a.id}
                    to={`/admin/applications/${a.id}`}
                    className="group flex flex-wrap items-center justify-between gap-3 border border-slate-200 p-4 transition-colors hover:border-[#071B4D] hover:bg-[#F8FAFC]"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#102B50] group-hover:text-[#2459A6]">
                        {a.candidate_name} → {a.job_title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {a.organisation_name} • Applied {new Date(a.applied_at).toLocaleDateString()}
                        {a.reference_id ? ` • ${a.reference_id}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="hidden text-xs font-semibold text-[#2459A6] group-hover:underline sm:inline">
                        View Details
                      </span>
                      <Badge variant="blue">{a.status}</Badge>
                    </div>
                  </Link>
                ))
              ) : (
                <p className="text-sm text-slate-500">No applications recorded.</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAXONOMY */}
      {section === "taxonomy" && (
        <div className="space-y-6">
          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardContent className="p-6">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#102B50]">
                <FolderPlus className="h-4 w-4 text-[#F5B400]" />
                Add Master Taxonomy Item
              </h3>
              <div className="mt-4 flex flex-wrap gap-3">
                <select
                  value={taxEndpoint}
                  onChange={(e) => setTaxEndpoint(e.target.value)}
                  className="h-10 rounded-sm border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="teaching-categories">Teaching Category</option>
                  <option value="non-teaching-departments">Non-Teaching Department</option>
                  <option value="leadership-categories">Leadership Category</option>
                  <option value="subjects">Subject</option>
                  <option value="boards">Curriculum Board</option>
                  <option value="institution-types">Institution Type</option>
                  <option value="qualifications">Qualification</option>
                </select>
                <Input
                  value={newTaxName}
                  onChange={(e) => setNewTaxName(e.target.value)}
                  placeholder="Item name..."
                  className="max-w-xs"
                />
                <Button
                  className="bg-[#102B50] text-white hover:bg-[#F5B400] hover:text-[#061329]"
                  onClick={() => newTaxName.trim() && addTaxonomyMutation.mutate()}
                >
                  Add Item
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[
              { title: "Teaching Categories", items: taxonomy?.teaching_categories || [], endpoint: "teaching-categories" },
              { title: "Non-Teaching Departments", items: taxonomy?.non_teaching_departments || [], endpoint: "non-teaching-departments" },
              { title: "Leadership Categories", items: taxonomy?.leadership_categories || [], endpoint: "leadership-categories" },
              { title: "Subjects", items: taxonomy?.subjects || [], endpoint: "subjects" },
              { title: "Boards & Curricula", items: taxonomy?.boards || [], endpoint: "boards" },
              { title: "Institution Types", items: taxonomy?.institution_types || [], endpoint: "institution-types" },
            ].map((group) => (
              <Card key={group.title} className="rounded-sm border-[#E5E9F0] shadow-none">
                <CardHeader>
                  <CardTitle className="text-sm text-[#102B50]">{group.title}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {group.items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between border-b border-slate-100 pb-1.5 text-xs">
                      <span className="font-medium text-[#102B50]">{item.name}</span>
                      <button
                        type="button"
                        onClick={() => deleteTaxonomyMutation.mutate({ endpoint: group.endpoint, id: item.id })}
                        className="cursor-pointer text-slate-400 hover:text-red-600"
                        aria-label={`Delete ${item.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* NOTIFICATIONS & TEMPLATES */}
      {section === "notifications" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardHeader>
              <CardTitle className="text-base text-[#102B50]">Notification Templates</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {templates?.results?.length ? (
                templates.results.map((t) => (
                  <div key={t.id} className="flex items-center justify-between border border-slate-200 p-3 text-xs">
                    <div>
                      <p className="font-bold text-[#102B50]">{t.name}</p>
                      <p className="text-slate-500">{t.code} • {t.subject}</p>
                    </div>
                    <Badge variant={t.is_active ? "success" : "secondary"}>
                      {t.is_active ? "Active" : "Disabled"}
                    </Badge>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">No notification templates configured yet.</p>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardHeader>
              <CardTitle className="text-base text-[#102B50]">Delivery Logs</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {deliveryLogs?.results?.length ? (
                deliveryLogs.results.slice(0, 15).map((l) => (
                  <div key={l.id} className="flex items-center justify-between border-b border-slate-100 pb-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#102B50]">{l.recipient_email}</p>
                      <p className="text-slate-500">{l.template_code}</p>
                    </div>
                    <Badge variant={l.status === "SENT" ? "success" : "warning"}>{l.status}</Badge>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">No delivery logs recorded.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* REPORTS */}
      {section === "reports" && (
        <div className="space-y-6">
          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardHeader>
              <CardTitle className="text-base text-[#102B50]">Authorized CSV Exports</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              {[
                { label: "Export Jobs CSV", type: "jobs" },
                { label: "Export Employers CSV", type: "employers" },
                { label: "Export Candidates CSV", type: "candidates" },
                { label: "Export Applications CSV", type: "applications" },
              ].map((exp) => (
                <a key={exp.type} href={`/api/v1/admin/reports/export/?type=${exp.type}`}>
                  <Button variant="outline" className="gap-2 rounded-sm">
                    <Download className="h-4 w-4" />
                    {exp.label}
                  </Button>
                </a>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* AUDIT LOGS */}
      {section === "audit-logs" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardContent className="p-6">
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search actor email, action, or target..."
              className="mb-4 max-w-sm"
            />
            <div className="space-y-2.5">
              {auditLogs?.results?.length ? (
                auditLogs.results.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Activity className="h-3.5 w-3.5 text-[#2459A6]" />
                      <span className="font-bold text-[#102B50]">{log.action}</span>
                      <span className="text-slate-500">
                        by {log.actor_email || "system"} ({log.target_type}:{log.target_id})
                      </span>
                    </div>
                    <span className="text-slate-400 tabular-nums">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">No audit records found.</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ADMIN USERS & ROLES (SUPER_ADMIN) */}
      {section === "users" && (
        <div className="space-y-6">
          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardHeader>
              <CardTitle className="text-base text-[#102B50]">Create Administrator / Staff Account</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Input
                placeholder="Full Name"
                value={newAdminForm.full_name}
                onChange={(e) => setNewAdminForm({ ...newAdminForm, full_name: e.target.value })}
              />
              <Input
                type="email"
                placeholder="Official Email"
                value={newAdminForm.email}
                onChange={(e) => setNewAdminForm({ ...newAdminForm, email: e.target.value })}
              />
              <select
                value={newAdminForm.role}
                onChange={(e) => setNewAdminForm({ ...newAdminForm, role: e.target.value })}
                className="h-10 rounded-sm border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="MODERATOR">MODERATOR</option>
                <option value="ADMIN">ADMIN</option>
                <option value="RECRUITER">RECRUITER</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
              </select>
              <Input
                type="password"
                placeholder="Password (min 8 chars)"
                value={newAdminForm.password}
                onChange={(e) => setNewAdminForm({ ...newAdminForm, password: e.target.value })}
              />
              <Button
                className="bg-[#102B50] text-white hover:bg-[#F5B400] hover:text-[#061329]"
                onClick={() => createAdminUserMutation.mutate()}
              >
                Create User
              </Button>
            </CardContent>
          </Card>

          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardContent className="space-y-3 p-6">
              {adminUsers?.results?.map((u) => (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 p-3.5 text-xs">
                  <div>
                    <p className="font-bold text-[#102B50]">{u.full_name}</p>
                    <p className="text-slate-500">{u.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="blue">{u.role}</Badge>
                    {u.id !== user?.id && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => toggleAdminActiveMutation.mutate(u.id)}
                      >
                        Toggle Active
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* SETTINGS */}
      {section === "settings" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardHeader>
            <CardTitle className="text-base text-[#102B50]">Platform Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {platformSettings?.results?.length ? (
              platformSettings.results.map((s) => (
                <div key={s.id} className="flex items-center justify-between border border-slate-200 p-3 text-xs">
                  <div>
                    <p className="font-bold text-[#102B50]">{s.key}</p>
                    <p className="text-slate-500">{s.description}</p>
                  </div>
                  <code className="bg-slate-100 px-2 py-1 text-[#102B50]">{s.value}</code>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">No custom platform settings configured.</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* SECURITY & SESSIONS */}
      {section === "security" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base text-[#102B50]">Active Administrator Sessions</CardTitle>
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
    </AdminLayout>
  );
}
