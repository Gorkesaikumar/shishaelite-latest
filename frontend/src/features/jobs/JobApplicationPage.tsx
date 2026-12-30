import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  Edit3,
  FileText,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAuth } from "@/app/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { MAX_PHOTO_SIZE_BYTES, MAX_RESUME_SIZE_BYTES } from "@/features/candidates/teacherRegistrationApi";
import type { CandidateProfile, Job, JobApplication, JobQuestion } from "@/types";

const STEPS = [
  { id: 1, label: "Select your resume" },
  { id: 2, label: "Personal information" },
  { id: 3, label: "Job specific questions" },
  { id: 4, label: "Additional information" },
  { id: 5, label: "Review and submit" },
];

const COUNTRY_CODES = [
  { code: "+91", label: "IN (+91)" },
  { code: "+1", label: "US/CA (+1)" },
  { code: "+44", label: "UK (+44)" },
  { code: "+971", label: "UAE (+971)" },
  { code: "+65", label: "SG (+65)" },
  { code: "+61", label: "AU (+61)" },
];

const ALLOWED_RESUME_EXTS = [".pdf", ".doc", ".docx"];
const ALLOWED_IMAGE_EXTS = [".jpg", ".jpeg", ".png", ".webp"];

const personalInfoSchema = z.object({
  first_name_legal: z.string().trim().min(1, "Legal first name is required"),
  first_name_preferred: z.string().optional(),
  middle_name: z.string().optional(),
  last_name: z.string().trim().min(1, "Last name is required"),
  preferred_email: z.string().trim().email("Enter a valid email address"),
  country_code: z.string().min(1),
  phone_number: z
    .string()
    .trim()
    .regex(/^\d{7,15}$/, "Enter a valid phone number (7–15 digits, no spaces)"),
  address_line_1: z.string().trim().min(1, "Address line 1 is required"),
  address_line_2: z.string().optional(),
  country: z.string().trim().min(1, "Country is required"),
  state: z.string().optional(),
  city: z.string().optional(),
  postal_code: z.string().optional(),
});

type PersonalInfoForm = z.infer<typeof personalInfoSchema>;

function getExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx >= 0 ? filename.slice(idx).toLowerCase() : "";
}

