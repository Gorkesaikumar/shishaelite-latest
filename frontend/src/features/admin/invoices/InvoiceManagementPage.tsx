import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  FilePlus2,
  FileText,
  IndianRupee,
  Printer,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { AdminLayout } from "@/features/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { billingApi } from "./api";
import { calculateLiveTotals, formatINR } from "./calculations";
import { InvoicePreview } from "./InvoicePreview";
import type {
  InvoiceDocument,
  InvoiceDocumentSummary,
  InvoiceStatus,
  PaymentMethod,
} from "./types";

const STATUS_BADGE: Record<
  InvoiceStatus,
  { label: string; className: string }
> = {
  DRAFT: { label: "Draft", className: "bg-slate-100 text-slate-700 border-slate-200" },
  GENERATED: { label: "Generated", className: "bg-blue-50 text-[#102A43] border-blue-200" },
  SENT: { label: "Sent", className: "bg-indigo-50 text-indigo-800 border-indigo-200" },
  PARTIALLY_PAID: { label: "Partially Paid", className: "bg-amber-50 text-amber-800 border-amber-200" },
  PAID: { label: "Paid", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  OVERDUE: { label: "Overdue", className: "bg-red-50 text-red-700 border-red-200" },
  CANCELLED: { label: "Cancelled", className: "bg-slate-200 text-slate-600 border-slate-300" },
};

export function InvoiceManagementPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [ordering, setOrdering] = useState("-invoice_date");
  const [page, setPage] = useState(1);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [viewInvoice, setViewInvoice] = useState<InvoiceDocument | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<InvoiceDocumentSummary | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    payment_date: new Date().toISOString().slice(0, 10),
    payment_method: "BANK_TRANSFER" as PaymentMethod,
    reference_number: "",
    notes: "",
  });
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    requireReason?: boolean;
    onConfirm: (reason: string) => void;
  } | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["billing", "stats"],
    queryFn: billingApi.getStats,
  });

  const {
    data: invoicesPage,
    isLoading: listLoading,
    isError: listError,
    refetch,
  } = useQuery({
    queryKey: ["billing", "invoices", search, statusFilter, dateFrom, dateTo, ordering, page],
    queryFn: () =>
      billingApi.listInvoices({
        search: search.trim() || undefined,
        status: statusFilter,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        ordering,
        page,
        page_size: 15,
      }),
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ["billing", "stats"] });
    queryClient.invalidateQueries({ queryKey: ["billing", "invoices"] });
  };

  const notify = (type: "ok" | "err", text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4500);
  };

  const duplicateMut = useMutation({
    mutationFn: billingApi.duplicateInvoice,
    onSuccess: (cloned) => {
      refreshAll();
      notify("ok", `Duplicated as draft ${cloned.invoice_number}.`);
    },
    onError: () => notify("err", "Could not duplicate invoice."),
  });

  const deleteMut = useMutation({
    mutationFn: billingApi.deleteInvoice,
    onSuccess: () => {
      refreshAll();
      setConfirmDialog(null);
      notify("ok", "Draft invoice deleted.");
    },
    onError: () => notify("err", "Only draft invoices can be deleted."),
  });

  const cancelMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      billingApi.cancelInvoice(id, reason),
    onSuccess: (inv) => {
      refreshAll();
      setConfirmDialog(null);
      setCancelReason("");
      if (viewInvoice?.id === inv.id) setViewInvoice(inv);
      notify("ok", `Invoice ${inv.invoice_number} cancelled.`);
    },
    onError: () => notify("err", "Could not cancel invoice."),
  });

  const markPaidMut = useMutation({
    mutationFn: (id: string) => billingApi.markPaid(id),
    onSuccess: (inv) => {
      refreshAll();
      if (viewInvoice?.id === inv.id) setViewInvoice(inv);
      notify("ok", `Invoice ${inv.invoice_number} marked as Paid.`);
    },
    onError: () => notify("err", "Could not mark invoice as paid."),
  });

  const recordPaymentMut = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: typeof paymentForm }) =>
      billingApi.recordPayment(id, payload),
    onSuccess: (inv) => {
      refreshAll();
      setPaymentTarget(null);
      if (viewInvoice?.id === inv.id) setViewInvoice(inv);
      notify("ok", `Payment recorded on ${inv.invoice_number}.`);
    },
    onError: () => notify("err", "Please enter a valid payment amount."),
  });

  const handleOpenView = async (id: string) => {
    try {
      const inv = await billingApi.getInvoice(id);
      setViewInvoice(inv);
    } catch {
      notify("err", "Unable to load invoice details.");
    }
  };

  const handleDownloadPdf = async (inv: InvoiceDocumentSummary | InvoiceDocument) => {
    try {
      await billingApi.downloadPdf(inv.id, inv.invoice_number);
    } catch {
      notify("err", "Failed to download PDF.");
    }
  };

  const rows = invoicesPage?.results || [];
  const totalCount = invoicesPage?.count || 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / 15));

  return (
    <AdminLayout
      title="Invoice Management"
      subtitle="Create, manage, preview, download and track professional invoices."
      actions={
        <Link to="/admin/invoices/new">
          <Button className="cursor-pointer bg-[#102A43] text-white hover:bg-[#1a3d5e]">
            <FilePlus2 className="mr-2 h-4 w-4" aria-hidden="true" />
            Create New Invoice
          </Button>
        </Link>
      }
    >
      {/* Inline Feedback Toast */}
      {feedback && (
        <div
          role="status"
          className={`mb-5 flex items-center justify-between rounded-sm border px-4 py-2.5 text-sm font-medium ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer p-1 opacity-70 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Statistics */}
      <div className="mb-6 grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Total Invoices", value: stats?.total_invoices ?? 0, icon: FileText, accent: "border-t-[#102A43]" },
          { label: "Drafts", value: stats?.draft_invoices ?? 0, icon: Edit3, accent: "border-t-slate-400" },
          { label: "Generated", value: stats?.generated_invoices ?? 0, icon: CheckCircle2, accent: "border-t-blue-600" },
          { label: "Paid Invoices", value: stats?.paid_invoices ?? 0, icon: Wallet, accent: "border-t-emerald-600" },
          { label: "Pending", value: stats?.pending_invoices ?? 0, icon: AlertCircle, accent: "border-t-[#D6A84F]" },
          {
            label: "Total Invoiced",
            value: `₹ ${formatINR(stats?.total_invoiced_amount ?? "0")}`,
            icon: IndianRupee,
            accent: "border-t-[#102A43]",
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className={`rounded-sm border-[#E2E8F0] border-t-2 ${kpi.accent} bg-white shadow-none`}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {kpi.label}
                  </span>
                  <Icon className="h-4 w-4 text-[#334E68]" aria-hidden="true" />
                </div>
                {statsLoading ? (
                  <Skeleton className="mt-2 h-7 w-20" />
                ) : (
                  <p className="mt-1.5 truncate text-lg font-extrabold tabular-nums text-[#102A43]">
                    {kpi.value}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Filters Toolbar */}
      <Card className="mb-5 rounded-sm border-[#E2E8F0] bg-white shadow-none">
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label htmlFor="inv-search" className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input
                id="inv-search"
                placeholder="Invoice number, client name, or organisation..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:w-auto">
            <div>
              <label htmlFor="inv-status" className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Status
              </label>
              <select
                id="inv-status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 text-sm text-[#102A43] focus:border-[#102A43] focus:outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="GENERATED">Generated</option>
                <option value="SENT">Sent</option>
                <option value="PARTIALLY_PAID">Partially Paid</option>
                <option value="PAID">Paid</option>
                <option value="OVERDUE">Overdue</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>

            <div>
              <label htmlFor="inv-from" className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                From Date
              </label>
              <Input
                id="inv-from"
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div>
              <label htmlFor="inv-to" className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                To Date
              </label>
              <Input
                id="inv-to"
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div>
              <label htmlFor="inv-sort" className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Sort By
              </label>
              <select
                id="inv-sort"
                value={ordering}
                onChange={(e) => setOrdering(e.target.value)}
                className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 text-sm text-[#102A43] focus:border-[#102A43] focus:outline-none"
              >
                <option value="-invoice_date">Newest Date</option>
                <option value="invoice_date">Oldest Date</option>
                <option value="-grand_total">Highest Amount</option>
                <option value="grand_total">Lowest Amount</option>
                <option value="invoice_number">Invoice No. (A-Z)</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Invoices Table */}
      <Card className="overflow-hidden rounded-sm border-[#E2E8F0] bg-white shadow-none">
        {listLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        ) : listError ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <AlertCircle className="mb-2 h-8 w-8 text-red-500" aria-hidden="true" />
            <p className="font-semibold text-[#102A43]">Failed to load invoices</p>
            <p className="mt-1 text-sm text-slate-500">Please check your connection and try again.</p>
            <Button variant="outline" className="mt-4 cursor-pointer" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-sm bg-[#F4F7FA] text-[#102A43]">
              <FileText className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="text-base font-bold text-[#102A43]">No invoices found</p>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {search || statusFilter !== "ALL" || dateFrom || dateTo
                ? "Try clearing your search or date filters."
                : "Create your first professional ERP invoice with live preview and instant PDF generation."}
            </p>
            <Link to="/admin/invoices/new" className="mt-4">
              <Button className="cursor-pointer bg-[#102A43] text-white hover:bg-[#1a3d5e]">
                <FilePlus2 className="mr-2 h-4 w-4" aria-hidden="true" />
                Create New Invoice
              </Button>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F4F7FA] text-[11px] font-bold uppercase tracking-wider text-[#334E68]">
                  <th className="px-4 py-3">Invoice No.</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Client Name</th>
                  <th className="px-3 py-3">Organisation</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                  <th className="px-3 py-3 text-right">Tax</th>
                  <th className="px-3 py-3 text-right">Total Payable</th>
                  <th className="px-3 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {rows.map((inv) => {
                  const badge = STATUS_BADGE[inv.status] || STATUS_BADGE.DRAFT;
                  return (
                    <tr key={inv.id} className="transition-colors hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3 font-bold tabular-nums text-[#102A43]">
                        <button
                          type="button"
                          onClick={() => handleOpenView(inv.id)}
                          className="cursor-pointer hover:underline"
                        >
                          {inv.invoice_number}
                        </button>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-slate-600">
                        {inv.invoice_date}
                      </td>
                      <td className="px-3 py-3 text-[#243B53]">{inv.client_name || "—"}</td>
                      <td className="px-3 py-3 font-medium text-[#102A43]">
                        {inv.client_organisation || "—"}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                        ₹ {formatINR(inv.subtotal, inv.currency)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-600">
                        ₹ {formatINR(inv.total_tax, inv.currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-bold tabular-nums text-[#102A43]">
                        ₹ {formatINR(inv.grand_total, inv.currency)}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className={`inline-flex items-center rounded-sm border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenView(inv.id)}
                            title="View Invoice"
                            aria-label={`View ${inv.invoice_number}`}
                            className="cursor-pointer rounded-sm p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#102A43]"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {inv.status === "DRAFT" && !inv.is_locked && (
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/invoices/${inv.id}/edit`)}
                              title="Edit Draft"
                              aria-label={`Edit ${inv.invoice_number}`}
                              className="cursor-pointer rounded-sm p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#102A43]"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(inv)}
                            title="Download PDF"
                            aria-label={`Download PDF for ${inv.invoice_number}`}
                            className="cursor-pointer rounded-sm p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#102A43]"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateMut.mutate(inv.id)}
                            title="Duplicate"
                            aria-label={`Duplicate ${inv.invoice_number}`}
                            className="cursor-pointer rounded-sm p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#102A43]"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          {["GENERATED", "SENT", "PARTIALLY_PAID", "OVERDUE"].includes(inv.status) && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentTarget(inv);
                                setPaymentForm({
                                  amount: inv.balance_due,
                                  payment_date: new Date().toISOString().slice(0, 10),
                                  payment_method: "BANK_TRANSFER",
                                  reference_number: "",
                                  notes: "",
                                });
                              }}
                              title="Record Payment / Mark Paid"
                              aria-label={`Record payment for ${inv.invoice_number}`}
                              className="cursor-pointer rounded-sm p-1.5 text-emerald-700 hover:bg-emerald-50"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </button>
                          )}
                          {inv.status === "DRAFT" && !inv.is_locked ? (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDialog({
                                  title: "Delete Draft Invoice",
                                  message: `Are you sure you want to permanently delete draft ${inv.invoice_number}?`,
                                  confirmLabel: "Delete Draft",
                                  onConfirm: () => deleteMut.mutate(inv.id),
                                })
                              }
                              title="Delete Draft"
                              aria-label={`Delete ${inv.invoice_number}`}
                              className="cursor-pointer rounded-sm p-1.5 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : inv.status !== "CANCELLED" ? (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDialog({
                                  title: "Cancel Invoice",
                                  message: `Cancel issued invoice ${inv.invoice_number}? Financial records are preserved for audit compliance.`,
                                  confirmLabel: "Cancel Invoice",
                                  requireReason: true,
                                  onConfirm: (reason) => cancelMut.mutate({ id: inv.id, reason }),
                                })
                              }
                              title="Cancel Invoice"
                              aria-label={`Cancel ${inv.invoice_number}`}
                              className="cursor-pointer rounded-sm p-1.5 text-amber-700 hover:bg-amber-50"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          ) : null}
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
          <div className="flex items-center justify-between border-t border-[#E2E8F0] px-4 py-3 text-xs text-slate-600">
            <span>
              Showing page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalCount} total)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="cursor-pointer"
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="cursor-pointer"
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Full-Screen Invoice Preview Modal */}
      {viewInvoice && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-slate-900/75 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Invoice ${viewInvoice.invoice_number}`}
        >
          <div className="mx-auto mb-3 flex w-full max-w-[920px] flex-wrap items-center justify-between gap-2 rounded-sm bg-white px-4 py-2.5 shadow">
            <div>
              <p className="text-sm font-bold text-[#102A43]">{viewInvoice.invoice_number}</p>
              <p className="text-xs text-slate-500">
                Status: {STATUS_BADGE[viewInvoice.status]?.label} &bull; Balance Due: ₹{" "}
                {formatINR(viewInvoice.balance_due, viewInvoice.currency)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                className="cursor-pointer"
              >
                <Printer className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Print
              </Button>
              <Button
                size="sm"
                onClick={() => handleDownloadPdf(viewInvoice)}
                className="cursor-pointer bg-[#102A43] text-white hover:bg-[#1a3d5e]"
              >
                <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Download PDF
              </Button>
              {viewInvoice.status !== "PAID" && viewInvoice.status !== "CANCELLED" && viewInvoice.status !== "DRAFT" && (
                <Button
                  size="sm"
                  onClick={() => markPaidMut.mutate(viewInvoice.id)}
                  className="cursor-pointer bg-emerald-700 text-white hover:bg-emerald-800"
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Mark Paid
                </Button>
              )}
              <button
                type="button"
                onClick={() => setViewInvoice(null)}
                aria-label="Close preview"
                className="cursor-pointer rounded-sm border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto pb-8">
            <InvoicePreview
              invoiceNumber={viewInvoice.invoice_number}
              invoiceDate={viewInvoice.invoice_date}
              dueDate={viewInvoice.due_date}
              invoiceType={viewInvoice.invoice_type}
              placeOfSupply={viewInvoice.place_of_supply}
              placeOfSupplyStateCode={viewInvoice.place_of_supply_state_code}
              currency={viewInvoice.currency}
              reverseCharge={viewInvoice.reverse_charge}
              referenceNumber={viewInvoice.reference_number}
              supplier={viewInvoice.supplier_snapshot || {}}
              client={viewInvoice.client_snapshot || {}}
              bank={viewInvoice.bank_snapshot || {}}
              logoUrl={viewInvoice.supplier_logo_url}
              items={viewInvoice.items}
              totals={calculateLiveTotals({
                items: viewInvoice.items,
                tax_treatment: viewInvoice.tax_treatment,
                supply_type: viewInvoice.supply_type,
                invoice_discount_type: viewInvoice.invoice_discount_type,
                invoice_discount_value: viewInvoice.invoice_discount_value,
                other_charges: viewInvoice.other_charges,
                apply_round_off: viewInvoice.apply_round_off,
                currency: viewInvoice.currency,
                amount_paid: viewInvoice.amount_paid,
                consultancy_enabled: viewInvoice.consultancy_enabled,
                consultancy_method: viewInvoice.consultancy_method,
                standard_salary_total: viewInvoice.standard_salary_total,
                consultancy_fee_value: viewInvoice.consultancy_fee_value,
                consultancy_percentage: viewInvoice.consultancy_percentage,
                consultancy_applicable_days: viewInvoice.consultancy_applicable_days,
                consultancy_billing_period_days: viewInvoice.consultancy_billing_period_days,
                consultancy_other_charges: viewInvoice.consultancy_other_charges,
                consultancy_include_in_total: viewInvoice.consultancy_include_in_total,
              })}
              taxTreatment={viewInvoice.tax_treatment}
              supplyType={viewInvoice.supply_type}
              otherChargesLabel={viewInvoice.other_charges_label}
              consultancyEnabled={viewInvoice.consultancy_enabled}
              consultancyLabel={viewInvoice.consultancy_label}
              consultancyMethod={viewInvoice.consultancy_method}
              consultancyBillingPeriodLabel={viewInvoice.consultancy_billing_period_label}
              consultancyApplicableDays={viewInvoice.consultancy_applicable_days}
              consultancyBillingPeriodDays={viewInvoice.consultancy_billing_period_days}
              consultancyIncludeInTotal={viewInvoice.consultancy_include_in_total}
              declaration={viewInvoice.declaration}
              notes={viewInvoice.notes}
              termsAndConditions={viewInvoice.terms_and_conditions}
              status={viewInvoice.status}
            />
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {paymentTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Record Payment"
        >
          <div className="w-full max-w-md rounded-sm bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-[#102A43]">Record Payment</h3>
                <p className="text-xs text-slate-500">
                  {paymentTarget.invoice_number} &bull; Balance Due: ₹{" "}
                  {formatINR(paymentTarget.balance_due, paymentTarget.currency)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentTarget(null)}
                aria-label="Close payment dialog"
                className="cursor-pointer p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Amount Received (₹)</label>
                <Input
                  type="number"
                  step="0.01"
                  value={paymentForm.amount}
                  onChange={(e) => setPaymentForm((p) => ({ ...p, amount: e.target.value }))}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Payment Date</label>
                  <Input
                    type="date"
                    value={paymentForm.payment_date}
                    onChange={(e) => setPaymentForm((p) => ({ ...p, payment_date: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Method</label>
                  <select
                    value={paymentForm.payment_method}
                    onChange={(e) =>
                      setPaymentForm((p) => ({ ...p, payment_method: e.target.value as PaymentMethod }))
                    }
                    className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 text-sm"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="CASH">Cash</option>
                    <option value="CARD">Card</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Reference / UTR</label>
                <Input
                  placeholder="UTR, cheque no., or UPI ref"
                  value={paymentForm.reference_number}
                  onChange={(e) => setPaymentForm((p) => ({ ...p, reference_number: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Notes</label>
                <Input
                  placeholder="Optional payment note"
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm((p) => ({ ...p, notes: e.target.value }))}
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPaymentTarget(null)} className="cursor-pointer">
                Cancel
              </Button>
              <Button
                disabled={recordPaymentMut.isPending}
                onClick={() => recordPaymentMut.mutate({ id: paymentTarget.id, payload: paymentForm })}
                className="cursor-pointer bg-emerald-700 text-white hover:bg-emerald-800"
              >
                {recordPaymentMut.isPending ? "Saving..." : "Save Payment"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Destructive / Cancel Actions */}
      {confirmDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={confirmDialog.title}
        >
          <div className="w-full max-w-md rounded-sm bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-[#102A43]">{confirmDialog.title}</h3>
            <p className="mt-1.5 text-sm text-slate-600">{confirmDialog.message}</p>
            {confirmDialog.requireReason && (
              <div className="mt-3">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Cancellation Reason
                </label>
                <Input
                  placeholder="Reason for cancellation"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setConfirmDialog(null);
                  setCancelReason("");
                }}
                className="cursor-pointer"
              >
                Go Back
              </Button>
              <Button
                onClick={() => confirmDialog.onConfirm(cancelReason)}
                className="cursor-pointer bg-red-600 text-white hover:bg-red-700"
              >
                {confirmDialog.confirmLabel}
              </Button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
