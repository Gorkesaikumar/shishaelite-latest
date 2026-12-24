import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Copy, FilePlus2, FileText, Plus, X } from "lucide-react";
import { AdminLayout } from "@/features/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AGREEMENT_TYPE_OPTIONS, agreementsApi, type AgreementType } from "./agreementsApi";

export function AgreementTemplatesPage() {
  const queryClient = useQueryClient();
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({
    name: "",
    code: "",
    description: "",
    agreement_type: "SLA" as AgreementType,
    default_title: "SERVICE LEVEL AGREEMENT",
    default_prefix: "SE/AGR",
  });
  const [feedback, setFeedback] = useState("");

  const { data: templates = [] } = useQuery({
    queryKey: ["agreements", "templates"],
    queryFn: agreementsApi.listTemplates,
  });

  const { data: clauseLibrary = [] } = useQuery({
    queryKey: ["agreements", "clause-templates"],
    queryFn: agreementsApi.listClauseTemplates,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      agreementsApi.createTemplate({
        ...form,
        code: form.code || form.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        default_clauses: [],
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agreements", "templates"] });
      setShowNew(false);
      setForm({ name: "", code: "", description: "", agreement_type: "SLA", default_title: "SERVICE LEVEL AGREEMENT", default_prefix: "SE/AGR" });
      setFeedback("Template created.");
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => agreementsApi.duplicateTemplate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agreements", "templates"] });
      setFeedback("Template duplicated.");
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => agreementsApi.archiveTemplate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agreements", "templates"] });
      setFeedback("Template archived.");
    },
  });

  return (
    <AdminLayout
      title="Document Templates"
      subtitle="Manage reusable MOU, SLA, and business agreement templates and optional legal clauses."
      actions={
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowNew((v) => !v)} className="rounded-sm gap-1.5">
            <Plus className="h-3.5 w-3.5" /> New Template
          </Button>
          <Link to="/admin/agreements/new">
            <Button size="sm" className="rounded-sm gap-1.5 bg-[#102A43] text-white hover:bg-[#334E68]">
              <FilePlus2 className="h-3.5 w-3.5" /> Create Agreement
            </Button>
          </Link>
        </div>
      }
    >
      {feedback && (
        <div className="mb-4 flex items-center justify-between border-l-4 border-[#D6A84F] bg-white px-4 py-2.5 text-xs font-semibold text-[#102A43]">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback("")} className="cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {showNew && (
        <Card className="mb-5 rounded-sm border-[#D9E2EC] shadow-none">
          <CardContent className="space-y-3 p-5">
            <h3 className="text-sm font-bold text-[#102A43]">Create Agreement Template</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <Input placeholder="Template Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-9 text-xs" />
              <select
                value={form.agreement_type}
                onChange={(e) => setForm({ ...form, agreement_type: e.target.value as AgreementType })}
                className="h-9 rounded-sm border border-[#D9E2EC] bg-white px-2.5 text-xs"
              >
                {AGREEMENT_TYPE_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
              <Input placeholder="Numbering Prefix (e.g. SE/SLA)" value={form.default_prefix} onChange={(e) => setForm({ ...form, default_prefix: e.target.value })} className="h-9 text-xs" />
            </div>
            <Input placeholder="Default Document Title" value={form.default_title} onChange={(e) => setForm({ ...form, default_title: e.target.value })} className="h-9 text-xs" />
            <Textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} className="text-xs" />
            <div className="flex gap-2">
              <Button size="sm" disabled={!form.name.trim() || createMutation.isPending} onClick={() => createMutation.mutate()} className="bg-[#102A43] text-white">
                Save Template
              </Button>
              <Button size="sm" variant="outline" onClick={() => setShowNew(false)}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {templates.map((t) => (
          <Card key={t.id} className="rounded-sm border-[#D9E2EC] shadow-none">
            <CardContent className="flex h-full flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <FileText className="h-5 w-5 text-[#102A43]" />
                  <span className="rounded-sm bg-[#F4F7FA] px-2 py-0.5 text-[10px] font-bold uppercase text-[#334E68]">
                    {t.is_default ? "Default • " : ""}
                    {t.default_prefix}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-bold text-[#102A43]">{t.name}</h3>
                <p className="mt-1 text-xs text-slate-600">{t.description || t.default_title}</p>
                <p className="mt-2 text-[11px] font-medium text-[#627D98]">
                  {t.default_clauses?.length || 0} default clause{(t.default_clauses?.length || 0) === 1 ? "" : "s"}
                </p>
              </div>
              <div className="mt-4 flex items-center gap-2 border-t border-[#E5E9F0] pt-3">
                <Button size="sm" variant="outline" className="h-7 gap-1 text-[11px]" onClick={() => duplicateMutation.mutate(t.id)}>
                  <Copy className="h-3 w-3" /> Duplicate
                </Button>
                {!t.is_default && (
                  <Button size="sm" variant="outline" className="h-7 gap-1 text-[11px] text-rose-700" onClick={() => archiveMutation.mutate(t.id)}>
                    <Archive className="h-3 w-3" /> Archive
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Reusable Optional Clause Library */}
      <h3 className="mt-8 mb-3 text-sm font-bold text-[#102A43]">Reusable Clause Library ({clauseLibrary.length})</h3>
      <div className="grid gap-3 md:grid-cols-2">
        {clauseLibrary.map((c) => (
          <Card key={c.id} className="rounded-sm border-[#D9E2EC] shadow-none">
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase text-[#102A43]">{c.title}</h4>
                <span className="rounded-sm bg-[#F4F7FA] px-2 py-0.5 text-[10px] font-semibold text-[#334E68]">
                  {c.category}
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-600">
                {c.content.replace(/<[^>]+>/g, " ")}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </AdminLayout>
  );
}
