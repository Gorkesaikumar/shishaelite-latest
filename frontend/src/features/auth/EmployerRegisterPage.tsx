import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

function normalizeWebsiteInput(raw?: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function isValidWebsiteInput(raw?: string): boolean {
  const trimmed = (raw || "").trim();
  if (!trimmed) return true;
  const candidate = normalizeWebsiteInput(trimmed);
  try {
    const parsed = new URL(candidate);
    return Boolean(parsed.hostname && parsed.hostname.includes("."));
  } catch {
    return false;
  }
}

const employerSchema = z.object({
  full_name: z.string().trim().min(2, "Contact person name is required."),
  designation: z.string().trim().min(2, "Designation is required."),
  email: z.string().trim().email("Please enter a valid official email address."),
  mobile_number: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s\-()]{10,15}$/, "Please enter a valid mobile number."),
  password: z.string().min(8, "Password must be at least 8 characters."),
  institution_name: z.string().trim().min(2, "Institution name is required."),
  organisation_type: z.string().trim().min(2, "Organisation type is required."),
  website: z
    .string()
    .optional()
    .refine((val) => isValidWebsiteInput(val), {
      message: "Please enter a valid website URL.",
    }),
  address: z.string().trim().min(5, "Campus address is required."),
  city: z.string().trim().min(2, "City is required."),
  state: z.string().trim().min(2, "State is required."),
  registration_number: z.string().optional(),
  description: z.string().optional(),
  consent_accepted: z.literal(true, {
    errorMap: () => ({
      message: "Please confirm you are authorised to recruit for this institution.",
    }),
  }),
});

type EmployerValues = z.infer<typeof employerSchema>;

const KNOWN_FIELDS = new Set<keyof EmployerValues>([
  "full_name",
  "designation",
  "email",
  "mobile_number",
  "password",
  "institution_name",
  "organisation_type",
  "website",
  "address",
  "city",
  "state",
  "registration_number",
  "description",
  "consent_accepted",
]);

interface RegistrationConfirmation {
  institutionName: string;
  email: string;
  verificationStatus: string;
}

