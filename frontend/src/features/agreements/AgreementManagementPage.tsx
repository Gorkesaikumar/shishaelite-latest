import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FilePlus2,
  FileSignature,
  FileText,
  History,
  Search,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import { AdminLayout } from "@/features/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AGREEMENT_STATUS_META,
  AGREEMENT_TYPE_OPTIONS,
  agreementsApi,
  triggerBlobDownload,
  type AgreementListItem,
  type AgreementStatus,
} from "./agreementsApi";

export function AgreementManagementPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [ordering, setOrdering] = useState("-updated_at");
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  const [historyTarget, setHistoryTarget] = useState<AgreementListItem | null>(null);

  const notify = (text: string, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => setToast(null), 4000);
  };

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["agreements", "stats"],
    queryFn: agreementsApi.stats,
  });

  const { data: listData, isLoading: listLoading } = useQuery({
    queryKey: ["agreements", "list", search, statusFilter, typeFilter, dateFrom, dateTo, ordering, page],
    queryFn: () =>
      agreementsApi.list({
        search: search.trim(),
        status: statusFilter,
        agreement_type: typeFilter,
        date_from: dateFrom,
        date_to: dateTo,
        ordering,
        page,
      }),
  });

  const { data: versions } = useQuery({
    queryKey: ["agreements", "versions", historyTarget?.id],
    queryFn: () => agreementsApi.versions(historyTarget!.id),
    enabled: Boolean(historyTarget),
  });

  const { data: auditLogs } = useQuery({
    queryKey: ["agreements", "audit", historyTarget?.id],
    queryFn: () => agreementsApi.auditLogs(historyTarget!.id),
    enabled: Boolean(historyTarget),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["agreements"] });
  };

  const duplicateMutation = useMutation({
    mutationFn: ({ id, asAmendment }: { id: string; asAmendment?: boolean }) =>
      agreementsApi.duplicate(id, asAmendment),
    onSuccess: (created) => {
      refresh();
      notify(`Created draft ${created.agreement_number}.`);
      navigate(`/admin/agreements/${created.id}/edit`);
    },
    onError: () => notify("Failed to duplicate agreement.", true),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: AgreementStatus }) =>
      agreementsApi.updateStatus(id, status),
    onSuccess: (updated) => {
      refresh();
      notify(`Agreement ${updated.agreement_number} marked as ${AGREEMENT_STATUS_META[updated.status].label}.`);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Status transition not allowed.";
      notify(msg, true);
    },
  });

  const handleDownloadPdf = async (item: AgreementListItem, mode: "download" | "preview" = "download") => {
    try {
      const blob = await agreementsApi.downloadPdfBlob(item.id, mode);
      if (mode === "preview") {
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        triggerBlobDownload(blob, `${item.agreement_number.replace(/\//g, "_")}_v${item.version_number}.pdf`);
      }
    } catch {
      notify("Failed to generate PDF.", true);
    }
  };

  const statCards = [
    { label: "Total Agreements", value: stats?.total ?? 0, icon: FileText, color: "text-[#102A43]" },
    { label: "Draft Agreements", value: stats?.draft ?? 0, icon: Edit3, color: "text-slate-600" },
    { label: "Generated Agreements", value: stats?.generated ?? 0, icon: FileCheck2, color: "text-sky-700" },
    { label: "Sent / Awaiting", value: stats?.sent ?? 0, icon: Send, color: "text-indigo-700" },
    { label: "Signed Agreements", value: stats?.signed ?? 0, icon: FileSignature, color: "text-emerald-700" },
    { label: "Expiring (30d)", value: stats?.expiring ?? 0, icon: Clock, color: "text-amber-700" },
  ];

  const rows = listData?.results || [];
  const totalPages = listData ? Math.max(1, Math.ceil(listData.count / 20)) : 1;

  return (
    <AdminLayout
      title="Agreement Management"
      subtitle="Create, customize, manage and download professional business agreements."
      actions={
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/agreements/templates">
            <Button variant="outline" size="sm" className="rounded-sm gap-1.5">
              <FileText className="h-3.5 w-3.5" /> Templates
            </Button>
          </Link>
          <Link to="/admin/agreements/new">
            <Button size="sm" className="rounded-sm gap-1.5 bg-[#102A43] text-white hover:bg-[#334E68]">
              <FilePlus2 className="h-3.5 w-3.5" /> + Create New Agreement
            </Button>
          </Link>
        </div>
      }
    >
      {toast && (
        <div
          className={`mb-4 flex items-center justify-between border-l-4 px-4 py-2.5 text-xs font-semibold shadow-xs ${
            toast.isError
              ? "border-rose-600 bg-rose-50 text-rose-800"
              : "border-[#D6A84F] bg-white text-[#102A43]"
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPI Stat Cards */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {statsLoading
          ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)
          : statCards.map((s) => {
              const Icon = s.icon;
              return (
                <Card key={s.label} className="rounded-sm border-[#D9E2EC] shadow-none">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        {s.label}
                      </span>
                      <Icon className={`h-4 w-4 shrink-0 ${s.color}`} strokeWidth={1.75} />
                    </div>
                    <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#102A43]">{s.value}</p>
                  </CardContent>
                </Card>
              );
            })}
      </div>

      {/* Filters Toolbar */}
      <Card className="mb-5 rounded-sm border-[#D9E2EC] shadow-none">
        <CardContent className="p-4">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search agreement no., title, or client..."
                className="h-9 rounded-sm pl-8 text-xs"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by agreement type"
              className="h-9 rounded-sm border border-[#D9E2EC] bg-white px-2.5 text-xs text-[#243B53]"
            >
              <option value="ALL">All Types</option>
              {AGREEMENT_TYPE_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by status"
              className="h-9 rounded-sm border border-[#D9E2EC] bg-white px-2.5 text-xs text-[#243B53]"
            >
              <option value="ALL">All Statuses</option>
              {Object.entries(AGREEMENT_STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>

            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label="Effective date from"
              className="h-9 rounded-sm text-xs"
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              aria-label="Effective date to"
              className="h-9 rounded-sm text-xs"
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              {listData ? `${listData.count} agreement${listData.count === 1 ? "" : "s"} found` : "Loading..."}
            </span>
            <div className="flex items-center gap-2">
              <label htmlFor="agr-sort">Sort by:</label>
              <select
                id="agr-sort"
                value={ordering}
                onChange={(e) => setOrdering(e.target.value)}
                className="h-7 rounded-sm border border-[#D9E2EC] bg-white px-2 text-xs text-[#102A43]"
              >
                <option value="-updated_at">Last Updated (Newest)</option>
                <option value="updated_at">Last Updated (Oldest)</option>
                <option value="-effective_date">Effective Date (Newest)</option>
                <option value="expiry_date">Expiry Date (Soonest)</option>
                <option value="agreement_number">Agreement Number</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Agreements Table */}
      <Card className="rounded-sm border-[#D9E2EC] shadow-none">
        <CardContent className="p-0">
          {listLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <FileText className="h-10 w-10 text-slate-300" />
              <h3 className="mt-3 text-sm font-bold text-[#102A43]">No agreements found</h3>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Create your first Service Level Agreement or MOU using the ShikshaElite default template.
              </p>
              <Link to="/admin/agreements/new" className="mt-4">
                <Button size="sm" className="rounded-sm bg-[#102A43] text-white hover:bg-[#334E68]">
                  + Create New Agreement
                </Button>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1020px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D9E2EC] bg-[#F4F7FA] text-[11px] font-bold uppercase tracking-wide text-[#334E68]">
                    <th className="px-4 py-3">Agreement No.</th>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Party A</th>
                    <th className="px-4 py-3">Party B</th>
                    <th className="px-4 py-3">Effective</th>
                    <th className="px-4 py-3">Expiry</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Updated</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E9F0]">
                  {rows.map((item) => {
                    const meta = AGREEMENT_STATUS_META[item.status] || AGREEMENT_STATUS_META.DRAFT;
                    return (
                      <tr key={item.id} className="transition-colors hover:bg-[#FAFBFD]">
                        <td className="px-4 py-3 font-mono text-[11px] font-bold text-[#102A43]">
                          {item.agreement_number}
                          <span className="ml-1.5 rounded bg-slate-100 px-1 py-0.5 text-[10px] font-sans font-semibold text-slate-600">
                            v{item.version_number}
                          </span>
                        </td>
                        <td className="max-w-[200px] truncate px-4 py-3 font-semibold text-[#243B53]" title={item.title}>
                          {item.title}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{item.agreement_type.replace(/_/g, " ")}</td>
                        <td className="px-4 py-3 text-slate-700">{item.party_a_name || "—"}</td>
                        <td className="px-4 py-3 font-medium text-[#102A43]">{item.party_b_name || "—"}</td>
                        <td className="px-4 py-3 tabular-nums text-slate-600">{item.effective_date || "—"}</td>
                        <td className="px-4 py-3 tabular-nums text-slate-600">{item.expiry_date || "—"}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center rounded-sm border px-2 py-0.5 text-[10px] font-bold uppercase ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-500">
                          {new Date(item.updated_at).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            {!item.is_locked && item.status === "DRAFT" ? (
                              <Link
                                to={`/admin/agreements/${item.id}/edit`}
                                title="Edit Draft"
                                aria-label={`Edit ${item.agreement_number}`}
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-slate-200 text-[#102A43] hover:bg-slate-100"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </Link>
                            ) : (
                              <Link
                                to={`/admin/agreements/${item.id}/edit`}
                                title="View Agreement"
                                aria-label={`View ${item.agreement_number}`}
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-slate-200 text-[#102A43] hover:bg-slate-100"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Link>
                            )}
                            <button
                              type="button"
                              title="Preview PDF"
                              aria-label={`Preview PDF for ${item.agreement_number}`}
                              onClick={() => handleDownloadPdf(item, "preview")}
                              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-[#102A43]"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Download PDF"
                              aria-label={`Download PDF for ${item.agreement_number}`}
                              onClick={() => handleDownloadPdf(item, "download")}
                              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-slate-200 text-[#102A43] hover:bg-slate-100"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Duplicate as Draft"
                              aria-label={`Duplicate ${item.agreement_number}`}
                              onClick={() => duplicateMutation.mutate({ id: item.id, asAmendment: false })}
                              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-slate-200 text-slate-600 hover:bg-slate-100"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Version History & Audit Log"
                              aria-label={`History for ${item.agreement_number}`}
                              onClick={() => setHistoryTarget(item)}
                              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-slate-200 text-slate-600 hover:bg-slate-100"
                            >
                              <History className="h-3.5 w-3.5" />
                            </button>
                            {item.status === "GENERATED" && (
                              <button
                                type="button"
                                title="Mark as Sent"
                                aria-label={`Mark ${item.agreement_number} as sent`}
                                onClick={() => statusMutation.mutate({ id: item.id, status: "SENT" })}
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                              >
                                <Send className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {["SENT", "VIEWED", "AWAITING_SIGNATURE", "PARTIALLY_SIGNED"].includes(item.status) && (
                              <button
                                type="button"
                                title="Mark as Signed"
                                aria-label={`Mark ${item.agreement_number} as signed`}
                                onClick={() => statusMutation.mutate({ id: item.id, status: "SIGNED" })}
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {item.status !== "ARCHIVED" && (
                              <button
                                type="button"
                                title="Archive"
                                aria-label={`Archive ${item.agreement_number}`}
                                onClick={() => statusMutation.mutate({ id: item.id, status: "ARCHIVED" })}
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-slate-200 text-slate-500 hover:bg-slate-100"
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[#E5E9F0] px-4 py-3 text-xs">
              <span className="text-slate-500">
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Version History & Audit Drawer Modal */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-sm border-t-4 border-[#102A43] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#E5E9F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#102A43]">
                  History &amp; Audit Trail — {historyTarget.agreement_number}
                </h3>
                <p className="text-xs text-slate-500">{historyTarget.title}</p>
              </div>
              <button
                type="button"
                aria-label="Close history modal"
                onClick={() => setHistoryTarget(null)}
                className="cursor-pointer rounded-sm p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#334E68]">
                Issued Versions
              </h4>
              {versions?.length ? (
                <div className="space-y-2">
                  {versions.map((v) => (
                    <div key={v.id} className="flex items-center justify-between rounded-sm border border-[#D9E2EC] bg-[#F4F7FA] px-3 py-2 text-xs">
                      <div>
                        <span className="font-bold text-[#102A43]">Version {v.version_number}</span>
                        <span className="ml-2 text-slate-600">{v.change_summary}</span>
                        <p className="text-[10px] text-slate-500">
                          {new Date(v.created_at).toLocaleString()} {v.created_by_email ? `• ${v.created_by_email}` : ""}
                        </p>
                      </div>
                      {v.has_pdf && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={async () => {
                            const blob = await agreementsApi.downloadVersionPdfBlob(historyTarget.id, v.id);
                            triggerBlobDownload(blob, `${historyTarget.agreement_number.replace(/\//g, "_")}_v${v.version_number}.pdf`);
                          }}
                        >
                          <Download className="mr-1 h-3 w-3" /> PDF
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No generated versions yet.</p>
              )}
            </div>

            <div className="mt-5">
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#334E68]">
                Audit Trail
              </h4>
              {auditLogs?.length ? (
                <div className="space-y-1.5">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="flex items-center justify-between border-b border-slate-100 py-1.5 text-xs">
                      <div>
                        <span className="font-semibold text-[#102A43]">{log.action.replace(/_/g, " ")}</span>
                        <span className="ml-2 text-slate-500">{log.actor_email || "System"}</span>
                      </div>
                      <span className="tabular-nums text-[10px] text-slate-400">
                        {new Date(log.created_at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No audit entries recorded.</p>
              )}
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[#E5E9F0] pt-3">
              <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <ShieldAlert className="h-3.5 w-3.5 text-[#D6A84F]" />
                Issued and signed versions are immutable.
              </p>
              <Button size="sm" variant="outline" onClick={() => setHistoryTarget(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
