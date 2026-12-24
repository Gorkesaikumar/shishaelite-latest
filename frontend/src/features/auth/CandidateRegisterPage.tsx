import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Briefcase,
  Check,
  CheckCircle2,
  Edit3,
  FileText,
  GraduationCap,
  Loader2,
  Printer,
  Trash2,
  Upload,
} from "lucide-react";
import { setAccessToken } from "@/lib/api/client";
import { useAuth } from "@/app/providers/AuthProvider";
import { CityAreaSelector } from "@/components/candidates/CityAreaSelector";
import {
  checkCandidateDuplicate,
  fetchRegistrationOptions,
  submitTeacherRegistration,
  type RegistrationOptions,
  type SelectedLocationPreference,
  type TeacherRegistrationResponse,
} from "@/features/candidates/teacherRegistrationApi";

const STEPS = [
  { num: 1, label: "Personal Info" },
  { num: 2, label: "Category" },
  { num: 3, label: "Experience" },
  { num: 4, label: "Qualifications" },
  { num: 5, label: "Preferences" },
  { num: 6, label: "Review & Submit" },
  { num: 7, label: "Confirmation" },
];

const FALLBACK_STATES = [
  "Andhra Pradesh", "Bihar", "Chhattisgarh", "Delhi", "Goa", "Gujarat",
  "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala",
  "Madhya Pradesh", "Maharashtra", "Odisha", "Punjab", "Rajasthan",
  "Tamil Nadu", "Telangana", "Uttar Pradesh", "Uttarakhand", "West Bengal",
];

const INDIAN_MOBILE_RE = /^(?:\+91[\-\s]?|0)?[6-9]\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FormState {
  // Step 1
  full_name: string;
  date_of_birth: string;
  gender: string;
  email: string;
  mobile_number: string;
  whatsapp_number: string;
  same_as_mobile: boolean;
  current_city: string;
  current_state: string;
  linkedin_url: string;
  password: string;
  // Step 2
  candidate_category: "" | "FRESHER" | "EXPERIENCED";
  // Step 3 (Experienced only)
  total_experience_range: string;
  previous_institution: string;
  previous_designation: string;
  classes_previously_taught: string[];
  subjects_previously_taught: string[];
  last_drawn_salary: string;
  reason_for_leaving: string;
  // Step 4 (Shared once)
  highest_qualification: string;
  university_name: string;
  degree_and_specialization: string;
  passing_year: string;
  marks_value: string;
  marks_scale: "PERCENTAGE" | "CGPA";
  pg_degree: string;
  pg_specialization: string;
  pg_institution: string;
  pg_year: string;
  teaching_qualification_status: string;
  teaching_qualification_name: string;
  teaching_qualification_institution: string;
  teaching_qualification_year: string;
  additional_certifications: string;
  eligibility_certificates: string[];
  eligibility_certificate_details: Record<
    string,
    { subject: string; year: string; score_or_validity: string }
  >;
  // Step 5 (Shared once)
  opportunities_interested_in: string[];
  preferred_subjects: string[];
  preferred_curricula: string[];
  location_preferences: SelectedLocationPreference[];
  willing_to_relocate: "YES" | "NO" | "DEPENDS" | "";
  expected_monthly_salary: string;
  joining_availability: string;
  languages_known: string[];
  additional_info: string;
  // Step 6
  declaration_accepted: boolean;
  recruitment_consent_accepted: boolean;
  contact_permission_accepted: boolean;
}

const INITIAL_FORM: FormState = {
  full_name: "",
  date_of_birth: "",
  gender: "",
  email: "",
  mobile_number: "",
  whatsapp_number: "",
  same_as_mobile: false,
  current_city: "",
  current_state: "",
  linkedin_url: "",
  password: "",
  candidate_category: "",
  total_experience_range: "",
  previous_institution: "",
  previous_designation: "",
  classes_previously_taught: [],
  subjects_previously_taught: [],
  last_drawn_salary: "",
  reason_for_leaving: "",
  highest_qualification: "",
  university_name: "",
  degree_and_specialization: "",
  passing_year: "",
  marks_value: "",
  marks_scale: "PERCENTAGE",
  pg_degree: "",
  pg_specialization: "",
  pg_institution: "",
  pg_year: "",
  teaching_qualification_status: "",
  teaching_qualification_name: "",
  teaching_qualification_institution: "",
  teaching_qualification_year: "",
  additional_certifications: "",
  eligibility_certificates: [],
  eligibility_certificate_details: {},
  opportunities_interested_in: [],
  preferred_subjects: [],
  preferred_curricula: [],
  location_preferences: [],
  willing_to_relocate: "",
  expected_monthly_salary: "",
  joining_availability: "",
  languages_known: [],
  additional_info: "",
  declaration_accepted: false,
  recruitment_consent_accepted: false,
  contact_permission_accepted: false,
};