export function EmployerRegisterPage() {
  const [serverError, setServerError] = useState("");
  const [confirmation, setConfirmation] = useState<RegistrationConfirmation | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<EmployerValues>({
    resolver: zodResolver(employerSchema),
    defaultValues: {
      organisation_type: "K-12 School",
      designation: "Principal / HR Manager",
      consent_accepted: true,
    },
  });

  const onSubmit = async (values: EmployerValues) => {
    setServerError("");
    const payload: EmployerValues = {
      ...values,
      website: normalizeWebsiteInput(values.website),
      registration_number: (values.registration_number || "").trim(),
      description: (values.description || "").trim(),
    };

    try {
      const res = await apiClient.post("/employers/register/", payload);
      setConfirmation({
        institutionName: res.data?.organisation?.name || payload.institution_name,
        email: res.data?.user?.email || payload.email,
        verificationStatus: res.data?.organisation?.verification_status || "PENDING",
      });
    } catch (err: any) {
      const data = err?.response?.data;
      const fieldErrors = data?.errors;
      let firstFieldMessage = "";

      if (fieldErrors && typeof fieldErrors === "object" && !Array.isArray(fieldErrors)) {
        for (const [key, rawMsg] of Object.entries(fieldErrors)) {
          const msg = Array.isArray(rawMsg) ? String(rawMsg[0]) : String(rawMsg);
          if (!firstFieldMessage) firstFieldMessage = msg;
          if (KNOWN_FIELDS.has(key as keyof EmployerValues)) {
            setError(key as keyof EmployerValues, { type: "server", message: msg });
          }
        }
      }

      const topMessage =
        data?.message && data.message !== "Request failed."
          ? data.message
          : firstFieldMessage ||
            data?.detail ||
            "We couldn't complete your registration. Please review the highlighted fields or try again later.";
      setServerError(topMessage);
    }
  };

  if (confirmation) {
    return (
      <div className="bg-[#F5F7FA] px-4 py-12 sm:py-16">
        <div className="mx-auto max-w-xl border border-slate-200 border-t-4 border-t-[#F4B400] bg-white p-8 shadow-sm sm:p-10">
          <div className="flex items-center gap-3 text-[#071B4D]">
            <CheckCircle2 className="h-7 w-7 text-emerald-600" />
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#B45309]">
              Registration Received
            </p>
          </div>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#071B4D] sm:text-3xl">
            Institution Submitted for Verification
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Thank you for registering{" "}
            <span className="font-semibold text-[#071B4D]">{confirmation.institutionName}</span>{" "}
            with ShikshaElite. Your institution profile and owner account ({confirmation.email})
            have been created.
          </p>

          <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-amber-900">
              <Clock className="h-4 w-4" />
              Status: {confirmation.verificationStatus} Verification
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-amber-900/90">
              Our verification team reviews all new school and institution accounts before enabling
              job publishing. We have also sent a verification email to {confirmation.email}.
            </p>
          </div>

          <div className="mt-6 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
            <div className="flex items-center gap-2 font-semibold text-[#071B4D]">
              <ShieldCheck className="h-4 w-4 text-[#F4B400]" />
              Next Steps
            </div>
            <p>1. Verify your registered official email address using the OTP sent to you.</p>
            <p>2. Sign in through the Institution &amp; Recruiter Portal to track verification.</p>
            <p>3. Once approved by ShikshaElite Admin, you can publish vacancies immediately.</p>
          </div>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/employer/login"
              className="inline-flex flex-1 items-center justify-center bg-[#071B4D] px-5 py-3 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:bg-[#0B2568]"
            >
              Go to Employer Login
            </Link>
            <Link
              to="/"
              className="inline-flex items-center justify-center border border-slate-300 px-5 py-3 text-xs font-bold uppercase tracking-[0.12em] text-slate-700 transition hover:bg-slate-50"
            >
              Return Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#F5F7FA] px-4 py-12 sm:py-16">
      <div className="mx-auto max-w-2xl border-t-4 border-[#F4B400] bg-white p-8 shadow-sm sm:p-10">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#F4B400]">
          For Institutions
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#071B4D] sm:text-3xl">
          School / Institution Registration
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Submit your institution details for ShikshaElite verification before publishing jobs.
        </p>

        <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Institution Name *</label>
              <Input placeholder="e.g. National Public School" {...register("institution_name")} />
              {errors.institution_name && (
                <p className="mt-1 text-xs text-red-600">{errors.institution_name.message}</p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Organisation Type *</label>
              <select
                {...register("organisation_type")}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="K-12 School">K-12 School</option>
                <option value="Preschool">Preschool</option>
                <option value="College / PU College">College / PU College</option>
                <option value="University">University</option>
                <option value="Coaching & Test-Prep Centre">Coaching &amp; Test-Prep Centre</option>
                <option value="EdTech Company">EdTech Company</option>
              </select>
              {errors.organisation_type && (
                <p className="mt-1 text-xs text-red-600">{errors.organisation_type.message}</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Authorised Contact Person *</label>
              <Input placeholder="Full Name" {...register("full_name")} />
              {errors.full_name && (
                <p className="mt-1 text-xs text-red-600">{errors.full_name.message}</p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Designation *</label>
              <Input placeholder="Principal / HR Head" {...register("designation")} />
              {errors.designation && (
                <p className="mt-1 text-xs text-red-600">{errors.designation.message}</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Official Email *</label>
              <Input type="email" placeholder="hr@school.edu.in" {...register("email")} />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Mobile Number *</label>
              <Input placeholder="9876543210" {...register("mobile_number")} />
              {errors.mobile_number && (
                <p className="mt-1 text-xs text-red-600">{errors.mobile_number.message}</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Website</label>
              <Input placeholder="https://www.school.edu.in" {...register("website")} />
              {errors.website && (
                <p className="mt-1 text-xs text-red-600">{errors.website.message}</p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Affiliation / Reg. No.</label>
              <Input placeholder="CBSE / Trust Reg. No." {...register("registration_number")} />
              {errors.registration_number && (
                <p className="mt-1 text-xs text-red-600">{errors.registration_number.message}</p>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Campus Address *</label>
            <Input placeholder="Street / Area" {...register("address")} />
            {errors.address && (
              <p className="mt-1 text-xs text-red-600">{errors.address.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">City *</label>
              <Input placeholder="Bengaluru" {...register("city")} />
              {errors.city && <p className="mt-1 text-xs text-red-600">{errors.city.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">State *</label>
              <Input placeholder="Karnataka" {...register("state")} />
              {errors.state && <p className="mt-1 text-xs text-red-600">{errors.state.message}</p>}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">About Institution</label>
            <Textarea
              placeholder="Brief overview of your school or organisation..."
              {...register("description")}
            />
            {errors.description && (
              <p className="mt-1 text-xs text-red-600">{errors.description.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Account Password *</label>
            <Input type="password" placeholder="Minimum 8 characters" {...register("password")} />
            {errors.password && (
              <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
            )}
          </div>

          <div>
            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-600">
              <input type="checkbox" {...register("consent_accepted")} className="mt-0.5 h-4 w-4" />
              <span>
                I confirm that I am authorised to recruit for this institution and will never
                charge candidates any fee for interviews or selection.
              </span>
            </label>
            {errors.consent_accepted && (
              <p className="mt-1 text-xs text-red-600">{errors.consent_accepted.message}</p>
            )}
          </div>

          {serverError && (
            <div
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-xs font-medium text-red-700"
            >
              {serverError}
            </div>
          )}

          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Submitting for Verification..." : "Register Institution"}
          </Button>
        </form>
      </div>
    </div>
  );
}
