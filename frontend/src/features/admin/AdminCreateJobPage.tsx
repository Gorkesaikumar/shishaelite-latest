import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  MapPin,
  Save,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAuth } from "@/app/providers/AuthProvider";
import { AdminLayout } from "./AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { IndiaLocationSelector } from "@/components/locations/IndiaLocationSelector";
import {
  formatLocationSummary,
  type SelectedIndiaLocation,
} from "@/features/locations/locationsApi";
import type { Job, JobTrack, TaxonomyBundle } from "@/types";

interface RecruiterOption {
  id: string;
  name: string;
  organisation_type: string;
  city: string;
  state: string;
  official_email: string;
  recruiter_name: string;
  recruiter_email: string;
  verification_status: string;
  account_status: string;
}

const STEPS = [
  { id: 1, label: "Publishing Identity" },
  { id: 2, label: "Job Information" },
  { id: 3, label: "Requirements" },
  { id: 4, label: "Location & Salary" },
  { id: 5, label: "Application Details" },
  { id: 6, label: "Review & Publish" },
];

export function AdminCreateJobPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editJobId = searchParams.get("edit");
  const { user } = useAuth();
  const canManageLocationsDirect = Boolean(
    user && (user.role === "SUPER_ADMIN" || user.role === "ADMIN")
  );
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [pinCodeError, setPinCodeError] = useState("");

  // Publishing identity state
  const [publishingMode, setPublishingMode] = useState<"ON_BEHALF_OF_RECRUITER" | "ADMIN">("ON_BEHALF_OF_RECRUITER");
  const [recruiterSearch, setRecruiterSearch] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [selectedOrg, setSelectedOrg] = useState<RecruiterOption | null>(null);

  // Job fields
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [track, setTrack] = useState<JobTrack>("TEACHING");
  const [categoryName, setCategoryName] = useState("");
  const [subjectOrDept, setSubjectOrDept] = useState("");
  const [employmentType, setEmploymentType] = useState("FULL_TIME");
  const [numberOfOpenings, setNumberOfOpenings] = useState("1");
  const [boardCurriculum, setBoardCurriculum] = useState("");
  const [institutionType, setInstitutionType] = useState("");

  // Requirements
  const [minExp, setMinExp] = useState("0");
  const [maxExp, setMaxExp] = useState("");
  const [qualification, setQualification] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const [responsibilitiesText, setResponsibilitiesText] = useState("");
  const [benefitsText, setBenefitsText] = useState("");

  // Location & Salary
  const [location, setLocation] = useState<SelectedIndiaLocation>({
    country_id: null,
    country_name: "India",
    state_id: null,
    state_name: "",
    district_id: null,
    district_name: "",
    city_id: null,
    city_name: "",
    area_id: null,
    area_name: "",
    pin_code: "",
  });
  const [workMode, setWorkMode] = useState("ON_SITE");
  const [salaryMin, setSalaryMin] = useState("");
  const [salaryMax, setSalaryMax] = useState("");
  const [salaryPeriod, setSalaryPeriod] = useState("MONTHLY");
  const [isSalaryNegotiable, setIsSalaryNegotiable] = useState(false);
  const [hideSalary, setHideSalary] = useState(false);
  const [isImmediateJoining, setIsImmediateJoining] = useState(false);
  const [hasAccommodation, setHasAccommodation] = useState(false);
  const [hasFood, setHasFood] = useState(false);

  // Application Details
  const [closingDate, setClosingDate] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [interviewMode, setInterviewMode] = useState("");
  const [applicationInstructions, setApplicationInstructions] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);

  const { data: taxonomy } = useQuery<TaxonomyBundle>({
    queryKey: ["taxonomy", "bundle"],
    queryFn: async () => (await apiClient.get("/taxonomy/bundle/")).data,
  });

  // Load existing job when editing (?edit=<jobId>)
  useEffect(() => {
    if (!editJobId) return;
    apiClient
      .get<Job>(`/jobs/admin-moderation/${editJobId}/`)
      .then(({ data }) => {
        setTitle(data.title || "");
        setDescription(data.description || "");
        setTrack(data.track || "TEACHING");
        setCategoryName(data.category_name || "");
        setSubjectOrDept(data.subject_or_department || "");
        setEmploymentType(data.employment_type || "FULL_TIME");
        setNumberOfOpenings(data.number_of_openings ? String(data.number_of_openings) : "1");
        setBoardCurriculum(data.board_curriculum || "");
        setInstitutionType(data.institution_type || "");
        setMinExp(String(data.min_experience_years ?? 0));
        setMaxExp(data.max_experience_years != null ? String(data.max_experience_years) : "");
        setQualification(data.qualification_required || "");
        setSkillsText((data.required_skills || []).join(", "));
        setResponsibilitiesText((data.responsibilities || []).join("\n"));
        setBenefitsText((data.benefits || []).join(", "));
        setLocation({
          country_id: data.country_ref || null,
          country_name: data.country || "India",
          state_id: data.state_ref || null,
          state_name: data.state || "",
          district_id: data.district_ref || null,
          district_name: data.district || "",
          city_id: data.city_ref || null,
          city_name: data.city || "",
          area_id: data.area_ref || null,
          area_name: data.area_location || "",
          pin_code: data.pin_code || "",
        });
        setWorkMode(data.work_mode || "ON_SITE");
        setSalaryMin(data.salary_min != null ? String(data.salary_min) : "");
        setSalaryMax(data.salary_max != null ? String(data.salary_max) : "");
        setSalaryPeriod(data.salary_period || "MONTHLY");
        setIsSalaryNegotiable(Boolean(data.is_salary_negotiable));
        setHideSalary(Boolean(data.hide_salary));
        setIsImmediateJoining(Boolean(data.is_immediate_joining));
        setHasAccommodation(Boolean(data.has_accommodation));
        setHasFood(Boolean(data.has_food));
        setClosingDate(data.closing_date || "");
        setContactEmail(data.contact_email || "");
        setContactPhone(data.contact_phone || "");
        setInterviewMode(data.interview_mode || "");
        setApplicationInstructions(data.application_instructions || "");
        setIsFeatured(Boolean(data.is_featured));
        if (data.publishing_mode === "ADMIN") setPublishingMode("ADMIN");
      })
      .catch(() => {
        setErrorMsg("Unable to load the selected job for editing.");
      });
  }, [editJobId]);

  const { data: recruitersData, isFetching: recruitersLoading } = useQuery<{ results: RecruiterOption[] }>({
    queryKey: ["admin", "recruiter-options", recruiterSearch, verifiedOnly],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (recruiterSearch.trim()) params.set("search", recruiterSearch.trim());
      if (verifiedOnly) params.set("verified_only", "true");
      return (await apiClient.get(`/jobs/admin-moderation/recruiter-options/?${params.toString()}`)).data;
    },
    enabled: publishingMode === "ON_BEHALF_OF_RECRUITER",
  });

  const categories =
    track === "TEACHING"
      ? taxonomy?.teaching_categories || []
      : track === "NON_TEACHING"
        ? taxonomy?.non_teaching_departments || []
        : taxonomy?.leadership_categories || [];

  const splitLines = (raw: string) =>
    raw
      .split(/\n|,/)
      .map((s) => s.trim())
      .filter(Boolean);

  const validateBeforeSubmit = (action: "SAVE_DRAFT" | "SUBMIT_FOR_APPROVAL" | "PUBLISH_NOW"): string | null => {
    if (!editJobId && publishingMode === "ON_BEHALF_OF_RECRUITER" && !selectedOrg) {
      return "Please select a recruiter/organisation to publish on behalf of.";
    }
    if (!title.trim()) return "Job title is required.";
    if (!categoryName.trim()) return "Job category is required.";
    if (!description.trim()) return "Job description is required.";
    if (!location.state_name.trim()) return "State / Union Territory is required.";
    if (!location.city_name.trim()) return "City / Town is required.";
    if (location.pin_code && !/^\d{6}$/.test(location.pin_code)) {
      return "PIN code must be a valid 6-digit Indian postal code.";
    }
    if (salaryMin && salaryMax && Number(salaryMin) > Number(salaryMax)) {
      return "Minimum salary cannot exceed maximum salary.";
    }
    if (action === "PUBLISH_NOW" && closingDate && closingDate < new Date().toISOString().slice(0, 10)) {
      return "Application deadline cannot be in the past when publishing.";
    }
    return null;
  };

  const handleSubmit = async (publishAction: "SAVE_DRAFT" | "SUBMIT_FOR_APPROVAL" | "PUBLISH_NOW") => {
    if (submitting) return;
    const err = validateBeforeSubmit(publishAction);
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg("");
    setSubmitting(true);
    try {
      const locationPayload = {
        country_ref: location.country_id,
        state_ref: location.state_id,
        district_ref: location.district_id,
        city_ref: location.city_id,
        area_ref: location.area_id,
        country: location.country_name.trim() || "India",
        state: location.state_name.trim(),
        district: location.district_name.trim(),
        city: location.city_name.trim(),
        area_location: location.area_name.trim(),
        pin_code: location.pin_code.trim(),
      };

      if (editJobId) {
        await apiClient.patch(`/jobs/admin-moderation/${editJobId}/`, {
          title: title.trim(),
          description: description.trim(),
          track,
          category_name: categoryName.trim(),
          subject_or_department: subjectOrDept.trim(),
          institution_type: institutionType.trim(),
          board_curriculum: boardCurriculum.trim(),
          ...locationPayload,
          work_mode: workMode,
          employment_type: employmentType,
          number_of_openings: numberOfOpenings ? Number(numberOfOpenings) : null,
          min_experience_years: Number(minExp || 0),
          max_experience_years: maxExp ? Number(maxExp) : null,
          qualification_required: qualification.trim(),
          salary_min: salaryMin ? Number(salaryMin) : null,
          salary_max: salaryMax ? Number(salaryMax) : null,
          salary_period: salaryPeriod,
          is_salary_negotiable: isSalaryNegotiable,
          hide_salary: hideSalary,
          is_immediate_joining: isImmediateJoining,
          has_accommodation: hasAccommodation,
          has_food: hasFood,
          interview_mode: interviewMode.trim(),
          closing_date: closingDate || null,
          contact_email: contactEmail.trim(),
          contact_phone: contactPhone.trim(),
          application_instructions: applicationInstructions.trim(),
          required_skills: splitLines(skillsText),
          responsibilities: responsibilitiesText.split("\n").map((s) => s.trim()).filter(Boolean),
          benefits: splitLines(benefitsText),
          is_featured: isFeatured,
        });
        navigate("/admin/jobs");
        return;
      }

      await apiClient.post("/jobs/admin-moderation/admin-create/", {
        publishing_mode: publishingMode,
        organisation_id: publishingMode === "ON_BEHALF_OF_RECRUITER" ? selectedOrg?.id : null,
        publish_action: publishAction,
        title: title.trim(),
        description: description.trim(),
        track,
        category_name: categoryName.trim(),
        subject_or_department: subjectOrDept.trim(),
        institution_type: institutionType.trim(),
        board_curriculum: boardCurriculum.trim(),
        ...locationPayload,
        work_mode: workMode,
        employment_type: employmentType,
        number_of_openings: numberOfOpenings ? Number(numberOfOpenings) : null,
        min_experience_years: Number(minExp || 0),
        max_experience_years: maxExp ? Number(maxExp) : null,
        qualification_required: qualification.trim(),
        salary_min: salaryMin ? Number(salaryMin) : null,
        salary_max: salaryMax ? Number(salaryMax) : null,
        salary_period: salaryPeriod,
        is_salary_negotiable: isSalaryNegotiable,
        hide_salary: hideSalary,
        is_immediate_joining: isImmediateJoining,
        has_accommodation: hasAccommodation,
        has_food: hasFood,
        interview_mode: interviewMode.trim(),
        closing_date: closingDate || null,
        contact_email: contactEmail.trim(),
        contact_phone: contactPhone.trim(),
        application_instructions: applicationInstructions.trim(),
        required_skills: splitLines(skillsText),
        responsibilities: responsibilitiesText.split("\n").map((s) => s.trim()).filter(Boolean),
        benefits: splitLines(benefitsText),
        is_featured: isFeatured,
      });
      navigate("/admin/jobs");
    } catch (e: unknown) {
      const errObj = e as {
        response?: {
          status?: number;
          data?: { message?: string; detail?: string; correlation_id?: string };
        };
      };
      const status = errObj?.response?.status;
      const resp = errObj?.response?.data;
      let msg = "";
      if (status === 401) {
        msg = "Your session has expired. Please log in again.";
      } else if (status === 403) {
        msg = "You do not have permission to publish this job.";
      } else if (resp?.correlation_id) {
        msg = `We couldn't publish your job. Please try again later. Reference ID: ${resp.correlation_id}`;
      } else {
        msg =
          (typeof resp?.message === "string" && resp.message) ||
          (typeof resp?.detail === "string" && resp.detail) ||
          (resp ? JSON.stringify(resp) : "Failed to create job. Please try again.");
      }
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
      setConfirmPublish(false);
    }
  };

  const displayOrgName = publishingMode === "ADMIN" ? "ShikshaElite" : selectedOrg?.name || "Selected Organisation";

  return (
    <AdminLayout
      title="Create & Publish Job"
      subtitle="Create a vacancy on behalf of a recruiter/institution or directly under the ShikshaElite platform."
      actions={
        <Link to="/admin/jobs">
          <Button variant="outline" size="sm" className="gap-1.5 rounded-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Jobs
          </Button>
        </Link>
      }
    >
      {confirmPublish && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md border-t-4 border-[#F5B400] bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-[#102B50]">Confirm Job Publication</h3>
            <p className="mt-2 text-sm text-slate-600">
              Publish <strong>{title || "this job"}</strong> under <strong>{displayOrgName}</strong>? It will become
              visible to candidates immediately.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setConfirmPublish(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={submitting}
                className="bg-[#102B50] text-white hover:bg-[#1a3e70]"
                onClick={() => handleSubmit("PUBLISH_NOW")}
              >
                {submitting ? "Publishing..." : "Confirm & Publish"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="mb-4 border-l-4 border-rose-600 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* Progress Indicator */}
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {STEPS.map((s) => {
          const active = step === s.id;
          const done = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`flex cursor-pointer items-center gap-2 rounded-sm border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                active
                  ? "border-[#102B50] bg-[#102B50] text-white"
                  : done
                    ? "border-[#C7A35A] bg-[#FCF9F0] text-[#102B50]"
                    : "border-[#E5E9F0] bg-white text-slate-600 hover:border-[#102B50]"
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  active ? "bg-[#F5B400] text-[#061329]" : done ? "bg-[#102B50] text-white" : "bg-slate-200 text-slate-700"
                }`}
              >
                {done ? "✓" : s.id}
              </span>
              <span className="truncate">{s.label}</span>
            </button>
          );
        })}
      </div>

      <Card className="rounded-sm border-[#E5E9F0] shadow-none">
        <CardContent className="space-y-5 p-6">
          {/* STEP 1: PUBLISHING IDENTITY */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-[#102B50]">Who is publishing this job?</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Choose whether this vacancy belongs to an existing recruiter/institution or ShikshaElite directly.
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPublishingMode("ON_BEHALF_OF_RECRUITER")}
                  className={`cursor-pointer rounded-sm border-2 p-4 text-left transition-colors ${
                    publishingMode === "ON_BEHALF_OF_RECRUITER"
                      ? "border-[#102B50] bg-[#F4F7FA]"
                      : "border-[#E5E9F0] bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-[#102B50]" />
                    <span className="text-sm font-bold text-[#102B50]">Publish on Behalf of a Recruiter</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    Associate this vacancy with an existing recruiter&apos;s or institution&apos;s identity. The selected
                    recruiter remains the job owner.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPublishingMode("ADMIN");
                    setSelectedOrg(null);
                  }}
                  className={`cursor-pointer rounded-sm border-2 p-4 text-left transition-colors ${
                    publishingMode === "ADMIN"
                      ? "border-[#102B50] bg-[#F4F7FA]"
                      : "border-[#E5E9F0] bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-[#C7A35A]" />
                    <span className="text-sm font-bold text-[#102B50]">Publish as ShikshaElite Admin</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    Publish directly under the ShikshaElite platform identity. Your admin user is recorded internally
                    for audit tracking.
                  </p>
                </button>
              </div>

              {publishingMode === "ON_BEHALF_OF_RECRUITER" && (
                <div className="space-y-3 rounded-sm border border-[#D9E2EC] bg-[#FAFBFD] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-[220px]">
                      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                      <Input
                        value={recruiterSearch}
                        onChange={(e) => setRecruiterSearch(e.target.value)}
                        placeholder="Search by organisation, recruiter name, email, or city..."
                        className="h-9 bg-white pl-8 text-xs"
                      />
                    </div>
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#243B53]">
                      <input
                        type="checkbox"
                        checked={verifiedOnly}
                        onChange={(e) => setVerifiedOnly(e.target.checked)}
                      />
                      Verified Only
                    </label>
                  </div>

                  {recruitersLoading ? (
                    <p className="text-xs text-slate-500">Searching recruiters...</p>
                  ) : recruitersData?.results?.length ? (
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {recruitersData.results.map((org) => {
                        const selected = selectedOrg?.id === org.id;
                        return (
                          <button
                            key={org.id}
                            type="button"
                            onClick={() => {
                              setSelectedOrg(org);
                              if (!institutionType) setInstitutionType(org.organisation_type || "");
                            }}
                            className={`flex w-full cursor-pointer items-center justify-between rounded-sm border p-3 text-left transition-colors ${
                              selected
                                ? "border-[#102B50] bg-white ring-1 ring-[#102B50]"
                                : "border-[#E5E9F0] bg-white hover:border-[#102B50]"
                            }`}
                          >
                            <div>
                              <p className="text-xs font-bold text-[#102B50]">{org.name}</p>
                              <p className="text-[11px] text-slate-600">
                                {org.recruiter_name} • {org.recruiter_email} • {org.organisation_type}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {org.city}, {org.state} • Account: {org.account_status}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-sm px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  org.verification_status === "VERIFIED"
                                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                    : "bg-amber-50 text-amber-800 border border-amber-200"
                                }`}
                              >
                                {org.verification_status}
                              </span>
                              {selected && <CheckCircle2 className="h-4 w-4 text-[#102B50]" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">No active recruiters found matching your search.</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* STEP 2: JOB INFORMATION */}
          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-[#102B50]">Basic Job Information</h2>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Job Title *</label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. TGT Physics" className="h-9 text-xs" />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Track *</label>
                  <select
                    value={track}
                    onChange={(e) => {
                      setTrack(e.target.value as JobTrack);
                      setCategoryName("");
                    }}
                    className="h-9 w-full rounded-sm border border-slate-300 bg-white px-2.5 text-xs"
                  >
                    <option value="TEACHING">Teaching</option>
                    <option value="NON_TEACHING">Non-Teaching</option>
                    <option value="LEADERSHIP">Leadership</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Job Category *</label>
                  {categories.length > 0 ? (
                    <select
                      value={categoryName}
                      onChange={(e) => setCategoryName(e.target.value)}
                      className="h-9 w-full rounded-sm border border-slate-300 bg-white px-2.5 text-xs"
                    >
                      <option value="">Select category...</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.name}>{c.name}</option>
                      ))}
                    </select>
                  ) : (
                    <Input value={categoryName} onChange={(e) => setCategoryName(e.target.value)} placeholder="Enter category" className="h-9 text-xs" />
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Subject / Department</label>
                  <Input value={subjectOrDept} onChange={(e) => setSubjectOrDept(e.target.value)} placeholder="e.g. Physics" className="h-9 text-xs" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Employment Type</label>
                  <select value={employmentType} onChange={(e) => setEmploymentType(e.target.value)} className="h-9 w-full rounded-sm border border-slate-300 bg-white px-2.5 text-xs">
                    <option value="FULL_TIME">Full-Time</option>
                    <option value="PART_TIME">Part-Time</option>
                    <option value="CONTRACT">Contract</option>
                    <option value="TEMPORARY">Temporary</option>
                    <option value="INTERNSHIP">Internship</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Number of Vacancies</label>
                  <Input type="number" min={1} value={numberOfOpenings} onChange={(e) => setNumberOfOpenings(e.target.value)} className="h-9 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Board / Curriculum</label>
                  <Input value={boardCurriculum} onChange={(e) => setBoardCurriculum(e.target.value)} placeholder="e.g. CBSE, ICSE" className="h-9 text-xs" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Job Description *</label>
                <Textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the role, institution expectations, and teaching/administrative scope..." className="text-xs" />
              </div>
            </div>
          )}

          {/* STEP 3: REQUIREMENTS */}
          {step === 3 && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-[#102B50]">Role Requirements</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Min Experience (Years)</label>
                  <Input type="number" min={0} value={minExp} onChange={(e) => setMinExp(e.target.value)} className="h-9 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Max Experience (Years)</label>
                  <Input type="number" min={0} value={maxExp} onChange={(e) => setMaxExp(e.target.value)} className="h-9 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Qualification Required</label>
                  <Input value={qualification} onChange={(e) => setQualification(e.target.value)} placeholder="e.g. M.Sc Physics, B.Ed" className="h-9 text-xs" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Required Skills (comma or newline separated)</label>
                <Textarea rows={2} value={skillsText} onChange={(e) => setSkillsText(e.target.value)} placeholder="Classroom Management, CBSE Curriculum, Lab Handling" className="text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Key Responsibilities (one per line)</label>
                <Textarea rows={3} value={responsibilitiesText} onChange={(e) => setResponsibilitiesText(e.target.value)} className="text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Benefits (comma or newline separated)</label>
                <Textarea rows={2} value={benefitsText} onChange={(e) => setBenefitsText(e.target.value)} className="text-xs" />
              </div>
            </div>
          )}

          {/* STEP 4: LOCATION & SALARY */}
          {step === 4 && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-[#102B50]">Location &amp; Compensation</h2>
              <IndiaLocationSelector
                value={location}
                onChange={setLocation}
                canManageDirect={canManageLocationsDirect}
                pinCodeError={pinCodeError}
                onPinCodeErrorChange={setPinCodeError}
              />
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Work Mode</label>
                  <select value={workMode} onChange={(e) => setWorkMode(e.target.value)} className="h-9 w-full rounded-sm border border-slate-300 bg-white px-2.5 text-xs">
                    <option value="ON_SITE">On-Site</option>
                    <option value="HYBRID">Hybrid</option>
                    <option value="REMOTE">Remote</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Min Salary (INR)</label>
                  <Input type="number" min={0} value={salaryMin} onChange={(e) => setSalaryMin(e.target.value)} className="h-9 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Max Salary (INR)</label>
                  <Input type="number" min={0} value={salaryMax} onChange={(e) => setSalaryMax(e.target.value)} className="h-9 text-xs" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Salary Period</label>
                  <select value={salaryPeriod} onChange={(e) => setSalaryPeriod(e.target.value)} className="h-9 w-full rounded-sm border border-slate-300 bg-white px-2.5 text-xs">
                    <option value="MONTHLY">INR per month</option>
                    <option value="ANNUAL">INR LPA</option>
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap gap-5 pt-1 text-xs text-slate-700">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={isSalaryNegotiable} onChange={(e) => setIsSalaryNegotiable(e.target.checked)} /> Salary Negotiable</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={hideSalary} onChange={(e) => setHideSalary(e.target.checked)} /> Hide Salary Publicly</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={isImmediateJoining} onChange={(e) => setIsImmediateJoining(e.target.checked)} /> Immediate Joining</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={hasAccommodation} onChange={(e) => setHasAccommodation(e.target.checked)} /> Accommodation Provided</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={hasFood} onChange={(e) => setHasFood(e.target.checked)} /> Food Provided</label>
              </div>
            </div>
          )}

          {/* STEP 5: APPLICATION DETAILS */}
          {step === 5 && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-[#102B50]">Application Details</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Application Deadline</label>
                  <Input type="date" value={closingDate} onChange={(e) => setClosingDate(e.target.value)} className="h-9 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Interview Mode</label>
                  <Input value={interviewMode} onChange={(e) => setInterviewMode(e.target.value)} placeholder="e.g. Online / Demo Class + In-Person" className="h-9 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Contact Email</label>
                  <Input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="h-9 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Contact Phone (Optional)</label>
                  <Input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="h-9 text-xs" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Application Instructions</label>
                <Textarea rows={3} value={applicationInstructions} onChange={(e) => setApplicationInstructions(e.target.value)} className="text-xs" />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#102B50]">
                <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
                <Sparkles className="h-3.5 w-3.5 text-[#F5B400]" /> Mark as Featured Job
              </label>
            </div>
          )}

          {/* STEP 6: REVIEW & PUBLISH */}
          {step === 6 && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-[#102B50]">Review &amp; Publish</h2>
              <div className="rounded-sm border border-[#D9E2EC] bg-[#F4F7FA] p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#C7A35A]">
                      {publishingMode === "ADMIN" ? "ShikshaElite Platform Vacancy" : "On Behalf of Recruiter"}
                    </p>
                    <h3 className="mt-1 text-lg font-extrabold text-[#102B50]">{title || "Untitled Job"}</h3>
                    <p className="text-sm font-semibold text-[#334E68]">{displayOrgName}</p>
                  </div>
                  <span className="rounded-sm bg-white px-2.5 py-1 text-[11px] font-bold text-[#102B50] border border-[#D9E2EC]">
                    {track} • {employmentType}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-600">
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />{" "}
                    {formatLocationSummary(location) || "Location not specified"}
                    {location.pin_code ? ` - ${location.pin_code}` : ""} ({workMode})
                  </span>
                  <span>Experience: {minExp}{maxExp ? `–${maxExp}` : "+"} yrs</span>
                  {!hideSalary && (salaryMin || salaryMax) && (
                    <span>Salary: ₹{salaryMin || "—"} – ₹{salaryMax || "—"} ({salaryPeriod})</span>
                  )}
                </div>
                <p className="mt-3 whitespace-pre-line text-xs text-slate-700">{description || "No description entered yet."}</p>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <Button variant="outline" disabled={submitting} onClick={() => handleSubmit("SAVE_DRAFT")} className="gap-1.5 rounded-sm">
                  <Save className="h-4 w-4" /> Save as Draft
                </Button>
                <Button variant="outline" disabled={submitting} onClick={() => handleSubmit("SUBMIT_FOR_APPROVAL")} className="gap-1.5 rounded-sm">
                  <Send className="h-4 w-4" /> Create &amp; Submit for Approval
                </Button>
                <Button disabled={submitting} onClick={() => setConfirmPublish(true)} className="gap-1.5 rounded-sm bg-[#102B50] text-white hover:bg-[#1a3e70]">
                  <CheckCircle2 className="h-4 w-4" /> Publish Job
                </Button>
              </div>
            </div>
          )}

          {/* Wizard Navigation */}
          <div className="flex items-center justify-between border-t border-[#E5E9F0] pt-4">
            <Button variant="outline" size="sm" disabled={step <= 1} onClick={() => setStep((s) => s - 1)} className="gap-1">
              <ArrowLeft className="h-3.5 w-3.5" /> Previous
            </Button>
            <span className="text-xs text-slate-500">Step {step} of {STEPS.length}</span>
            <Button size="sm" disabled={step >= STEPS.length} onClick={() => setStep((s) => s + 1)} className="gap-1 bg-[#102B50] text-white hover:bg-[#1a3e70]">
              Next <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </AdminLayout>
  );
}