function FieldLabel({
  children,
  required,
}: {
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <label className="mb-1.5 block text-sm font-semibold text-[#1C2430]">
      {children} {required && <span className="text-red-600">*</span>}
    </label>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="mt-1 flex items-center gap-1 text-xs font-medium text-red-600">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

function ChipMultiSelect({
  options,
  selected,
  onToggle,
}: {
  options: string[];
  selected: string[];
  onToggle: (val: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const active = selected.includes(opt);
        return (
          <button
            key={opt}
            type="button"
            onClick={() => onToggle(opt)}
            aria-pressed={active}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              active
                ? "border-[#1769AA] bg-[#1769AA] text-white"
                : "border-slate-300 bg-white text-[#1C2430] hover:border-[#1769AA] hover:text-[#1769AA]"
            }`}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

const INPUT_CLASS =
  "h-11 w-full rounded-md border border-slate-300 bg-white px-3.5 text-sm text-[#1C2430] placeholder:text-[#697386] focus:border-[#1769AA] focus:outline-none focus:ring-2 focus:ring-[#1769AA]/20";

export function CandidateRegisterPage() {
  const navigate = useNavigate();
  const { user, refetchUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [options, setOptions] = useState<RegistrationOptions | null>(null);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [duplicateWarning, setDuplicateWarning] = useState("");
  const [customLanguage, setCustomLanguage] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeError, setResumeError] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");
  const [confirmation, setConfirmation] =
    useState<TeacherRegistrationResponse | null>(null);

  useEffect(() => {
    if (user?.role === "CANDIDATE" && !confirmation) {
      navigate("/candidate/dashboard", { replace: true });
    }
  }, [user, navigate, confirmation]);

  useEffect(() => {
    fetchRegistrationOptions()
      .then(setOptions)
      .catch(() => {});
  }, []);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const toggleMulti = (
    key:
      | "classes_previously_taught"
      | "subjects_previously_taught"
      | "opportunities_interested_in"
      | "preferred_subjects"
      | "preferred_curricula"
      | "languages_known",
    val: string
  ) => {
    const current = form[key];
    const next = current.includes(val)
      ? current.filter((v) => v !== val)
      : [...current, val];
    update(key, next);
  };

  const toggleCertificate = (cert: string) => {
    if (cert === "None") {
      update(
        "eligibility_certificates",
        form.eligibility_certificates.includes("None") ? [] : ["None"]
      );
      return;
    }
    const withoutNone = form.eligibility_certificates.filter((c) => c !== "None");
    const next = withoutNone.includes(cert)
      ? withoutNone.filter((c) => c !== cert)
      : [...withoutNone, cert];
    update("eligibility_certificates", next);
  };

  const selectCategory = (cat: "FRESHER" | "EXPERIENCED") => {
    setForm((prev) => ({
      ...prev,
      candidate_category: cat,
      // Clear experience-only fields if switching back to Fresher
      ...(cat === "FRESHER"
        ? {
            total_experience_range: "",
            previous_institution: "",
            previous_designation: "",
            classes_previously_taught: [],
            subjects_previously_taught: [],
            last_drawn_salary: "",
            reason_for_leaving: "",
          }
        : {}),
    }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.candidate_category;
      return next;
    });
  };

  const handleDuplicateCheck = async () => {
    if (!EMAIL_RE.test(form.email) && !INDIAN_MOBILE_RE.test(form.mobile_number)) {
      return;
    }
    try {
      const res = await checkCandidateDuplicate(form.email, form.mobile_number);
      if (res.email_exists && res.mobile_exists) {
        setDuplicateWarning(
          "An account with this email and mobile number already exists. Please log in instead."
        );
      } else if (res.email_exists) {
        setDuplicateWarning("This email address is already registered. Please log in.");
      } else if (res.mobile_exists) {
        setDuplicateWarning("This mobile number is already registered.");
      } else {
        setDuplicateWarning("");
      }
    } catch {
      // Ignore transient check failure; backend validates on submit
    }
  };

  const handleResumeChange = (file: File | null) => {
    setResumeError("");
    if (!file) {
      setResumeFile(null);
      return;
    }
    const maxBytes = options?.limits.max_resume_size_bytes ?? 5 * 1024 * 1024;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setResumeError("Only PDF resumes are accepted.");
      return;
    }
    if (file.size > maxBytes) {
      setResumeError("Resume file size must not exceed 5 MB.");
      return;
    }
    setResumeFile(file);
  };

  const validateStep = (targetStep: number): boolean => {
    const e: Record<string, string> = {};

    if (targetStep === 1) {
      if (form.full_name.trim().length < 2) e.full_name = "Full name is required.";
      if (!form.date_of_birth) e.date_of_birth = "Date of birth is required.";
      if (!form.gender) e.gender = "Please select your gender.";
      if (!EMAIL_RE.test(form.email.trim())) e.email = "Enter a valid email address.";
      if (!INDIAN_MOBILE_RE.test(form.mobile_number.trim())) {
        e.mobile_number = "Enter a valid 10-digit Indian mobile number.";
      }
      const wa = form.same_as_mobile ? form.mobile_number : form.whatsapp_number;
      if (!INDIAN_MOBILE_RE.test(wa.trim())) {
        e.whatsapp_number = "Enter a valid 10-digit WhatsApp number.";
      }
      if (!form.current_city.trim()) e.current_city = "Current city is required.";
      if (!form.current_state.trim()) e.current_state = "Please select your current state.";
      if (form.linkedin_url.trim()) {
        try {
          new URL(form.linkedin_url.trim());
        } catch {
          e.linkedin_url = "Enter a valid LinkedIn URL (https://...).";
        }
      }
      if (form.password.length < 8) {
        e.password = "Password must be at least 8 characters.";
      }
    }

    if (targetStep === 2) {
      if (!form.candidate_category) {
        e.candidate_category = "Please choose Fresher or Experienced to continue.";
      }
    }

    if (targetStep === 3 && form.candidate_category === "EXPERIENCED") {
      if (!form.total_experience_range)
        e.total_experience_range = "Select your total teaching experience.";
      if (!form.previous_institution.trim())
        e.previous_institution = "Previous school / institution name is required.";
      if (!form.previous_designation)
        e.previous_designation = "Select your previous designation.";
      if (form.classes_previously_taught.length === 0)
        e.classes_previously_taught = "Select at least one class level taught.";
      if (form.subjects_previously_taught.length === 0)
        e.subjects_previously_taught = "Select at least one subject previously taught.";
      if (form.last_drawn_salary && Number(form.last_drawn_salary) < 0) {
        e.last_drawn_salary = "Salary cannot be negative.";
      }
    }

    if (targetStep === 4) {
      if (!form.highest_qualification)
        e.highest_qualification = "Select your highest qualification.";
      if (!form.university_name.trim())
        e.university_name = "University / College name is required.";
      if (!form.degree_and_specialization.trim())
        e.degree_and_specialization = "Degree and specialization is required.";
      const yr = Number(form.passing_year);
      if (!form.passing_year || Number.isNaN(yr) || yr < 1960 || yr > 2035) {
        e.passing_year = "Enter a valid 4-digit year (1960–2035).";
      }
      const mk = Number(form.marks_value);
      if (!form.marks_value || Number.isNaN(mk) || mk < 0) {
        e.marks_value = "Enter a valid Percentage / CGPA.";
      } else if (form.marks_scale === "PERCENTAGE" && mk > 100) {
        e.marks_value = "Percentage cannot exceed 100.";
      } else if (form.marks_scale === "CGPA" && mk > 10) {
        e.marks_value = "CGPA cannot exceed 10.";
      }
      if (!form.teaching_qualification_status) {
        e.teaching_qualification_status = "Select your teaching qualification status.";
      }
      if (form.eligibility_certificates.length === 0) {
        e.eligibility_certificates = "Select applicable certificate(s) or None.";
      }
    }

    if (targetStep === 5) {
      if (form.opportunities_interested_in.length === 0) {
        e.opportunities_interested_in = "Select at least one opportunity.";
      }
      if (form.preferred_subjects.length === 0) {
        e.preferred_subjects = "Select at least one preferred subject.";
      }
      if (form.preferred_curricula.length === 0) {
        e.preferred_curricula = "Select at least one curriculum.";
      }
      if (form.location_preferences.length === 0) {
        e.location_preferences = "Select at least one preferred city.";
      }
      if (!form.willing_to_relocate) {
        e.willing_to_relocate = "Select your relocation preference.";
      }
      const sal = Number(form.expected_monthly_salary);
      if (!form.expected_monthly_salary || Number.isNaN(sal) || sal < 0) {
        e.expected_monthly_salary = "Enter a valid non-negative expected monthly salary.";
      }
      if (!form.joining_availability) {
        e.joining_availability = "Select your joining availability.";
      }
      if (form.languages_known.length === 0) {
        e.languages_known = "Select or add at least one language known.";
      }
    }

    if (targetStep === 6) {
      if (!resumeFile) {
        setResumeError("Please upload your updated resume in PDF format.");
        e.resume = "Resume required.";
      }
      if (!form.declaration_accepted) {
        e.declaration_accepted = "Please confirm the candidate declaration.";
      }
      if (!form.recruitment_consent_accepted) {
        e.recruitment_consent_accepted = "Recruitment consent is required.";
      }
      if (!form.contact_permission_accepted) {
        e.contact_permission_accepted = "Contact permission is required.";
      }
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const goNext = () => {
    if (!validateStep(step)) return;
    if (step === 2 && form.candidate_category === "FRESHER") {
      setStep(4); // Skip Professional Experience for Freshers
    } else {
      setStep((s) => Math.min(s + 1, 6));
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goBack = () => {
    if (step === 4 && form.candidate_category === "FRESHER") {
      setStep(2);
    } else {
      setStep((s) => Math.max(s - 1, 1));
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async () => {
    if (submitting || !validateStep(6) || !resumeFile) return;
    setServerError("");
    setSubmitting(true);
    setUploadProgress(10);

    try {
      const payload = {
        full_name: form.full_name.trim(),
        date_of_birth: form.date_of_birth,
        gender: form.gender,
        email: form.email.trim(),
        mobile_number: form.mobile_number.trim(),
        whatsapp_number: (form.same_as_mobile
          ? form.mobile_number
          : form.whatsapp_number
        ).trim(),
        current_city: form.current_city.trim(),
        current_state: form.current_state.trim(),
        linkedin_url: form.linkedin_url.trim(),
        password: form.password,
        candidate_category: form.candidate_category,
        total_experience_range:
          form.candidate_category === "EXPERIENCED" ? form.total_experience_range : "",
        previous_institution:
          form.candidate_category === "EXPERIENCED" ? form.previous_institution.trim() : "",
        previous_designation:
          form.candidate_category === "EXPERIENCED" ? form.previous_designation : "",
        classes_previously_taught:
          form.candidate_category === "EXPERIENCED" ? form.classes_previously_taught : [],
        subjects_previously_taught:
          form.candidate_category === "EXPERIENCED" ? form.subjects_previously_taught : [],
        last_drawn_salary:
          form.candidate_category === "EXPERIENCED" && form.last_drawn_salary
            ? Number(form.last_drawn_salary)
            : null,
        reason_for_leaving:
          form.candidate_category === "EXPERIENCED" ? form.reason_for_leaving.trim() : "",
        highest_qualification: form.highest_qualification,
        university_name: form.university_name.trim(),
        degree_and_specialization: form.degree_and_specialization.trim(),
        passing_year: Number(form.passing_year),
        marks_value: Number(form.marks_value),
        marks_scale: form.marks_scale,
        pg_degree: form.pg_degree.trim(),
        pg_specialization: form.pg_specialization.trim(),
        pg_institution: form.pg_institution.trim(),
        pg_year: form.pg_year ? Number(form.pg_year) : null,
        teaching_qualification_status: form.teaching_qualification_status,
        teaching_qualification_name: form.teaching_qualification_name.trim(),
        teaching_qualification_institution: form.teaching_qualification_institution.trim(),
        teaching_qualification_year: form.teaching_qualification_year
          ? Number(form.teaching_qualification_year)
          : null,
        additional_certifications: form.additional_certifications.trim(),
        eligibility_certificates: form.eligibility_certificates,
        eligibility_certificate_details: form.eligibility_certificate_details,
        opportunities_interested_in: form.opportunities_interested_in,
        preferred_subjects: form.preferred_subjects,
        preferred_curricula: form.preferred_curricula,
        location_preferences: form.location_preferences.map((lp) => ({
          city_id: lp.city_id,
          other_city_name: lp.other_city_name,
          area_ids: lp.area_ids,
          any_area: lp.any_area,
          other_area_text: lp.other_area_text,
        })),
        willing_to_relocate: form.willing_to_relocate,
        expected_monthly_salary: Number(form.expected_monthly_salary),
        joining_availability: form.joining_availability,
        languages_known: form.languages_known,
        additional_info: form.additional_info.trim(),
        declaration_accepted: form.declaration_accepted,
        recruitment_consent_accepted: form.recruitment_consent_accepted,
        contact_permission_accepted: form.contact_permission_accepted,
      };

      const res = await submitTeacherRegistration(payload, resumeFile, (pct) =>
        setUploadProgress(pct)
      );
      if (res.access) setAccessToken(res.access);
      setConfirmation(res);
      setStep(7);
      await refetchUser();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      const data = err?.response?.data;
      setServerError(
        data?.detail ||
          data?.message ||
          (data ? JSON.stringify(data) : "Registration failed. Please review your entries.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const showTeachingDetails =
    form.teaching_qualification_status &&
    !["No teaching qualification", "Not applicable"].includes(
      form.teaching_qualification_status
    );

  const statesList = options?.indian_states ?? FALLBACK_STATES;

  return (
    <div className="min-h-screen bg-[#F0F1F3]">
      {/* Corporate Application Sub-Header */}
      <div className="bg-[#10264D] text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#E5AC20]">
              Teacher Talent Network
            </p>
            <h1 className="mt-0.5 text-lg font-bold tracking-tight sm:text-xl">
              Educator Registration Application
            </h1>
          </div>
          <Link
            to="/candidate/login"
            className="text-xs font-semibold text-blue-100 hover:text-[#E5AC20] sm:text-sm"
          >
            Already registered? Sign In →
          </Link>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        {/* Centered Corporate Card */}
        <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
          {/* Horizontal 7-Stage Progress Tracker */}
          <div className="border-b border-slate-200 px-4 py-5 sm:px-8">
            <div className="overflow-x-auto pb-1">
              <ol className="flex min-w-[620px] items-center justify-between">
                {STEPS.map((s, idx) => {
                  const isSkipped =
                    s.num === 3 && form.candidate_category === "FRESHER";
                  const isCompleted =
                    !isSkipped && (step > s.num || step === 7);
                  const isCurrent = step === s.num && step !== 7;
                  return (
                    <li
                      key={s.num}
                      className="relative flex flex-1 flex-col items-center"
                    >
                      {idx < STEPS.length - 1 && (
                        <div
                          className={`absolute left-1/2 top-4 h-[2px] w-full ${
                            isCompleted ? "bg-[#1769AA]" : "bg-slate-200"
                          }`}
                        />
                      )}
                      <div
                        className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors ${
                          isCompleted
                            ? "border-[#1769AA] bg-[#1769AA] text-white"
                            : isCurrent
                              ? "border-[#10264D] bg-[#10264D] text-[#E5AC20]"
                              : isSkipped
                                ? "border-dashed border-slate-300 bg-slate-50 text-slate-400"
                                : "border-slate-300 bg-white text-[#697386]"
                        }`}
                      >
                        {isCompleted ? <Check className="h-4 w-4" /> : s.num}
                      </div>
                      <span
                        className={`mt-2 text-center text-[11px] font-semibold ${
                          isCurrent
                            ? "text-[#10264D]"
                            : isCompleted
                              ? "text-[#1769AA]"
                              : "text-[#697386]"
                        }`}
                      >
                        {s.label}
                        {isSkipped && (
                          <span className="block text-[9px] font-normal">(Skipped)</span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          <div className="p-5 sm:p-8 lg:p-10">
            {/* STEP 1: PERSONAL INFORMATION */}
            {step === 1 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-[#10264D]">
                    Personal Information
                  </h2>
                  <p className="mt-1 text-sm text-[#697386]">
                    Fields marked with <span className="text-red-600">*</span> are required.
                  </p>
                </div>

                {duplicateWarning && (
                  <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{duplicateWarning}</span>
                  </div>
                )}

                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <FieldLabel required>Full Name</FieldLabel>
                    <input
                      className={INPUT_CLASS}
                      placeholder="Enter your full legal name"
                      value={form.full_name}
                      onChange={(e) => update("full_name", e.target.value)}
                    />
                    <FieldError message={errors.full_name} />
                  </div>

                  <div>
                    <FieldLabel required>Date of Birth</FieldLabel>
                    <input
                      type="date"
                      className={INPUT_CLASS}
                      value={form.date_of_birth}
                      onChange={(e) => update("date_of_birth", e.target.value)}
                    />
                    <FieldError message={errors.date_of_birth} />
                  </div>

                  <div>
                    <FieldLabel required>Gender</FieldLabel>
                    <select
                      className={INPUT_CLASS}
                      value={form.gender}
                      onChange={(e) => update("gender", e.target.value)}
                    >
                      <option value="">Select gender</option>
                      {(options?.genders ?? [
                        { value: "MALE", label: "Male" },
                        { value: "FEMALE", label: "Female" },
                        { value: "OTHER", label: "Other" },
                        { value: "PREFER_NOT_TO_SAY", label: "Prefer not to say" },
                      ]).map((g) => (
                        <option key={g.value} value={g.value}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                    <FieldError message={errors.gender} />
                  </div>

                  <div>
                    <FieldLabel required>Email Address</FieldLabel>
                    <input
                      type="email"
                      className={INPUT_CLASS}
                      placeholder="you@example.com"
                      value={form.email}
                      onBlur={handleDuplicateCheck}
                      onChange={(e) => update("email", e.target.value)}
                    />
                    <FieldError message={errors.email} />
                  </div>

                  <div>
                    <FieldLabel required>Mobile Number</FieldLabel>
                    <input
                      type="tel"
                      className={INPUT_CLASS}
                      placeholder="10-digit Indian mobile number"
                      value={form.mobile_number}
                      onBlur={handleDuplicateCheck}
                      onChange={(e) => {
                        const val = e.target.value;
                        update("mobile_number", val);
                        if (form.same_as_mobile) update("whatsapp_number", val);
                      }}
                    />
                    <FieldError message={errors.mobile_number} />
                  </div>

                  <div className="sm:col-span-2">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <label className="text-sm font-semibold text-[#1C2430]">
                        WhatsApp Number <span className="text-red-600">*</span>
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#1769AA]">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[#1769AA]"
                          checked={form.same_as_mobile}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setForm((prev) => ({
                              ...prev,
                              same_as_mobile: checked,
                              whatsapp_number: checked
                                ? prev.mobile_number
                                : prev.whatsapp_number,
                            }));
                          }}
                        />
                        Same as Mobile Number
                      </label>
                    </div>
                    <input
                      type="tel"
                      className={INPUT_CLASS}
                      disabled={form.same_as_mobile}
                      placeholder="10-digit WhatsApp number"
                      value={
                        form.same_as_mobile ? form.mobile_number : form.whatsapp_number
                      }
                      onChange={(e) => update("whatsapp_number", e.target.value)}
                    />
                    <FieldError message={errors.whatsapp_number} />
                  </div>

                  <div>
                    <FieldLabel required>Current City</FieldLabel>
                    <input
                      className={INPUT_CLASS}
                      placeholder="e.g. Bengaluru"
                      value={form.current_city}
                      onChange={(e) => update("current_city", e.target.value)}
                    />
                    <FieldError message={errors.current_city} />
                  </div>

                  <div>
                    <FieldLabel required>Current State</FieldLabel>
                    <select
                      className={INPUT_CLASS}
                      value={form.current_state}
                      onChange={(e) => update("current_state", e.target.value)}
                    >
                      <option value="">Select state</option>
                      {statesList.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <FieldError message={errors.current_state} />
                  </div>

                  <div>
                    <FieldLabel>LinkedIn Profile URL (optional)</FieldLabel>
                    <input
                      type="url"
                      className={INPUT_CLASS}
                      placeholder="https://linkedin.com/in/yourprofile"
                      value={form.linkedin_url}
                      onChange={(e) => update("linkedin_url", e.target.value)}
                    />
                    <FieldError message={errors.linkedin_url} />
                  </div>

                  <div>
                    <FieldLabel required>Create Portal Password</FieldLabel>
                    <input
                      type="password"
                      className={INPUT_CLASS}
                      placeholder="Minimum 8 characters"
                      value={form.password}
                      onChange={(e) => update("password", e.target.value)}
                    />
                    <FieldError message={errors.password} />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: CANDIDATE CATEGORY */}
            {step === 2 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-[#10264D]">
                    Candidate Category
                  </h2>
                  <p className="mt-1 text-sm text-[#697386]">
                    Are you a Fresher or Experienced Candidate? Please choose one option to continue.
                  </p>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => selectCategory("FRESHER")}
                    aria-pressed={form.candidate_category === "FRESHER"}
                    className={`flex cursor-pointer flex-col items-start rounded-lg border-2 p-6 text-left transition-all ${
                      form.candidate_category === "FRESHER"
                        ? "border-[#1769AA] bg-[#F0F7FC] ring-2 ring-[#1769AA]/20"
                        : "border-slate-200 bg-white hover:border-[#1769AA]/60"
                    }`}
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#10264D]/10 text-[#10264D]">
                      <GraduationCap className="h-6 w-6" />
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-[#10264D]">Fresher</h3>
                    <p className="mt-1.5 text-sm leading-6 text-[#697386]">
                      No previous professional teaching experience. Continue directly to academic qualifications.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectCategory("EXPERIENCED")}
                    aria-pressed={form.candidate_category === "EXPERIENCED"}
                    className={`flex cursor-pointer flex-col items-start rounded-lg border-2 p-6 text-left transition-all ${
                      form.candidate_category === "EXPERIENCED"
                        ? "border-[#1769AA] bg-[#F0F7FC] ring-2 ring-[#1769AA]/20"
                        : "border-slate-200 bg-white hover:border-[#1769AA]/60"
                    }`}
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E5AC20]/20 text-[#10264D]">
                      <Briefcase className="h-6 w-6" />
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-[#10264D]">Experienced</h3>
                    <p className="mt-1.5 text-sm leading-6 text-[#697386]">
                      Has previous professional experience. Continue to professional experience details.
                    </p>
                  </button>
                </div>

                <FieldError message={errors.candidate_category} />
              </div>
            )}

            {/* STEP 3: PROFESSIONAL EXPERIENCE (Experienced Only) */}
            {step === 3 && form.candidate_category === "EXPERIENCED" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-[#10264D]">
                    Professional Experience
                  </h2>
                  <p className="mt-1 text-sm text-[#697386]">
                    Tell us about your previous teaching or academic leadership role.
                  </p>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <FieldLabel required>Total Teaching Experience</FieldLabel>
                    <select
                      className={INPUT_CLASS}
                      value={form.total_experience_range}
                      onChange={(e) => update("total_experience_range", e.target.value)}
                    >
                      <option value="">Select experience range</option>
                      {(options?.experience_ranges ?? [
                        "Less than 1 year", "1–2 years", "3–5 years", "6–10 years", "10+ years",
                      ]).map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <FieldError message={errors.total_experience_range} />
                  </div>

                  <div>
                    <FieldLabel required>Previous Designation</FieldLabel>
                    <select
                      className={INPUT_CLASS}
                      value={form.previous_designation}
                      onChange={(e) => update("previous_designation", e.target.value)}
                    >
                      <option value="">Select designation</option>
                      {(options?.previous_designations ?? []).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <FieldError message={errors.previous_designation} />
                  </div>

                  <div className="sm:col-span-2">
                    <FieldLabel required>Previous School / Institution Name</FieldLabel>
                    <input
                      className={INPUT_CLASS}
                      placeholder="e.g. Delhi Public School, Bengaluru"
                      value={form.previous_institution}
                      onChange={(e) => update("previous_institution", e.target.value)}
                    />
                    <FieldError message={errors.previous_institution} />
                  </div>

                  <div className="sm:col-span-2">
                    <FieldLabel required>Classes Previously Taught</FieldLabel>
                    <ChipMultiSelect
                      options={options?.classes_taught ?? []}
                      selected={form.classes_previously_taught}
                      onToggle={(val) => toggleMulti("classes_previously_taught", val)}
                    />
                    <FieldError message={errors.classes_previously_taught} />
                  </div>

                  <div className="sm:col-span-2">
                    <FieldLabel required>Subjects Previously Taught</FieldLabel>
                    <ChipMultiSelect
                      options={options?.subjects ?? []}
                      selected={form.subjects_previously_taught}
                      onToggle={(val) => toggleMulti("subjects_previously_taught", val)}
                    />
                    <FieldError message={errors.subjects_previously_taught} />
                  </div>

                  <div>
                    <FieldLabel>Current / Last Drawn Monthly Salary (INR, optional)</FieldLabel>
                    <input
                      type="number"
                      min={0}
                      className={INPUT_CLASS}
                      placeholder="e.g. 45000"
                      value={form.last_drawn_salary}
                      onChange={(e) => update("last_drawn_salary", e.target.value)}
                    />
                    <FieldError message={errors.last_drawn_salary} />
                  </div>

                  <div className="sm:col-span-2">
                    <FieldLabel>Reason for Leaving Previous Institution (optional)</FieldLabel>
                    <textarea
                      rows={3}
                      className="w-full rounded-md border border-slate-300 bg-white p-3 text-sm text-[#1C2430] focus:border-[#1769AA] focus:outline-none"
                      value={form.reason_for_leaving}
                      onChange={(e) => update("reason_for_leaving", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: ACADEMIC QUALIFICATIONS & ELIGIBILITY */}
            {step === 4 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-[#10264D]">
                    Academic Qualifications &amp; Eligibility
                  </h2>
                  <p className="mt-1 text-sm text-[#697386]">
                    Shared section for both Freshers and Experienced candidates.
                  </p>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <FieldLabel required>Highest Educational Qualification</FieldLabel>
                    <select
                      className={INPUT_CLASS}
                      value={form.highest_qualification}
                      onChange={(e) => update("highest_qualification", e.target.value)}
                    >
                      <option value="">Select qualification</option>
                      {(options?.highest_qualifications ?? []).map((q) => (
                        <option key={q} value={q}>
                          {q}
                        </option>
                      ))}
                    </select>
                    <FieldError message={errors.highest_qualification} />
                  </div>

                  <div>
                    <FieldLabel required>Year of Passing / Expected Completion</FieldLabel>
                    <input
                      type="number"
                      min={1960}
                      max={2035}
                      className={INPUT_CLASS}
                      placeholder="e.g. 2024"
                      value={form.passing_year}
                      onChange={(e) => update("passing_year", e.target.value)}
                    />
                    <FieldError message={errors.passing_year} />
                  </div>

                  <div className="sm:col-span-2">
                    <FieldLabel required>University / College Name</FieldLabel>
                    <input
                      className={INPUT_CLASS}
                      placeholder="e.g. Bangalore University"
                      value={form.university_name}
                      onChange={(e) => update("university_name", e.target.value)}
                    />
                    <FieldError message={errors.university_name} />
                  </div>

                  <div className="sm:col-span-2">
                    <FieldLabel required>Degree and Specialization</FieldLabel>
                    <input
                      className={INPUT_CLASS}
                      placeholder="e.g. B.Sc. Mathematics, M.Sc. Physics"
                      value={form.degree_and_specialization}
                      onChange={(e) => update("degree_and_specialization", e.target.value)}
                    />
                    <FieldError message={errors.degree_and_specialization} />
                  </div>

                  <div>
                    <FieldLabel required>Percentage / CGPA</FieldLabel>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      className={INPUT_CLASS}
                      placeholder={form.marks_scale === "CGPA" ? "e.g. 8.4" : "e.g. 78.5"}
                      value={form.marks_value}
                      onChange={(e) => update("marks_value", e.target.value)}
                    />
                    <FieldError message={errors.marks_value} />
                  </div>

                  <div>
                    <FieldLabel required>Marks Scale</FieldLabel>
                    <select
                      className={INPUT_CLASS}
                      value={form.marks_scale}
                      onChange={(e) =>
                        update("marks_scale", e.target.value as "PERCENTAGE" | "CGPA")
                      }
                    >
                      <option value="PERCENTAGE">Percentage (%)</option>
                      <option value="CGPA">CGPA (out of 10)</option>
                    </select>
                  </div>
                </div>

                {/* Optional Post-Graduation */}
                <div className="rounded-md border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-sm font-bold text-[#10264D]">
                    Post-Graduation Qualification (optional)
                  </p>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <input
                      className={INPUT_CLASS}
                      placeholder="Degree (e.g. M.Sc.)"
                      value={form.pg_degree}
                      onChange={(e) => update("pg_degree", e.target.value)}
                    />
                    <input
                      className={INPUT_CLASS}
                      placeholder="Specialization"
                      value={form.pg_specialization}
                      onChange={(e) => update("pg_specialization", e.target.value)}
                    />
                    <input
                      className={INPUT_CLASS}
                      placeholder="Institution"
                      value={form.pg_institution}
                      onChange={(e) => update("pg_institution", e.target.value)}
                    />
                    <input
                      type="number"
                      min={1960}
                      max={2035}
                      className={INPUT_CLASS}
                      placeholder="Year"
                      value={form.pg_year}
                      onChange={(e) => update("pg_year", e.target.value)}
                    />
                  </div>
                </div>

                {/* Single consolidated Teaching Qualification Status */}
                <div className="space-y-4">
                  <div>
                    <FieldLabel required>Teaching Qualification Status</FieldLabel>
                    <select
                      className={INPUT_CLASS}
                      value={form.teaching_qualification_status}
                      onChange={(e) =>
                        update("teaching_qualification_status", e.target.value)
                      }
                    >
                      <option value="">Select teaching qualification status</option>
                      {(options?.teaching_qualification_statuses ?? []).map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <FieldError message={errors.teaching_qualification_status} />
                  </div>

                  {showTeachingDetails && (
                    <div className="grid gap-4 rounded-md border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-3">
                      <input
                        className={INPUT_CLASS}
                        placeholder="Qualification name"
                        value={form.teaching_qualification_name}
                        onChange={(e) =>
                          update("teaching_qualification_name", e.target.value)
                        }
                      />
                      <input
                        className={INPUT_CLASS}
                        placeholder="Institution"
                        value={form.teaching_qualification_institution}
                        onChange={(e) =>
                          update("teaching_qualification_institution", e.target.value)
                        }
                      />
                      <input
                        type="number"
                        min={1960}
                        max={2035}
                        className={INPUT_CLASS}
                        placeholder="Completion / expected year"
                        value={form.teaching_qualification_year}
                        onChange={(e) =>
                          update("teaching_qualification_year", e.target.value)
                        }
                      />
                    </div>
                  )}

                  <div>
                    <FieldLabel>Additional Certifications / Qualifications (optional)</FieldLabel>
                    <input
                      className={INPUT_CLASS}
                      placeholder="e.g. Montessori Diploma, Cambridge TKT, etc."
                      value={form.additional_certifications}
                      onChange={(e) => update("additional_certifications", e.target.value)}
                    />
                  </div>

                  <div>
                    <FieldLabel required>
                      CTET / KSET / NET or Other Eligibility Certificates
                    </FieldLabel>
                    <p className="mb-2 text-xs text-[#697386]">
                      Selecting &ldquo;None&rdquo; clears all other certificate selections.
                    </p>
                    <ChipMultiSelect
                      options={options?.eligibility_certificates ?? [
                        "CTET", "KSET", "UGC NET", "JRF", "State TET", "Other", "None",
                      ]}
                      selected={form.eligibility_certificates}
                      onToggle={toggleCertificate}
                    />
                    <FieldError message={errors.eligibility_certificates} />
                  </div>

                  {form.eligibility_certificates.filter((c) => c !== "None").length > 0 && (
                    <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50/70 p-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#697386]">
                        Eligibility Certificate Details (optional)
                      </p>
                      {form.eligibility_certificates
                        .filter((c) => c !== "None")
                        .map((cert) => {
                          const detail = form.eligibility_certificate_details[cert] ?? {
                            subject: "",
                            year: "",
                            score_or_validity: "",
                          };
                          return (
                            <div
                              key={cert}
                              className="grid gap-3 border-t border-slate-200 pt-3 first:border-t-0 first:pt-0 sm:grid-cols-4"
                            >
                              <div className="flex items-center text-sm font-bold text-[#10264D]">
                                {cert}
                              </div>
                              <input
                                className={INPUT_CLASS}
                                placeholder="Subject"
                                value={detail.subject}
                                onChange={(e) =>
                                  update("eligibility_certificate_details", {
                                    ...form.eligibility_certificate_details,
                                    [cert]: { ...detail, subject: e.target.value },
                                  })
                                }
                              />
                              <input
                                type="number"
                                className={INPUT_CLASS}
                                placeholder="Year"
                                value={detail.year}
                                onChange={(e) =>
                                  update("eligibility_certificate_details", {
                                    ...form.eligibility_certificate_details,
                                    [cert]: { ...detail, year: e.target.value },
                                  })
                                }
                              />
                              <input
                                className={INPUT_CLASS}
                                placeholder="Score / validity"
                                value={detail.score_or_validity}
                                onChange={(e) =>
                                  update("eligibility_certificate_details", {
                                    ...form.eligibility_certificate_details,
                                    [cert]: { ...detail, score_or_validity: e.target.value },
                                  })
                                }
                              />
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 5: CAREER & JOB PREFERENCES */}
            {step === 5 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-[#10264D]">
                    Career &amp; Job Preferences
                  </h2>
                  <p className="mt-1 text-sm text-[#697386]">
                    Help our recruiters match you with the right schools and opportunities.
                  </p>
                </div>

                <div>
                  <FieldLabel required>Which Opportunities Are You Interested In?</FieldLabel>
                  <ChipMultiSelect
                    options={options?.opportunities ?? []}
                    selected={form.opportunities_interested_in}
                    onToggle={(val) => toggleMulti("opportunities_interested_in", val)}
                  />
                  <FieldError message={errors.opportunities_interested_in} />
                </div>

                <div>
                  <FieldLabel required>Preferred Teaching Subject / Specialization</FieldLabel>
                  <ChipMultiSelect
                    options={options?.subjects ?? []}
                    selected={form.preferred_subjects}
                    onToggle={(val) => toggleMulti("preferred_subjects", val)}
                  />
                  <FieldError message={errors.preferred_subjects} />
                </div>

                <div>
                  <FieldLabel required>Preferred Curriculum</FieldLabel>
                  <ChipMultiSelect
                    options={options?.curricula ?? []}
                    selected={form.preferred_curricula}
                    onToggle={(val) => toggleMulti("preferred_curricula", val)}
                  />
                  <FieldError message={errors.preferred_curricula} />
                </div>

                <CityAreaSelector
                  value={form.location_preferences}
                  onChange={(next) => update("location_preferences", next)}
                  maxCities={options?.limits.max_preferred_cities ?? 5}
                  maxAreasPerCity={options?.limits.max_areas_per_city ?? 5}
                  error={errors.location_preferences}
                />

                <div className="grid gap-5 sm:grid-cols-3">
                  <div>
                    <FieldLabel required>Are You Willing to Relocate?</FieldLabel>
                    <select
                      className={INPUT_CLASS}
                      value={form.willing_to_relocate}
                      onChange={(e) =>
                        update(
                          "willing_to_relocate",
                          e.target.value as "YES" | "NO" | "DEPENDS"
                        )
                      }
                    >
                      <option value="">Select option</option>
                      {(options?.relocation_options ?? [
                        { value: "YES", label: "Yes" },
                        { value: "NO", label: "No" },
                        { value: "DEPENDS", label: "Depends on location and salary" },
                      ]).map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                    <FieldError message={errors.willing_to_relocate} />
                  </div>

                  <div>
                    <FieldLabel required>Expected Monthly Salary (INR)</FieldLabel>
                    <input
                      type="number"
                      min={0}
                      className={INPUT_CLASS}
                      placeholder="e.g. 40000"
                      value={form.expected_monthly_salary}
                      onChange={(e) => update("expected_monthly_salary", e.target.value)}
                    />
                    <FieldError message={errors.expected_monthly_salary} />
                  </div>

                  <div>
                    <FieldLabel required>Joining Availability</FieldLabel>
                    <select
                      className={INPUT_CLASS}
                      value={form.joining_availability}
                      onChange={(e) => update("joining_availability", e.target.value)}
                    >
                      <option value="">Select availability</option>
                      {(options?.joining_availability ?? []).map((j) => (
                        <option key={j} value={j}>
                          {j}
                        </option>
                      ))}
                    </select>
                    <FieldError message={errors.joining_availability} />
                  </div>
                </div>

                <div>
                  <FieldLabel required>Languages Known</FieldLabel>
                  <ChipMultiSelect
                    options={options?.languages ?? ["English", "Hindi", "Kannada", "Telugu", "Tamil"]}
                    selected={form.languages_known}
                    onToggle={(val) => toggleMulti("languages_known", val)}
                  />
                  <div className="mt-2 flex gap-2">
                    <input
                      className="h-9 max-w-xs flex-1 rounded-md border border-slate-300 bg-white px-3 text-xs focus:border-[#1769AA] focus:outline-none"
                      placeholder="Add another language"
                      value={customLanguage}
                      onChange={(e) => setCustomLanguage(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const t = customLanguage.trim();
                        if (t && !form.languages_known.includes(t)) {
                          update("languages_known", [...form.languages_known, t]);
                        }
                        setCustomLanguage("");
                      }}
                      className="h-9 rounded-md border border-[#1769AA] px-3 text-xs font-semibold text-[#1769AA] hover:bg-[#F0F7FC]"
                    >
                      + Add
                    </button>
                  </div>
                  <FieldError message={errors.languages_known} />
                </div>

                <div>
                  <FieldLabel>Any Additional Information (optional)</FieldLabel>
                  <textarea
                    rows={3}
                    className="w-full rounded-md border border-slate-300 bg-white p-3 text-sm text-[#1C2430] focus:border-[#1769AA] focus:outline-none"
                    placeholder="Achievements, preferences, or constraints..."
                    value={form.additional_info}
                    onChange={(e) => update("additional_info", e.target.value)}
                  />
                </div>
              </div>
            )}

            {/* STEP 6: RESUME, DECLARATION & REVIEW */}
            {step === 6 && (
              <div className="space-y-8">
                <div>
                  <h2 className="text-xl font-bold text-[#10264D]">
                    Resume, Declaration &amp; Review
                  </h2>
                  <p className="mt-1 text-sm text-[#697386]">
                    Upload your updated PDF resume, review all details, and accept the consents below.
                  </p>
                </div>

                {/* Resume Upload */}
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-5">
                  <FieldLabel required>Upload Updated Resume (PDF only, max 5 MB)</FieldLabel>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => handleResumeChange(e.target.files?.[0] ?? null)}
                  />

                  {!resumeFile ? (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-2 flex w-full cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed border-slate-300 bg-white px-4 py-8 text-center transition-colors hover:border-[#1769AA]"
                    >
                      <Upload className="h-7 w-7 text-[#1769AA]" />
                      <span className="mt-2 text-sm font-semibold text-[#10264D]">
                        Click to upload PDF resume
                      </span>
                      <span className="mt-1 text-xs text-[#697386]">
                        Maximum file size: 5 MB · Stored securely in private storage
                      </span>
                    </button>
                  ) : (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-md border border-emerald-200 bg-white p-4">
                      <div className="flex items-center gap-3">
                        <FileText className="h-6 w-6 text-[#1769AA]" />
                        <div>
                          <p className="text-sm font-semibold text-[#10264D]">
                            {resumeFile.name}
                          </p>
                          <p className="text-xs text-[#697386]">
                            {(resumeFile.size / 1024).toFixed(1)} KB · PDF
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="rounded border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#10264D] hover:bg-slate-50"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResumeChange(null)}
                          className="inline-flex items-center gap-1 rounded border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      </div>
                    </div>
                  )}

                  {submitting && uploadProgress > 0 && (
                    <div className="mt-3">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full bg-[#1769AA] transition-all"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-[#697386]">
                        Uploading resume &amp; submitting… {uploadProgress}%
                      </p>
                    </div>
                  )}

                  <FieldError message={resumeError} />
                </div>

                {/* Application Review */}
                <div className="space-y-4">
                  <h3 className="text-base font-bold text-[#10264D]">
                    Application Review
                  </h3>

                  <div className="rounded-md border border-slate-200 p-4 text-sm">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-[#10264D]">Personal Information</p>
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1769AA] hover:underline"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                    </div>
                    <p className="mt-2 text-[#1C2430]">
                      {form.full_name} · {form.email} · {form.mobile_number}
                    </p>
                    <p className="text-xs text-[#697386]">
                      {form.current_city}, {form.current_state} · Category:{" "}
                      <strong>{form.candidate_category}</strong>
                    </p>
                  </div>

                  {form.candidate_category === "EXPERIENCED" && (
                    <div className="rounded-md border border-slate-200 p-4 text-sm">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-[#10264D]">Professional Experience</p>
                        <button
                          type="button"
                          onClick={() => setStep(3)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1769AA] hover:underline"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Edit
                        </button>
                      </div>
                      <p className="mt-2 text-[#1C2430]">
                        {form.previous_designation} at {form.previous_institution} (
                        {form.total_experience_range})
                      </p>
                    </div>
                  )}

                  <div className="rounded-md border border-slate-200 p-4 text-sm">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-[#10264D]">Academic Qualifications</p>
                      <button
                        type="button"
                        onClick={() => setStep(4)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1769AA] hover:underline"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                    </div>
                    <p className="mt-2 text-[#1C2430]">
                      {form.highest_qualification} — {form.degree_and_specialization},{" "}
                      {form.university_name} ({form.passing_year}) · {form.marks_value}{" "}
                      {form.marks_scale}
                    </p>
                    <p className="mt-1 text-xs text-[#697386]">
                      Teaching Qualification: {form.teaching_qualification_status} ·
                      Certificates: {form.eligibility_certificates.join(", ")}
                    </p>
                  </div>

                  <div className="rounded-md border border-slate-200 p-4 text-sm">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-[#10264D]">Career Preferences</p>
                      <button
                        type="button"
                        onClick={() => setStep(5)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1769AA] hover:underline"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                    </div>
                    <p className="mt-2 text-[#1C2430]">
                      Cities: {form.location_preferences.map((l) => l.city_name).join(", ")}
                    </p>
                    <p className="mt-1 text-xs text-[#697386]">
                      Expected Salary: ₹{form.expected_monthly_salary}/month · Availability:{" "}
                      {form.joining_availability}
                    </p>
                  </div>
                </div>

                {/* Required Consents */}
                <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50/70 p-5">
                  <label className="flex cursor-pointer items-start gap-3 text-sm text-[#1C2430]">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-[#1769AA]"
                      checked={form.declaration_accepted}
                      onChange={(e) => update("declaration_accepted", e.target.checked)}
                    />
                    <span>
                      I confirm that the information provided is accurate and complete.{" "}
                      <span className="text-red-600">*</span>
                    </span>
                  </label>
                  <FieldError message={errors.declaration_accepted} />

                  <label className="flex cursor-pointer items-start gap-3 text-sm text-[#1C2430]">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-[#1769AA]"
                      checked={form.recruitment_consent_accepted}
                      onChange={(e) =>
                        update("recruitment_consent_accepted", e.target.checked)
                      }
                    />
                    <span>
                      I consent to ShikshaElite storing and processing my information for
                      recruitment and placement purposes.{" "}
                      <Link
                        to="/privacy"
                        target="_blank"
                        className="font-semibold text-[#1769AA] underline"
                      >
                        Privacy Policy
                      </Link>{" "}
                      <span className="text-red-600">*</span>
                    </span>
                  </label>
                  <FieldError message={errors.recruitment_consent_accepted} />

                  <label className="flex cursor-pointer items-start gap-3 text-sm text-[#1C2430]">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-[#1769AA]"
                      checked={form.contact_permission_accepted}
                      onChange={(e) =>
                        update("contact_permission_accepted", e.target.checked)
                      }
                    />
                    <span>
                      I agree that ShikshaElite may contact me by phone, WhatsApp or email
                      regarding suitable opportunities.{" "}
                      <span className="text-red-600">*</span>
                    </span>
                  </label>
                  <FieldError message={errors.contact_permission_accepted} />
                </div>

                {serverError && (
                  <div className="rounded-md border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
                    {serverError}
                  </div>
                )}
              </div>
            )}

            {/* STEP 7: CONFIRMATION */}
            {step === 7 && confirmation && (
              <div className="mx-auto max-w-xl py-6 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="h-9 w-9" />
                </div>
                <h2 className="mt-4 text-2xl font-bold text-[#10264D]">
                  Registration Successful
                </h2>
                <p className="mt-3 text-sm leading-6 text-[#697386]">
                  {confirmation.message}
                </p>

                <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-5 text-left text-sm">
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span className="text-[#697386]">Candidate ID</span>
                    <span className="font-mono text-base font-bold text-[#10264D]">
                      {confirmation.candidate_id}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 py-2">
                    <span className="text-[#697386]">Candidate Name</span>
                    <span className="font-semibold text-[#1C2430]">
                      {confirmation.full_name}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2">
                    <span className="text-[#697386]">Registration Date</span>
                    <span className="font-semibold text-[#1C2430]">
                      {new Date(confirmation.registered_at).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                </div>

                <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-[#10264D] hover:bg-slate-50"
                  >
                    <Printer className="h-4 w-4" />
                    Print Confirmation
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/candidate/dashboard")}
                    className="inline-flex h-11 items-center justify-center rounded-md bg-[#1769AA] px-6 text-sm font-semibold text-white hover:bg-[#12568c]"
                  >
                    Go to Candidate Dashboard →
                  </button>
                </div>
              </div>
            )}

            {/* Navigation Footer Controls */}
            {step < 7 && (
              <div className="mt-8 flex flex-col-reverse items-stretch justify-between gap-3 border-t border-slate-200 pt-6 sm:flex-row sm:items-center">
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={goBack}
                    disabled={submitting}
                    className="h-11 rounded-md border border-slate-300 bg-white px-6 text-sm font-semibold text-[#10264D] transition-colors hover:bg-slate-50 disabled:opacity-50"
                  >
                    ← Previous
                  </button>
                ) : (
                  <div />
                )}

                {step < 6 ? (
                  <button
                    type="button"
                    onClick={goNext}
                    className="h-11 rounded-md bg-[#1769AA] px-8 text-sm font-semibold text-white transition-colors hover:bg-[#12568c]"
                  >
                    Continue →
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSubmit}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#1769AA] px-8 text-sm font-semibold text-white transition-colors hover:bg-[#12568c] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    {submitting ? "Submitting Application..." : "Submit Registration"}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
