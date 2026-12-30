import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface OverviewData {
  total_candidates: number;
  registered_today: number;
  registered_this_week: number;
  registered_this_month: number;
  previous_month_registrations: number;
  month_over_month_growth_pct: number;
  fresher_count: number;
  experienced_count: number;
  verification_pending_count: number;
  verified_count: number;
  shortlisted_count: number;
  interview_scheduled_count: number;
  selected_count: number;
  placed_count: number;
  last_updated: string;
}

interface CandidateRow {
  id: string;
  candidate_code: string;
  full_name: string;
  email: string;
  mobile_number: string;
  candidate_category: string;
  teaching_subjects: string[];
  city: string;
  state: string;
  preferred_locations: string[];
  total_experience_range: string;
  expected_salary_amount: number | null;
  availability_status: string;
  status: string;
  registered_at: string;
}

const PIE_COLORS = ["#1769AA", "#10264D", "#E5AC20", "#64748B"];

const STATUS_BADGE_CLASSES: Record<string, string> = {
  REGISTERED: "bg-blue-50 text-blue-800 border-blue-200",
  VERIFICATION_PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  VERIFIED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  SHORTLISTED: "bg-indigo-50 text-indigo-800 border-indigo-200",
  INTERVIEW_SCHEDULED: "bg-purple-50 text-purple-800 border-purple-200",
  SELECTED: "bg-teal-50 text-teal-800 border-teal-200",
  PLACED: "bg-emerald-100 text-emerald-900 border-emerald-300",
  ON_HOLD: "bg-slate-100 text-slate-700 border-slate-300",
  REJECTED: "bg-rose-50 text-rose-800 border-rose-200",
  NOT_INTERESTED: "bg-zinc-100 text-zinc-700 border-zinc-300",
};

const WORKFLOW_STATUSES = [
  { value: "", label: "All Statuses" },
  { value: "REGISTERED", label: "Registered" },
  { value: "VERIFICATION_PENDING", label: "Verification Pending" },
  { value: "VERIFIED", label: "Verified" },
  { value: "SHORTLISTED", label: "Shortlisted" },
  { value: "INTERVIEW_SCHEDULED", label: "Interview Scheduled" },
  { value: "SELECTED", label: "Selected" },
  { value: "PLACED", label: "Placed" },
  { value: "ON_HOLD", label: "On Hold" },
  { value: "REJECTED", label: "Rejected" },
  { value: "NOT_INTERESTED", label: "Not Interested" },
];