function formatBytes(bytes: number): string {
  if (!bytes) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function normalizeQuestions(raw: Job["application_questions"] | undefined): JobQuestion[] {
  if (!raw || !Array.isArray(raw)) return [];
  return raw.map((q, idx) => {
    if (typeof q === "string") {
      return {
        id: `q_${idx}`,
        label: q,
        type: "textarea",
        required: true,
      };
    }
    return {
      id: q.id || `q_${idx}`,
      label: q.label || `Question ${idx + 1}`,
      type: q.type || "text",
      required: Boolean(q.required),
      options: q.options || [],
      placeholder: q.placeholder || "",
    };
  });
}

export function JobApplicationPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading } = useAuth();

  const [currentStep, setCurrentStep] = useState(1);
  const [stepError, setStepError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedApp, setSubmittedApp] = useState<JobApplication | null>(null);

  // Step 1: Resume
  const [selectedResumeId, setSelectedResumeId] = useState<string>("");
  const [newResumeFile, setNewResumeFile] = useState<File | null>(null);
  const [resumeError, setResumeError] = useState("");
  const resumeInputRef = useRef<HTMLInputElement>(null);

  // Step 2: Personal Information + Photo
  const [personalInfo, setPersonalInfo] = useState<PersonalInfoForm>({
    first_name_legal: "",
    first_name_preferred: "",
    middle_name: "",
    last_name: "",
    preferred_email: "",
    country_code: "+91",
    phone_number: "",
    address_line_1: "",
    address_line_2: "",
    country: "India",
    state: "",
    city: "",
    postal_code: "",
  });
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>("");
  const [existingPhotoId, setExistingPhotoId] = useState<string>("");
  const [existingPhotoName, setExistingPhotoName] = useState<string>("");
  const [photoError, setPhotoError] = useState("");
  const photoInputRef = useRef<HTMLInputElement>(null);
  const prefilledRef = useRef(false);

  // Step 3: Job-specific answers + cover note
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [questionFiles, setQuestionFiles] = useState<Record<string, File | null>>({});
  const [coverNote, setCoverNote] = useState("");

  // Step 4: Additional info
  const [additionalInfo, setAdditionalInfo] = useState({
    education_summary: "",
    experience_summary: "",
    skills: "",
    certifications: "",
    linkedin_url: "",
    portfolio_url: "",
    notice_period: "30 days",
    expected_salary: "",
  });
  const [additionalDocFile, setAdditionalDocFile] = useState<File | null>(null);

  // Step 5: Declaration
  const [declarationAccepted, setDeclarationAccepted] = useState(false);

  const { data: job, isLoading: jobLoading, isError: jobError } = useQuery<Job>({
    queryKey: ["jobs", "detail", slug],
    queryFn: async () => (await apiClient.get(`/jobs/${slug}/`)).data,
    enabled: Boolean(slug),
  });

  const { data: profile } = useQuery<CandidateProfile>({
    queryKey: ["candidate", "profile", "apply"],
    queryFn: async () => (await apiClient.get("/candidates/me/profile/")).data,
    enabled: Boolean(user && user.role === "CANDIDATE"),
  });

  const { data: myApps } = useQuery<{ results?: JobApplication[] } | JobApplication[]>({
    queryKey: ["candidate", "applications"],
    queryFn: async () => (await apiClient.get("/applications/my/")).data,
    enabled: Boolean(user && user.role === "CANDIDATE"),
  });

  const alreadyAppliedApp = useMemo(() => {
    if (!job || !myApps) return null;
    const list = Array.isArray(myApps) ? myApps : myApps.results || [];
    return list.find((a) => a.job === job.id) || null;
  }, [job, myApps]);

  const existingResumes = useMemo(
    () => (profile?.documents || []).filter((d) => d.doc_type === "RESUME"),
    [profile]
  );

  // Pre-fill once from user + candidate profile
  useEffect(() => {
    if (prefilledRef.current || !user) return;
    if (user.role === "CANDIDATE" && !profile) return;

    const parts = (user.full_name || "").trim().split(/\s+/);
    const first = parts[0] || "";
    const last = parts.length > 1 ? parts.slice(1).join(" ") : "";
    const rawPhone = (user.mobile_number || "").replace(/[^\d]/g, "");
    const phoneDigits = rawPhone.length > 10 ? rawPhone.slice(-10) : rawPhone;

    setPersonalInfo((prev) => ({
      ...prev,
      first_name_legal: prev.first_name_legal || first,
      last_name: prev.last_name || last,
      preferred_email: prev.preferred_email || user.email || "",
      phone_number: prev.phone_number || phoneDigits,
      city: prev.city || profile?.city || "",
      state: prev.state || profile?.state || "",
    }));

    if (profile) {
      const primaryResume =
        profile.documents?.find((d) => d.doc_type === "RESUME" && d.is_primary_resume) ||
        profile.documents?.find((d) => d.doc_type === "RESUME");
      if (primaryResume && !selectedResumeId) {
        setSelectedResumeId(primaryResume.id);
      }

      const existingPhoto = profile.documents?.find((d) => d.doc_type === "PHOTO");
      if (existingPhoto) {
        setExistingPhotoId(existingPhoto.id);
        setExistingPhotoName(existingPhoto.original_filename);
      }

      const eduText = (profile.educations || [])
        .map((e) => `${e.qualification} — ${e.institution}${e.completion_year ? ` (${e.completion_year})` : ""}`)
        .join("\n");
      const expText = (profile.experiences || [])
        .map(
          (e) =>
            `${e.role_title} at ${e.employer_name} (${e.start_date} – ${e.is_current ? "Present" : e.end_date || ""})`
        )
        .join("\n");
      const skillsText = (profile.skills || []).map((s) => s.skill).join(", ");

      setAdditionalInfo((prev) => ({
        ...prev,
        education_summary: prev.education_summary || eduText,
        experience_summary: prev.experience_summary || expText,
        skills: prev.skills || skillsText || (profile.teaching_subjects || []).join(", "),
        notice_period: profile.notice_period_days ? `${profile.notice_period_days} days` : prev.notice_period,
        expected_salary: profile.expected_salary_amount ? String(profile.expected_salary_amount) : prev.expected_salary,
      }));
    }

    prefilledRef.current = true;
  }, [user, profile, selectedResumeId]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  const questions = useMemo(() => normalizeQuestions(job?.application_questions), [job]);

  const handleResumeFileChange = (file: File | null) => {
    setResumeError("");
    if (!file) return;
    const ext = getExtension(file.name);
    if (!ALLOWED_RESUME_EXTS.includes(ext)) {
      setResumeError("Unsupported format. Please upload a PDF, DOC, or DOCX file.");
      return;
    }
    if (file.size > MAX_RESUME_SIZE_BYTES) {
      setNewResumeFile(null);
      if (resumeInputRef.current) resumeInputRef.current.value = "";
      setResumeError("File size must be 2 MB or less.");
      return;
    }
    setNewResumeFile(file);
    setSelectedResumeId("");
  };

  const handlePhotoFileChange = (file: File | null) => {
    setPhotoError("");
    if (!file) return;
    const ext = getExtension(file.name);
    if (!ALLOWED_IMAGE_EXTS.includes(ext)) {
      if (photoInputRef.current) photoInputRef.current.value = "";
      setPhotoError("Unsupported format. Please upload a JPG, PNG, or WEBP image.");
      return;
    }
    if (file.size > MAX_PHOTO_SIZE_BYTES) {
      if (photoInputRef.current) photoInputRef.current.value = "";
      setPhotoError("Photo size must be 1 MB or less.");
      return;
    }
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    setExistingPhotoId("");
    setExistingPhotoName("");
  };

  const validateCurrentStep = (): boolean => {
    setStepError("");
    setFieldErrors({});

    if (currentStep === 1) {
      if (!newResumeFile && !selectedResumeId) {
        setStepError("Please upload a resume (PDF/DOC/DOCX) or select an existing resume to continue.");
        return false;
      }
      return true;
    }

    if (currentStep === 2) {
      const parsed = personalInfoSchema.safeParse(personalInfo);
      const errs: Record<string, string> = {};
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const key = String(issue.path[0] || "form");
          errs[key] = issue.message;
        }
      }
      if (Object.keys(errs).length > 0) {
        setFieldErrors(errs);
        setStepError("Please correct the highlighted fields before continuing.");
        return false;
      }
      return true;
    }

    if (currentStep === 3) {
      const errs: Record<string, string> = {};
      for (const q of questions) {
        if (!q.required) continue;
        if (q.type === "file") {
          if (!questionFiles[q.id]) errs[q.id] = "This file is required.";
        } else {
          const val = answers[q.id];
          const empty =
            val === undefined ||
            val === null ||
            (typeof val === "string" && !val.trim()) ||
            (Array.isArray(val) && val.length === 0);
          if (empty) errs[q.id] = "Please answer this required question.";
        }
      }
      if (Object.keys(errs).length > 0) {
        setFieldErrors(errs);
        setStepError("Please answer all required job-specific questions.");
        return false;
      }
      return true;
    }

    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    setCurrentStep((s) => Math.min(5, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBack = () => {
    setStepError("");
    setCurrentStep((s) => Math.max(1, s - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const uploadCandidateDocument = async (
    file: File,
    docType: "RESUME" | "PHOTO" | "OTHER",
    title?: string
  ): Promise<string> => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("doc_type", docType);
    fd.append("title", title || file.name);
    if (docType === "RESUME") {
      fd.append("is_primary_resume", "false");
    }
    const res = await apiClient.post("/candidates/documents/", fd, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data.id;
  };

  const handleSubmit = async () => {
    if (!job) return;
    if (!declarationAccepted) {
      setStepError("Please accept the declaration and privacy consent before submitting.");
      return;
    }
    setStepError("");
    setIsSubmitting(true);

    try {
      let resumeId = selectedResumeId;
      if (newResumeFile) {
        resumeId = await uploadCandidateDocument(newResumeFile, "RESUME", newResumeFile.name);
      }

      let photoId = existingPhotoId;
      if (photoFile) {
        photoId = await uploadCandidateDocument(photoFile, "PHOTO", photoFile.name);
      }

      const uploadedQuestionFiles: Record<string, string> = {};
      for (const [qId, qFile] of Object.entries(questionFiles)) {
        if (qFile) {
          const docId = await uploadCandidateDocument(qFile, "OTHER", qFile.name);
          uploadedQuestionFiles[qId] = qFile.name;
          uploadedQuestionFiles[`${qId}_doc_id`] = docId;
        }
      }

      let additionalDocId: string | undefined;
      if (additionalDocFile) {
        additionalDocId = await uploadCandidateDocument(
          additionalDocFile,
          "OTHER",
          additionalDocFile.name
        );
      }

      const screeningPayload: Record<string, unknown> = {
        ...answers,
        ...uploadedQuestionFiles,
      };

      const res = await apiClient.post<JobApplication>("/applications/my/", {
        job: job.id,
        resume: resumeId || null,
        candidate_photo: photoId || null,
        cover_note: coverNote,
        personal_info: {
          ...personalInfo,
          full_phone: `${personalInfo.country_code}${personalInfo.phone_number}`,
        },
        screening_answers: screeningPayload,
        additional_info: {
          ...additionalInfo,
          ...(additionalDocId ? { additional_document_id: additionalDocId, additional_document_name: additionalDocFile?.name } : {}),
        },
        declaration_accepted: declarationAccepted,
      });

      setSubmittedApp(res.data);
      queryClient.invalidateQueries({ queryKey: ["candidate", "applications"] });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        "Could not submit your application. Please review your details and try again.";
      setStepError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (jobLoading || authLoading) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] px-6 py-12">
        <div className="mx-auto max-w-4xl space-y-6">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    );
  }

  if (jobError || !job) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] px-6 py-20 text-center">
        <div className="mx-auto max-w-lg border border-[#E5E7EB] bg-white p-10 shadow-xs">
          <h1 className="text-xl font-bold text-[#071B4D]">Vacancy Not Found</h1>
          <p className="mt-2 text-sm text-[#64748B]">
            This job posting is no longer available for applications.
          </p>
          <Link to="/jobs" className="mt-6 inline-block">
            <Button variant="primary">Browse Open Jobs</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] px-6 py-16">
        <div className="mx-auto max-w-lg border border-[#E5E7EB] bg-white p-8 text-center shadow-xs">
          <h1 className="text-2xl font-extrabold text-[#071B4D]">Sign in to apply</h1>
          <p className="mt-2 text-sm text-[#64748B]">
            Applying for <strong className="text-[#071B4D]">{job.title}</strong> ({job.city}, {job.state}).
            Sign in with your educator account or create one to track your application status.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => navigate(`/candidate/login?next=/jobs/${slug}/apply`)}
              className="cursor-pointer bg-[#071B4D] px-6 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#F4B400] hover:text-[#071B4D]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => navigate(`/candidate/register?next=/jobs/${slug}/apply`)}
              className="cursor-pointer border-2 border-[#071B4D] px-6 py-3 text-xs font-bold uppercase tracking-[0.14em] text-[#071B4D] transition-colors hover:bg-[#071B4D] hover:text-white"
            >
              Create Account
            </button>
          </div>
          <Link
            to={`/jobs/${slug}`}
            className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#64748B] hover:text-[#071B4D]"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Back to job details
          </Link>
        </div>
      </div>
    );
  }

  if (user.role !== "CANDIDATE") {
    return (
      <div className="min-h-screen bg-[#F5F7FA] px-6 py-16">
        <div className="mx-auto max-w-lg border border-[#E5E7EB] bg-white p-8 text-center shadow-xs">
          <h1 className="text-xl font-bold text-[#071B4D]">Candidate Account Required</h1>
          <p className="mt-2 text-sm text-[#64748B]">
            Only candidate accounts can submit job applications. Please sign in with a candidate profile.
          </p>
          <Link to={`/jobs/${slug}`} className="mt-6 inline-block">
            <Button variant="outline">Back to Job Details</Button>
          </Link>
        </div>
      </div>
    );
  }

  // Confirmation screen (after submission or if already applied)
  if (submittedApp || alreadyAppliedApp) {
    const app = submittedApp || alreadyAppliedApp!;
    return (
      <div className="min-h-screen bg-[#F5F7FA] px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-2xl border-t-4 border-[#F4B400] bg-white p-8 text-center shadow-sm sm:p-10">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-[#071B4D]">
            {submittedApp ? "Application Submitted Successfully" : "You Have Already Applied"}
          </h1>
          <p className="mt-2 text-sm text-[#475569]">
            Your application for <strong className="text-[#071B4D]">{job.title}</strong> at{" "}
            {job.organisation_name} has been recorded.
          </p>

          <div className="mx-auto mt-6 max-w-sm border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-left text-sm">
            <div className="flex justify-between py-1">
              <span className="text-[#64748B]">Reference ID</span>
              <span className="font-mono font-bold text-[#071B4D]">
                {app.reference_id || app.id.slice(0, 8).toUpperCase()}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[#64748B]">Status</span>
              <span className="font-bold text-emerald-700">{app.status}</span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/candidate/applications">
              <button
                type="button"
                className="cursor-pointer bg-[#071B4D] px-6 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#F4B400] hover:text-[#071B4D]"
              >
                View Application Status
              </button>
            </Link>
            <Link to="/jobs">
              <Button variant="outline">Browse More Jobs</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] pb-16 pt-6 md:pt-8">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <Link
          to={`/jobs/${slug}`}
          className="mb-4 inline-flex items-center gap-1 text-xs font-bold text-[#071B4D] hover:text-[#2459A6]"
        >
          <ChevronLeft className="h-4 w-4" />
          Back to job details
        </Link>

        <div className="border border-[#E5E7EB] bg-white shadow-xs">
          {/* HORIZONTAL 5-STEP PROGRESS INDICATOR */}
          <div className="border-b border-[#E5E7EB] bg-[#F8FAFC] px-4 py-6 sm:px-8">
            <ol className="flex items-start justify-between gap-2 overflow-x-auto pb-1">
              {STEPS.map((step, idx) => {
                const completed = step.id < currentStep;
                const active = step.id === currentStep;
                return (
                  <li key={step.id} className="relative flex min-w-[68px] flex-1 flex-col items-center text-center">
                    {/* Connecting line */}
                    {idx > 0 && (
                      <span
                        aria-hidden="true"
                        className={`absolute right-1/2 top-3.5 h-[3px] w-full -translate-y-1/2 ${
                          step.id <= currentStep ? "bg-[#071B4D]" : "bg-[#CBD5E1]"
                        }`}
                      />
                    )}
                    <button
                      type="button"
                      disabled={step.id > currentStep}
                      onClick={() => step.id < currentStep && setCurrentStep(step.id)}
                      aria-current={active ? "step" : undefined}
                      className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                        completed
                          ? "cursor-pointer bg-[#F4B400] text-[#071B4D]"
                          : active
                            ? "bg-[#071B4D] text-white ring-4 ring-[#F4B400]/30"
                            : "bg-[#CBD5E1] text-[#475569]"
                      }`}
                    >
                      {completed ? <Check className="h-4 w-4" strokeWidth={2.5} /> : step.id}
                    </button>
                    <span
                      className={`mt-2 hidden text-[11px] font-semibold leading-tight sm:block ${
                        active ? "text-[#071B4D]" : completed ? "text-[#334155]" : "text-[#64748B]"
                      }`}
                    >
                      {step.label}
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className="mt-2 text-center text-xs font-bold text-[#071B4D] sm:hidden">
              Step {currentStep} of 5: {STEPS[currentStep - 1].label}
            </p>
          </div>

          {/* SELECTED JOB TITLE & LOCATION */}
          <div className="border-b border-[#E5E7EB] px-6 py-6 text-center sm:px-10">
            <h1 className="text-xl font-extrabold text-[#071B4D] sm:text-2xl">
              {job.title} – {job.city}
            </h1>
            <p className="mt-1 text-sm text-[#64748B]">
              {job.organisation_name} · {job.city}, {job.state}
            </p>
          </div>

          {/* STEP CONTENT */}
          <div className="px-6 py-8 sm:px-10">
            {stepError && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-2.5 border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{stepError}</span>
              </div>
            )}

            {/* STEP 1: SELECT YOUR RESUME */}
            {currentStep === 1 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-[#071B4D]">Select your resume</h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Upload a new resume (PDF, DOC, or DOCX, max 2 MB) or choose an existing one from your profile.
                  </p>
                </div>

                {/* Upload dropzone */}
                <div className="border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center">
                  <Upload className="mx-auto h-8 w-8 text-[#2459A6]" />
                  <p className="mt-2 text-sm font-semibold text-[#071B4D]">
                    Upload your resume
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">PDF, DOC, or DOCX up to 2 MB</p>
                  <input
                    ref={resumeInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx"
                    onChange={(e) => handleResumeFileChange(e.target.files?.[0] || null)}
                    className="sr-only"
                    id="resume-upload-input"
                  />
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => resumeInputRef.current?.click()}
                      className="cursor-pointer bg-[#071B4D] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[#F4B400] hover:text-[#071B4D]"
                    >
                      {newResumeFile ? "Replace File" : "Choose File"}
                    </button>
                  </div>
                  {resumeError && <p className="mt-3 text-xs font-semibold text-red-600">{resumeError}</p>}

                  {newResumeFile && (
                    <div className="mx-auto mt-4 flex max-w-md items-center justify-between gap-3 border border-[#CBD5E1] bg-white px-4 py-2.5 text-left">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <FileText className="h-5 w-5 shrink-0 text-[#2459A6]" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#071B4D]">
                            {newResumeFile.name}
                          </p>
                          <p className="text-xs text-[#64748B]">{formatBytes(newResumeFile.size)}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setNewResumeFile(null);
                          if (resumeInputRef.current) resumeInputRef.current.value = "";
                        }}
                        aria-label="Remove resume"
                        className="cursor-pointer p-1 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Existing uploaded resumes */}
                {existingResumes.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-[#071B4D]">
                      Or select an existing resume from your profile
                    </h3>
                    <div className="space-y-2">
                      {existingResumes.map((doc) => {
                        const checked = selectedResumeId === doc.id && !newResumeFile;
                        return (
                          <label
                            key={doc.id}
                            className={`flex cursor-pointer items-center justify-between border p-3.5 transition-colors ${
                              checked
                                ? "border-[#071B4D] bg-[#F0F4FA]"
                                : "border-[#E5E7EB] bg-white hover:border-[#94A3B8]"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <input
                                type="radio"
                                name="existing_resume"
                                checked={checked}
                                onChange={() => {
                                  setSelectedResumeId(doc.id);
                                  setNewResumeFile(null);
                                  setResumeError("");
                                }}
                                className="h-4 w-4 accent-[#071B4D]"
                              />
                              <FileText className="h-4 w-4 shrink-0 text-[#2459A6]" />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[#071B4D]">
                                  {doc.original_filename}
                                </p>
                                <p className="text-xs text-[#64748B]">
                                  {formatBytes(doc.file_size)}
                                  {doc.is_primary_resume ? " · Primary Resume" : ""}
                                </p>
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STEP 2: PERSONAL INFORMATION */}
            {currentStep === 2 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-[#071B4D]">Personal information</h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Fields marked with <span className="text-red-600">*</span> are required.
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Please refrain from using special characters (e.g. parentheses) in the name fields.
                  </p>
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">
                      First name (legal) <span className="text-red-600">*</span>
                    </label>
                    <Input
                      value={personalInfo.first_name_legal}
                      onChange={(e) => setPersonalInfo((p) => ({ ...p, first_name_legal: e.target.value }))}
                      placeholder="Enter legal first name"
                    />
                    {fieldErrors.first_name_legal && (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.first_name_legal}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">
                      First name (preferred)
                    </label>
                    <Input
                      value={personalInfo.first_name_preferred}
                      onChange={(e) => setPersonalInfo((p) => ({ ...p, first_name_preferred: e.target.value }))}
                      placeholder="Optional"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">Middle name</label>
                    <Input
                      value={personalInfo.middle_name}
                      onChange={(e) => setPersonalInfo((p) => ({ ...p, middle_name: e.target.value }))}
                      placeholder="Optional"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">
                      Last name <span className="text-red-600">*</span>
                    </label>
                    <Input
                      value={personalInfo.last_name}
                      onChange={(e) => setPersonalInfo((p) => ({ ...p, last_name: e.target.value }))}
                      placeholder="Enter last name"
                    />
                    {fieldErrors.last_name && (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.last_name}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">
                      Preferred email <span className="text-red-600">*</span>
                    </label>
                    <Input
                      type="email"
                      value={personalInfo.preferred_email}
                      onChange={(e) => setPersonalInfo((p) => ({ ...p, preferred_email: e.target.value }))}
                      placeholder="you@example.com"
                    />
                    {fieldErrors.preferred_email && (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.preferred_email}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">
                      Phone number <span className="text-red-600">*</span>
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={personalInfo.country_code}
                        onChange={(e) => setPersonalInfo((p) => ({ ...p, country_code: e.target.value }))}
                        aria-label="Country code"
                        className="h-10 w-28 shrink-0 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-[#071B4D]"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <Input
                        value={personalInfo.phone_number}
                        onChange={(e) =>
                          setPersonalInfo((p) => ({ ...p, phone_number: e.target.value.replace(/[^\d]/g, "") }))
                        }
                        placeholder="9876543210"
                      />
                    </div>
                    {fieldErrors.phone_number && (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.phone_number}</p>
                    )}
                  </div>
                </div>

                {/* Candidate Photo upload */}
                <div className="border-t border-[#E5E7EB] pt-5">
                  <label className="mb-1 block text-xs font-bold text-[#071B4D]">
                    Candidate Photo{" "}
                    <span className="font-normal text-[#64748B]">(optional)</span>
                  </label>
                  <p className="mb-3 text-xs text-[#64748B]">
                    Please upload a passport-size photograph with a plain background (JPG, PNG, or WEBP, max 1 MB).
                  </p>
                  <div className="flex flex-wrap items-center gap-4">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={(e) => handlePhotoFileChange(e.target.files?.[0] || null)}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex cursor-pointer items-center gap-2 border border-[#071B4D] bg-white px-4 py-2 text-xs font-bold text-[#071B4D] transition-colors hover:bg-[#071B4D] hover:text-white"
                    >
                      <ImageIcon className="h-4 w-4" />
                      {photoFile || existingPhotoId ? "Change Photo" : "Choose File"}
                    </button>

                    {photoPreviewUrl && (
                      <div className="flex items-center gap-3">
                        <img
                          src={photoPreviewUrl}
                          alt="Candidate preview"
                          className="h-14 w-14 rounded-md border border-[#CBD5E1] object-cover"
                        />
                        <div>
                          <p className="text-xs font-semibold text-[#071B4D]">{photoFile?.name}</p>
                          <button
                            type="button"
                            onClick={() => {
                              URL.revokeObjectURL(photoPreviewUrl);
                              setPhotoPreviewUrl("");
                              setPhotoFile(null);
                              if (photoInputRef.current) photoInputRef.current.value = "";
                            }}
                            className="cursor-pointer text-xs font-semibold text-red-600 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    )}

                    {!photoPreviewUrl && existingPhotoId && (
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-semibold text-[#071B4D]">
                          Using profile photo: {existingPhotoName}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setExistingPhotoId("");
                            setExistingPhotoName("");
                          }}
                          className="cursor-pointer text-xs font-semibold text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                  {photoError && <p className="mt-1.5 text-xs text-red-600">{photoError}</p>}
                  {fieldErrors.candidate_photo && (
                    <p className="mt-1.5 text-xs text-red-600">{fieldErrors.candidate_photo}</p>
                  )}
                </div>

                {/* Address */}
                <div className="grid gap-5 border-t border-[#E5E7EB] pt-5 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">
                      Address line 1 <span className="text-red-600">*</span>
                    </label>
                    <Input
                      value={personalInfo.address_line_1}
                      onChange={(e) => setPersonalInfo((p) => ({ ...p, address_line_1: e.target.value }))}
                      placeholder="House / Street / Locality"
                    />
                    {fieldErrors.address_line_1 && (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.address_line_1}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">
                      Country <span className="text-red-600">*</span>
                    </label>
                    <select
                      value={personalInfo.country}
                      onChange={(e) => setPersonalInfo((p) => ({ ...p, country: e.target.value }))}
                      className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#071B4D]"
                    >
                      <option value="India">India</option>
                      <option value="United States">United States</option>
                      <option value="United Kingdom">United Kingdom</option>
                      <option value="United Arab Emirates">United Arab Emirates</option>
                      <option value="Singapore">Singapore</option>
                      <option value="Australia">Australia</option>
                      <option value="Canada">Canada</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">Address line 2</label>
                    <Input
                      value={personalInfo.address_line_2}
                      onChange={(e) => setPersonalInfo((p) => ({ ...p, address_line_2: e.target.value }))}
                      placeholder="Apartment, suite, landmark (optional)"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">State / Province</label>
                    <Input
                      value={personalInfo.state}
                      onChange={(e) => setPersonalInfo((p) => ({ ...p, state: e.target.value }))}
                      placeholder="e.g. Telangana"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">City</label>
                    <Input
                      value={personalInfo.city}
                      onChange={(e) => setPersonalInfo((p) => ({ ...p, city: e.target.value }))}
                      placeholder="e.g. Hyderabad"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">Postal Code</label>
                    <Input
                      value={personalInfo.postal_code}
                      onChange={(e) => setPersonalInfo((p) => ({ ...p, postal_code: e.target.value }))}
                      placeholder="e.g. 500001"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: JOB SPECIFIC QUESTIONS */}
            {currentStep === 3 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-[#071B4D]">Job specific questions</h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Please answer the role-specific questions below to help the hiring team evaluate your fit.
                  </p>
                </div>

                {questions.length === 0 ? (
                  <div className="border border-[#E5E7EB] bg-[#F8FAFC] p-5 text-sm text-[#475569]">
                    No mandatory screening questions are configured for this posting. You may include an optional cover note below.
                  </div>
                ) : (
                  <div className="space-y-5">
                    {questions.map((q) => (
                      <div key={q.id} className="space-y-2 border-b border-[#E5E7EB] pb-5">
                        <label className="block text-sm font-bold text-[#071B4D]">
                          {q.label} {q.required && <span className="text-red-600">*</span>}
                        </label>

                        {q.type === "text" && (
                          <Input
                            value={(answers[q.id] as string) || ""}
                            placeholder={q.placeholder || "Enter your answer"}
                            onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          />
                        )}

                        {q.type === "textarea" && (
                          <Textarea
                            rows={3}
                            value={(answers[q.id] as string) || ""}
                            placeholder={q.placeholder || "Write your answer..."}
                            onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          />
                        )}

                        {q.type === "date" && (
                          <Input
                            type="date"
                            value={(answers[q.id] as string) || ""}
                            onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          />
                        )}

                        {q.type === "yes_no" && (
                          <div className="flex gap-4">
                            {["Yes", "No"].map((opt) => (
                              <label key={opt} className="flex cursor-pointer items-center gap-2 text-sm text-[#071B4D]">
                                <input
                                  type="radio"
                                  name={q.id}
                                  checked={answers[q.id] === opt}
                                  onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                                  className="h-4 w-4 accent-[#071B4D]"
                                />
                                {opt}
                              </label>
                            ))}
                          </div>
                        )}

                        {q.type === "single_select" && (
                          <select
                            value={(answers[q.id] as string) || ""}
                            onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#071B4D]"
                          >
                            <option value="">Select an option</option>
                            {(q.options || []).map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        )}

                        {q.type === "multi_select" && (
                          <div className="space-y-2">
                            {(q.options || []).map((opt) => {
                              const currentArr = Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : [];
                              const checked = currentArr.includes(opt);
                              return (
                                <label key={opt} className="flex cursor-pointer items-center gap-2 text-sm text-[#071B4D]">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      const next = e.target.checked
                                        ? [...currentArr, opt]
                                        : currentArr.filter((v) => v !== opt);
                                      setAnswers((prev) => ({ ...prev, [q.id]: next }));
                                    }}
                                    className="h-4 w-4 accent-[#071B4D]"
                                  />
                                  {opt}
                                </label>
                              );
                            })}
                          </div>
                        )}

                        {q.type === "file" && (
                          <div className="space-y-2">
                            <input
                              type="file"
                              accept=".pdf,.doc,.docx"
                              onChange={(e) =>
                                setQuestionFiles((prev) => ({
                                  ...prev,
                                  [q.id]: e.target.files?.[0] || null,
                                }))
                              }
                              className="text-sm text-[#475569]"
                            />
                            {questionFiles[q.id] && (
                              <p className="text-xs font-semibold text-emerald-700">
                                Selected: {questionFiles[q.id]?.name}
                              </p>
                            )}
                          </div>
                        )}

                        {fieldErrors[q.id] && (
                          <p className="text-xs font-semibold text-red-600">{fieldErrors[q.id]}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#071B4D]">
                    Cover note (Optional)
                  </label>
                  <Textarea
                    rows={4}
                    value={coverNote}
                    onChange={(e) => setCoverNote(e.target.value)}
                    placeholder="Share a brief note highlighting your subject expertise, achievements, or availability..."
                  />
                </div>
              </div>
            )}

            {/* STEP 4: ADDITIONAL INFORMATION */}
            {currentStep === 4 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-[#071B4D]">Additional information</h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Pre-filled from your ShikshaElite profile where available. You may refine any details for this application.
                  </p>
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">Education details</label>
                    <Textarea
                      rows={3}
                      value={additionalInfo.education_summary}
                      onChange={(e) => setAdditionalInfo((p) => ({ ...p, education_summary: e.target.value }))}
                      placeholder="Degree, Institution, Year of completion"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">Work experience</label>
                    <Textarea
                      rows={3}
                      value={additionalInfo.experience_summary}
                      onChange={(e) => setAdditionalInfo((p) => ({ ...p, experience_summary: e.target.value }))}
                      placeholder="Role, School/Institution, Duration"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">Skills</label>
                    <Input
                      value={additionalInfo.skills}
                      onChange={(e) => setAdditionalInfo((p) => ({ ...p, skills: e.target.value }))}
                      placeholder="e.g. CBSE Pedagogy, Physics, Lab Management"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">Certifications</label>
                    <Input
                      value={additionalInfo.certifications}
                      onChange={(e) => setAdditionalInfo((p) => ({ ...p, certifications: e.target.value }))}
                      placeholder="e.g. CTET, B.Ed, Google Certified Educator"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">LinkedIn profile</label>
                    <Input
                      value={additionalInfo.linkedin_url}
                      onChange={(e) => setAdditionalInfo((p) => ({ ...p, linkedin_url: e.target.value }))}
                      placeholder="https://linkedin.com/in/yourprofile"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">Portfolio URL</label>
                    <Input
                      value={additionalInfo.portfolio_url}
                      onChange={(e) => setAdditionalInfo((p) => ({ ...p, portfolio_url: e.target.value }))}
                      placeholder="https://yourportfolio.com"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">Notice period</label>
                    <Input
                      value={additionalInfo.notice_period}
                      onChange={(e) => setAdditionalInfo((p) => ({ ...p, notice_period: e.target.value }))}
                      placeholder="e.g. Immediate, 30 days, 60 days"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">
                      Expected salary (INR)
                    </label>
                    <Input
                      value={additionalInfo.expected_salary}
                      onChange={(e) => setAdditionalInfo((p) => ({ ...p, expected_salary: e.target.value }))}
                      placeholder="e.g. 55000 / month or 7 LPA"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#071B4D]">
                      Additional supporting document (Optional)
                    </label>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx"
                      onChange={(e) => setAdditionalDocFile(e.target.files?.[0] || null)}
                      className="text-sm text-[#475569]"
                    />
                    {additionalDocFile && (
                      <p className="mt-1 text-xs font-semibold text-emerald-700">
                        Attached: {additionalDocFile.name} ({formatBytes(additionalDocFile.size)})
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5: REVIEW AND SUBMIT */}
            {currentStep === 5 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-[#071B4D]">Review and submit</h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Please review all information carefully before submitting your application.
                  </p>
                </div>

                {/* Resume Review */}
                <section className="border border-[#E5E7EB] p-5">
                  <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
                    <h3 className="text-sm font-bold text-[#071B4D]">1. Resume</h3>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#2459A6] hover:underline"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>
                  </div>
                  <p className="mt-3 text-sm text-[#334155]">
                    {newResumeFile
                      ? `${newResumeFile.name} (${formatBytes(newResumeFile.size)})`
                      : existingResumes.find((r) => r.id === selectedResumeId)?.original_filename || "Selected"}
                  </p>
                </section>

                {/* Personal Info Review */}
                <section className="border border-[#E5E7EB] p-5">
                  <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
                    <h3 className="text-sm font-bold text-[#071B4D]">2. Personal Information</h3>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(2)}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#2459A6] hover:underline"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>
                  </div>
                  <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-start">
                    {photoPreviewUrl && (
                      <img
                        src={photoPreviewUrl}
                        alt="Candidate"
                        className="h-16 w-16 shrink-0 rounded-md border border-[#CBD5E1] object-cover"
                      />
                    )}
                    <dl className="grid flex-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-xs text-[#64748B]">Full Legal Name</dt>
                        <dd className="font-semibold text-[#071B4D]">
                          {[personalInfo.first_name_legal, personalInfo.middle_name, personalInfo.last_name]
                            .filter(Boolean)
                            .join(" ")}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Email</dt>
                        <dd className="font-semibold text-[#071B4D]">{personalInfo.preferred_email}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Phone</dt>
                        <dd className="font-semibold text-[#071B4D]">
                          {personalInfo.country_code} {personalInfo.phone_number}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Location</dt>
                        <dd className="font-semibold text-[#071B4D]">
                          {[personalInfo.city, personalInfo.state, personalInfo.country].filter(Boolean).join(", ")}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </section>

                {/* Questions Review */}
                <section className="border border-[#E5E7EB] p-5">
                  <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
                    <h3 className="text-sm font-bold text-[#071B4D]">3. Job Specific Answers</h3>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(3)}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#2459A6] hover:underline"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>
                  </div>
                  <div className="mt-3 space-y-2 text-sm text-[#334155]">
                    {questions.length === 0 && !coverNote && <p className="text-[#64748B]">No answers provided.</p>}
                    {questions.map((q) => (
                      <div key={q.id}>
                        <p className="text-xs font-bold text-[#64748B]">{q.label}</p>
                        <p className="font-medium text-[#071B4D]">
                          {q.type === "file"
                            ? questionFiles[q.id]?.name || "—"
                            : Array.isArray(answers[q.id])
                              ? (answers[q.id] as string[]).join(", ")
                              : (answers[q.id] as string) || "—"}
                        </p>
                      </div>
                    ))}
                    {coverNote && (
                      <div>
                        <p className="text-xs font-bold text-[#64748B]">Cover Note</p>
                        <p className="whitespace-pre-line">{coverNote}</p>
                      </div>
                    )}
                  </div>
                </section>

                {/* Additional Info Review */}
                <section className="border border-[#E5E7EB] p-5">
                  <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
                    <h3 className="text-sm font-bold text-[#071B4D]">4. Additional Information</h3>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(4)}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#2459A6] hover:underline"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>
                  </div>
                  <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-[#64748B]">Notice Period</dt>
                      <dd className="font-medium text-[#071B4D]">{additionalInfo.notice_period || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#64748B]">Expected Salary</dt>
                      <dd className="font-medium text-[#071B4D]">{additionalInfo.expected_salary || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#64748B]">Skills</dt>
                      <dd className="font-medium text-[#071B4D]">{additionalInfo.skills || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#64748B]">Certifications</dt>
                      <dd className="font-medium text-[#071B4D]">{additionalInfo.certifications || "—"}</dd>
                    </div>
                  </dl>
                </section>

                {/* Declaration checkbox */}
                <label className="flex cursor-pointer items-start gap-3 border border-[#CBD5E1] bg-[#F8FAFC] p-4 text-sm text-[#334155]">
                  <input
                    type="checkbox"
                    checked={declarationAccepted}
                    onChange={(e) => setDeclarationAccepted(e.target.checked)}
                    className="mt-1 h-4 w-4 shrink-0 accent-[#071B4D]"
                  />
                  <span>
                    I declare that the information provided in this application is accurate and complete. I consent to ShikshaElite sharing my profile and application documents with{" "}
                    <strong className="text-[#071B4D]">{job.organisation_name}</strong> for recruitment purposes in accordance with the{" "}
                    <Link to="/privacy" className="text-[#2459A6] underline">
                      Privacy Policy
                    </Link>
                    .
                  </span>
                </label>
              </div>
            )}

            {/* STEP NAVIGATION CONTROLS */}
            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#E5E7EB] pt-6">
              {currentStep > 1 ? (
                <Button type="button" variant="outline" onClick={handleBack} disabled={isSubmitting}>
                  Previous
                </Button>
              ) : (
                <Link to={`/jobs/${slug}`}>
                  <Button type="button" variant="outline">
                    Cancel
                  </Button>
                </Link>
              )}

              {currentStep < 5 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="cursor-pointer bg-[#071B4D] px-8 py-3 text-xs font-bold uppercase tracking-[0.15em] text-white transition-colors hover:bg-[#F4B400] hover:text-[#071B4D]"
                >
                  Save &amp; Continue →
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSubmit}
                  className="inline-flex cursor-pointer items-center gap-2 bg-[#F4B400] px-8 py-3 text-xs font-bold uppercase tracking-[0.15em] text-[#071B4D] transition-colors hover:bg-[#071B4D] hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isSubmitting ? "Submitting Application..." : "Submit Application"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