export function TeacherTalentNetworkPanel() {
  const queryClient = useQueryClient();
  const [range, setRange] = useState<"7d" | "30d" | "90d" | "6m" | "12m">("30d");
  const [activeTab, setActiveTab] = useState<"overview" | "directory">("overview");

  // Delete confirmation & toast state
  const [deleteTarget, setDeleteTarget] = useState<CandidateRow | null>(null);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [deleteAllConfirmText, setDeleteAllConfirmText] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
  };

  // Directory filters
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [experienceFilter, setExperienceFilter] = useState("");
  const [preferredCityFilter, setPreferredCityFilter] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const dateParams = new URLSearchParams();
  if (dateFrom) dateParams.set("date_from", dateFrom);
  if (dateTo) dateParams.set("date_to", dateTo);
  const dateQs = dateParams.toString() ? `?${dateParams.toString()}` : "";

  const {
    data: overview,
    refetch: refetchOverview,
    isFetching: overviewFetching,
  } = useQuery<OverviewData>({
    queryKey: ["tn", "overview", dateFrom, dateTo],
    queryFn: async () => (await apiClient.get(`/admin/talent-network/overview/${dateQs}`)).data,
    refetchInterval: 60_000,
  });

  const { data: trends, refetch: refetchTrends } = useQuery<{
    granularity: string;
    results: Array<{ period: string; count: number }>;
  }>({
    queryKey: ["tn", "trends", range, dateFrom, dateTo],
    queryFn: async () => {
      const p = new URLSearchParams({ range });
      if (dateFrom) p.set("date_from", dateFrom);
      if (dateTo) p.set("date_to", dateTo);
      return (await apiClient.get(`/admin/talent-network/registration-trends/?${p.toString()}`)).data;
    },
  });

  const { data: categoryDist } = useQuery<{
    total: number;
    results: Array<{ name: string; key: string; count: number; percentage: number }>;
  }>({
    queryKey: ["tn", "category-dist"],
    queryFn: async () => (await apiClient.get("/admin/talent-network/category-distribution/")).data,
  });

  const { data: statusDist } = useQuery<{
    results: Array<{ key: string; name: string; count: number }>;
  }>({
    queryKey: ["tn", "status-dist"],
    queryFn: async () => (await apiClient.get("/admin/talent-network/status-distribution/")).data,
  });

  const { data: locationDist } = useQuery<{
    note: string;
    results: Array<{ name: string; count: number }>;
  }>({
    queryKey: ["tn", "location-dist"],
    queryFn: async () => (await apiClient.get("/admin/talent-network/location-distribution/")).data,
  });

  const { data: subjectDist } = useQuery<{
    results: Array<{ name: string; count: number }>;
  }>({
    queryKey: ["tn", "subject-dist"],
    queryFn: async () => (await apiClient.get("/admin/talent-network/subject-distribution/")).data,
  });

  const { data: qualDist } = useQuery<{
    results: Array<{ name: string; count: number }>;
  }>({
    queryKey: ["tn", "qual-dist"],
    queryFn: async () => (await apiClient.get("/admin/talent-network/qualification-distribution/")).data,
  });

  const { data: expDist } = useQuery<{
    results: Array<{ name: string; count: number }>;
  }>({
    queryKey: ["tn", "exp-dist"],
    queryFn: async () => (await apiClient.get("/admin/talent-network/experience-distribution/")).data,
  });

  const { data: recentData, refetch: refetchRecent } = useQuery<{ results: CandidateRow[] }>({
    queryKey: ["tn", "recent"],
    queryFn: async () => (await apiClient.get("/admin/talent-network/recent-registrations/?limit=15")).data,
    refetchInterval: 60_000,
  });

  const listParams = new URLSearchParams({ page: String(page), page_size: "20" });
  if (search.trim()) listParams.set("search", search.trim());
  if (categoryFilter) listParams.set("candidate_category", categoryFilter);
  if (statusFilter) listParams.set("status", statusFilter);
  if (experienceFilter) listParams.set("experience_range", experienceFilter);
  if (preferredCityFilter.trim()) listParams.set("preferred_city", preferredCityFilter.trim());
  if (subjectFilter.trim()) listParams.set("subject", subjectFilter.trim());
  if (dateFrom) listParams.set("date_from", dateFrom);
  if (dateTo) listParams.set("date_to", dateTo);

  const {
    data: directoryData,
    refetch: refetchDirectory,
    isLoading: directoryLoading,
  } = useQuery<{
    count: number;
    next: string | null;
    previous: string | null;
    results: CandidateRow[];
  }>({
    queryKey: ["tn", "candidates", listParams.toString()],
    queryFn: async () => (await apiClient.get(`/admin/talent-network/candidates/?${listParams.toString()}`)).data,
  });

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["tn"] });
    refetchOverview();
    refetchTrends();
    refetchRecent();
    refetchDirectory();
  };

  const totalCandidateCount = overview?.total_candidates ?? directoryData?.count ?? 0;

  const deleteSingleMutation = useMutation({
    mutationFn: async (candidate: CandidateRow) => {
      const res = await apiClient.delete(`/admin/talent-network/candidates/${candidate.id}/`);
      return res.data;
    },
    onSuccess: (data, candidate) => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["tn"] });
      showToast(
        "success",
        data?.message || `Deleted candidate ${candidate.full_name} (${candidate.candidate_code}).`
      );
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Failed to delete candidate. Please try again.";
      showToast("error", detail);
    },
  });

  const deleteAllMutation = useMutation({
    mutationFn: async (confirmText: string) => {
      const res = await apiClient.post("/admin/talent-network/candidates/delete-all/", {
        confirmText,
      });
      return res.data as { deletedCount?: number; deleted_count?: number; message?: string };
    },
    onSuccess: (data) => {
      const count = data?.deletedCount ?? data?.deleted_count ?? 0;
      setShowDeleteAllModal(false);
      setDeleteAllConfirmText("");
      setPage(1);
      queryClient.invalidateQueries({ queryKey: ["tn"] });
      showToast("success", data?.message || `Successfully deleted ${count} candidate(s).`);
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Failed to delete all candidates. Please try again.";
      showToast("error", detail);
    },
  });

  const handleExport = async () => {
    const expParams = new URLSearchParams();
    if (categoryFilter) expParams.set("candidate_category", categoryFilter);
    if (statusFilter) expParams.set("status", statusFilter);
    const res = await apiClient.get(`/admin/talent-network/candidates/export/?${expParams.toString()}`, {
      responseType: "blob",
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement("a");
    link.href = url;
    const isXlsx = String(res.headers["content-type"] || "").includes("spreadsheetml");
    link.setAttribute("download", isXlsx ? "shikshaelite-candidates.xlsx" : "shikshaelite-candidates.csv");
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("");
    setStatusFilter("");
    setExperienceFilter("");
    setPreferredCityFilter("");
    setSubjectFilter("");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  const applyDrillDown = (updates: { category?: string; status?: string; city?: string; subject?: string }) => {
    if (updates.category !== undefined) setCategoryFilter(updates.category);
    if (updates.status !== undefined) setStatusFilter(updates.status);
    if (updates.city !== undefined) setPreferredCityFilter(updates.city);
    if (updates.subject !== undefined) setSubjectFilter(updates.subject);
    setPage(1);
    setActiveTab("directory");
  };

  const kpiCards = [
    { label: "Total Registered", value: overview?.total_candidates ?? 0, icon: Users, accent: "border-l-[#10264D]" },
    { label: "New Today", value: overview?.registered_today ?? 0, icon: TrendingUp, accent: "border-l-[#1769AA]" },
    { label: "This Week", value: overview?.registered_this_week ?? 0, icon: TrendingUp, accent: "border-l-[#1769AA]" },
    { label: "This Month", value: overview?.registered_this_month ?? 0, sub: `${overview?.month_over_month_growth_pct ?? 0}% MoM`, icon: TrendingUp, accent: "border-l-[#E5AC20]" },
    { label: "Freshers", value: overview?.fresher_count ?? 0, icon: Users, accent: "border-l-sky-500" },
    { label: "Experienced", value: overview?.experienced_count ?? 0, icon: Users, accent: "border-l-indigo-600" },
    { label: "Verification Pending", value: overview?.verification_pending_count ?? 0, icon: UserCheck, accent: "border-l-amber-500" },
    { label: "Verified", value: overview?.verified_count ?? 0, icon: UserCheck, accent: "border-l-emerald-600" },
  ];

  const renderCandidateTable = (rows: CandidateRow[]) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[920px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
            <th className="px-3 py-2.5">Candidate ID</th>
            <th className="px-3 py-2.5">Name</th>
            <th className="px-3 py-2.5">Category</th>
            <th className="px-3 py-2.5">Contact</th>
            <th className="px-3 py-2.5">Subjects</th>
            <th className="px-3 py-2.5">Current City</th>
            <th className="px-3 py-2.5">Preferred Locations</th>
            <th className="px-3 py-2.5">Registered</th>
            <th className="px-3 py-2.5">Status</th>
            <th className="px-3 py-2.5 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((c) => (
            <tr key={c.id} className="hover:bg-slate-50/80">
              <td className="px-3 py-3 font-mono font-bold text-[#10264D]">{c.candidate_code}</td>
              <td className="px-3 py-3 font-semibold text-[#1C2430]">{c.full_name}</td>
              <td className="px-3 py-3">
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-[#10264D]">
                  {c.candidate_category}
                </span>
              </td>
              <td className="px-3 py-3 text-slate-600">
                <div>{c.email}</div>
                <div className="text-[11px] text-slate-400">{c.mobile_number}</div>
              </td>
              <td className="max-w-[160px] truncate px-3 py-3 text-slate-600">
                {c.teaching_subjects?.slice(0, 2).join(", ") || "—"}
              </td>
              <td className="px-3 py-3 text-slate-600">{c.city || "—"}</td>
              <td className="max-w-[160px] truncate px-3 py-3 text-slate-600">
                {c.preferred_locations?.slice(0, 2).join(", ") || "—"}
              </td>
              <td className="px-3 py-3 text-slate-500">
                {new Date(c.registered_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
              </td>
              <td className="px-3 py-3">
                <span
                  className={`inline-block rounded-sm border px-2 py-0.5 text-[10px] font-bold uppercase ${
                    STATUS_BADGE_CLASSES[c.status] || "bg-slate-100 text-slate-700 border-slate-200"
                  }`}
                >
                  {c.status.replace(/_/g, " ")}
                </span>
              </td>
              <td className="px-3 py-3 text-right">
                <div className="inline-flex items-center justify-end gap-1.5">
                  <Link
                    to={`/admin/candidates/${c.id}`}
                    className="inline-flex items-center gap-1 rounded-sm bg-[#10264D] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1769AA]"
                  >
                    View <ExternalLink className="h-3 w-3" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(c)}
                    disabled={deleteSingleMutation.isPending && deleteTarget?.id === c.id}
                    aria-label={`Delete ${c.full_name}`}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-sm border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition-colors hover:border-rose-600 hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#E5E9F0] bg-white p-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`cursor-pointer rounded-sm px-3.5 py-1.5 text-xs font-bold transition-colors ${
              activeTab === "overview" ? "bg-[#10264D] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Analytics Dashboard
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("directory")}
            className={`cursor-pointer rounded-sm px-3.5 py-1.5 text-xs font-bold transition-colors ${
              activeTab === "directory" ? "bg-[#10264D] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            All Registered Candidates ({directoryData?.count ?? overview?.total_candidates ?? 0})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-slate-500">
            {overview?.last_updated
              ? `Updated ${new Date(overview.last_updated).toLocaleTimeString("en-IN")}`
              : ""}
          </span>
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={overviewFetching} className="h-8 gap-1.5 rounded-sm text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${overviewFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={handleExport} className="h-8 gap-1.5 rounded-sm bg-[#10264D] text-xs text-white hover:bg-[#1769AA]">
            <Download className="h-3.5 w-3.5" />
            Export Excel
          </Button>
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className={`rounded-sm border-[#E5E9F0] border-l-4 shadow-none ${kpi.accent}`}>
              <CardContent className="flex items-start justify-between p-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{kpi.label}</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#10264D]">{kpi.value}</p>
                  {kpi.sub && <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">{kpi.sub}</p>}
                </div>
                <Icon className="h-4 w-4 text-slate-400" />
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Secondary Pipeline Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: "Shortlisted", key: "SHORTLISTED", value: overview?.shortlisted_count ?? 0 },
          { label: "Interview Scheduled", key: "INTERVIEW_SCHEDULED", value: overview?.interview_scheduled_count ?? 0 },
          { label: "Selected", key: "SELECTED", value: overview?.selected_count ?? 0 },
          { label: "Placed", key: "PLACED", value: overview?.placed_count ?? 0 },
        ].map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => applyDrillDown({ status: p.key })}
            className="flex cursor-pointer items-center justify-between rounded-sm border border-[#E5E9F0] bg-white px-4 py-2.5 text-left hover:border-[#1769AA]"
          >
            <span className="text-xs font-semibold text-slate-600">{p.label}</span>
            <span className="text-sm font-extrabold tabular-nums text-[#10264D]">{p.value}</span>
          </button>
        ))}
      </div>

      {activeTab === "overview" && (
        <>
          {/* Trend + Category Row */}
          <div className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
            <Card className="rounded-sm border-[#E5E9F0] shadow-none">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-bold text-[#10264D]">Candidate Registration Trend</CardTitle>
                <div className="flex gap-1">
                  {(["7d", "30d", "90d", "6m", "12m"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRange(r)}
                      className={`cursor-pointer rounded-sm px-2 py-0.5 text-[10px] font-bold uppercase ${
                        range === r ? "bg-[#1769AA] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="h-64">
                {trends?.results?.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trends.results}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="count" stroke="#1769AA" strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    No registrations in selected range.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-sm border-[#E5E9F0] shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-[#10264D]">Fresher vs Experienced</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                {categoryDist?.results?.some((x) => x.count > 0) ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryDist.results}
                        dataKey="count"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={2}
                        onClick={(entry) => entry?.key && applyDrillDown({ category: entry.key })}
                      >
                        {categoryDist.results.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} cursor="pointer" />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    No category data yet.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Status & Locations Row */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="rounded-sm border-[#E5E9F0] shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-[#10264D]">Candidate Status Distribution</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusDist?.results || []} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={125} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar
                      dataKey="count"
                      fill="#10264D"
                      radius={[0, 3, 3, 0]}
                      cursor="pointer"
                      onClick={(d) => d?.key && applyDrillDown({ status: d.key })}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="rounded-sm border-[#E5E9F0] shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-[#10264D]">Top Preferred Job Locations</CardTitle>
                <p className="text-[11px] text-slate-500">
                  {locationDist?.note || "Preference counts across multi-city selections."}
                </p>
              </CardHeader>
              <CardContent className="h-64">
                {locationDist?.results?.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={locationDist.results} layout="vertical" margin={{ left: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar
                        dataKey="count"
                        fill="#1769AA"
                        radius={[0, 3, 3, 0]}
                        cursor="pointer"
                        onClick={(d) => d?.name && applyDrillDown({ city: d.name })}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    No city preference data yet.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Subjects / Qualifications / Experience Row */}
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="rounded-sm border-[#E5E9F0] shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-[#10264D]">Preferred Teaching Subjects</CardTitle>
              </CardHeader>
              <CardContent className="h-56">
                {subjectDist?.results?.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={subjectDist.results.slice(0, 6)} layout="vertical" margin={{ left: 10 }}>
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                      <YAxis type="category" dataKey="name" width={95} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar
                        dataKey="count"
                        fill="#E5AC20"
                        radius={[0, 3, 3, 0]}
                        cursor="pointer"
                        onClick={(d) => d?.name && applyDrillDown({ subject: d.name })}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">No data yet.</div>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-sm border-[#E5E9F0] shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-[#10264D]">Qualification Distribution</CardTitle>
              </CardHeader>
              <CardContent className="h-56">
                {qualDist?.results?.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={qualDist.results.slice(0, 6)}>
                      <XAxis dataKey="name" tick={{ fontSize: 9 }} interval={0} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#1769AA" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">No data yet.</div>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-sm border-[#E5E9F0] shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-[#10264D]">Experience Distribution</CardTitle>
              </CardHeader>
              <CardContent className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={expDist?.results || []}>
                    <XAxis dataKey="name" tick={{ fontSize: 9 }} interval={0} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#10264D" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Recent Registrations */}
          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
              <CardTitle className="text-sm font-bold text-[#10264D]">Recent Registrations</CardTitle>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={totalCandidateCount === 0}
                  onClick={() => {
                    setDeleteAllConfirmText("");
                    setShowDeleteAllModal(true);
                  }}
                  className="h-8 gap-1.5 rounded-sm border-rose-300 bg-rose-50 text-xs font-bold text-rose-700 hover:border-rose-600 hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete All Candidates
                </Button>
                <button
                  type="button"
                  onClick={() => setActiveTab("directory")}
                  className="cursor-pointer text-xs font-bold text-[#1769AA] hover:underline"
                >
                  View All Candidates →
                </button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {recentData?.results?.length ? (
                renderCandidateTable(recentData.results)
              ) : (
                <p className="p-6 text-sm text-slate-500">No candidates registered yet.</p>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {activeTab === "directory" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-[#E5E9F0] pb-3">
            <CardTitle className="text-sm font-bold text-[#10264D]">
              All Registered Candidates ({directoryData?.count ?? totalCandidateCount})
            </CardTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={totalCandidateCount === 0}
              onClick={() => {
                setDeleteAllConfirmText("");
                setShowDeleteAllModal(true);
              }}
              className="h-8 gap-1.5 rounded-sm border-rose-300 bg-rose-50 text-xs font-bold text-rose-700 hover:border-rose-600 hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete All Candidates
            </Button>
          </CardHeader>
          <CardContent className="space-y-4 p-5">
            {/* Multi-filter bar */}
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Candidate ID, name, email, mobile..."
                  className="h-9 pl-8 text-xs"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-sm border border-slate-300 bg-white px-2.5 text-xs"
              >
                <option value="">All Categories</option>
                <option value="FRESHER">Fresher</option>
                <option value="EXPERIENCED">Experienced</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-sm border border-slate-300 bg-white px-2.5 text-xs"
              >
                {WORKFLOW_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>

              <Input
                value={preferredCityFilter}
                onChange={(e) => {
                  setPreferredCityFilter(e.target.value);
                  setPage(1);
                }}
                placeholder="Preferred city (e.g. Bengaluru)"
                className="h-9 text-xs"
              />

              <Input
                value={subjectFilter}
                onChange={(e) => {
                  setSubjectFilter(e.target.value);
                  setPage(1);
                }}
                placeholder="Subject (e.g. Mathematics)"
                className="h-9 text-xs"
              />

              <select
                value={experienceFilter}
                onChange={(e) => {
                  setExperienceFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-sm border border-slate-300 bg-white px-2.5 text-xs"
              >
                <option value="">All Experience Ranges</option>
                <option value="Fresher">Fresher</option>
                <option value="Less than 1 year">Less than 1 year</option>
                <option value="1–2 years">1–2 years</option>
                <option value="3–5 years">3–5 years</option>
                <option value="6–10 years">6–10 years</option>
                <option value="10+ years">10+ years</option>
              </select>

              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="h-9 text-xs"
              />

              <div className="flex gap-2">
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                  className="h-9 flex-1 text-xs"
                />
                <Button variant="outline" size="sm" onClick={clearFilters} className="h-9 gap-1 rounded-sm text-xs">
                  <X className="h-3.5 w-3.5" /> Clear
                </Button>
              </div>
            </div>

            {directoryLoading ? (
              <p className="py-8 text-center text-xs text-slate-500">Loading candidates...</p>
            ) : directoryData?.results?.length ? (
              <>
                {renderCandidateTable(directoryData.results)}
                <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-600">
                  <span>
                    Showing page {page} · {directoryData.count} total matching candidates
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!directoryData.previous}
                      onClick={() => setPage((p) => Math.max(p - 1, 1))}
                      className="h-8 rounded-sm text-xs"
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!directoryData.next}
                      onClick={() => setPage((p) => p + 1)}
                      className="h-8 rounded-sm text-xs"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <p className="py-8 text-center text-sm text-slate-500">
                No candidates match the selected filters.
              </p>
            )}
          </CardContent>
        </Card>
      )}
      {/* Toast notification */}
      {toast && (
        <div
          role={toast.type === "error" ? "alert" : "status"}
          className={`fixed bottom-5 right-5 z-[10000] flex max-w-md items-center gap-2.5 rounded-sm border px-4 py-3 text-xs font-semibold shadow-xl ${
            toast.type === "success"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : "border-rose-300 bg-rose-50 text-rose-900"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="ml-2 cursor-pointer text-current opacity-60 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Single Candidate Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-candidate-title"
        >
          <div className="w-full max-w-md rounded-sm border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                <Trash2 className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 id="delete-candidate-title" className="text-base font-bold text-[#10264D]">
                  Delete Candidate
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Delete{" "}
                  <span className="font-bold text-[#10264D]">{deleteTarget.full_name}</span>
                  {deleteTarget.candidate_code && deleteTarget.candidate_code !== "—" ? (
                    <>
                      {" "}
                      (<span className="font-mono font-semibold">{deleteTarget.candidate_code}</span>)
                    </>
                  ) : null}
                  ? This will permanently remove their profile, documents, and applications.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={deleteSingleMutation.isPending}
                onClick={() => setDeleteTarget(null)}
                className="h-9 rounded-sm text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={deleteSingleMutation.isPending}
                onClick={() => deleteSingleMutation.mutate(deleteTarget)}
                className="h-9 gap-1.5 rounded-sm bg-rose-600 text-xs font-bold text-white hover:bg-rose-700"
              >
                {deleteSingleMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Permanently
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Delete All Candidates Strict Confirmation Modal */}
      {showDeleteAllModal && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-all-candidates-title"
        >
          <div className="w-full max-w-md rounded-sm border border-rose-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 id="delete-all-candidates-title" className="text-base font-bold text-rose-800">
                  Delete All Candidates
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  You are about to permanently delete{" "}
                  <span className="font-extrabold text-rose-700">{totalCandidateCount}</span>{" "}
                  candidate{totalCandidateCount === 1 ? "" : "s"} along with their profiles,
                  uploaded documents, and applications.
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Admin, Super Admin, Employer accounts, and Job listings will NOT be affected.
                </p>
              </div>
            </div>

            <div className="mt-5">
              <label
                htmlFor="delete-all-confirm-input"
                className="block text-xs font-bold text-slate-700"
              >
                Type <span className="font-mono text-rose-700">DELETE ALL</span> to confirm
              </label>
              <Input
                id="delete-all-confirm-input"
                type="text"
                autoComplete="off"
                value={deleteAllConfirmText}
                onChange={(e) => setDeleteAllConfirmText(e.target.value)}
                placeholder="DELETE ALL"
                disabled={deleteAllMutation.isPending}
                className="mt-1.5 h-9 font-mono text-xs"
              />
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={deleteAllMutation.isPending}
                onClick={() => {
                  setShowDeleteAllModal(false);
                  setDeleteAllConfirmText("");
                }}
                className="h-9 rounded-sm text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={
                  deleteAllConfirmText.trim() !== "DELETE ALL" || deleteAllMutation.isPending
                }
                onClick={() => deleteAllMutation.mutate(deleteAllConfirmText.trim())}
                className="h-9 gap-1.5 rounded-sm bg-rose-600 text-xs font-bold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deleteAllMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Deleting All...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete All Candidates
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
