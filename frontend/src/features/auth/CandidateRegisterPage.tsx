import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiClient, setAccessToken } from "@/lib/api/client";
import { useAuth } from "@/app/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const registerSchema = z.object({
  full_name: z.string().min(2, "Full name is required"),
  email: z.string().email("Enter a valid email address"),
  mobile_number: z.string().min(10, "Enter a valid 10-digit mobile number"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  preferred_category: z.enum(["TEACHING", "NON_TEACHING", "LEADERSHIP"]),
  consent_accepted: z.literal(true, {
    errorMap: () => ({ message: "You must accept the privacy policy and candidate guidelines" }),
  }),
});

type RegisterValues = z.infer<typeof registerSchema>;

export function CandidateRegisterPage() {
  const navigate = useNavigate();
  const { user, refetchUser } = useAuth();
  const [serverError, setServerError] = useState("");

  useEffect(() => {
    if (user?.role === "CANDIDATE") {
      navigate("/candidate/dashboard", { replace: true });
    }
  }, [user, navigate]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { preferred_category: "TEACHING", consent_accepted: true },
  });

  const onSubmit = async (values: RegisterValues) => {
    setServerError("");
    try {
      const res = await apiClient.post("/auth/register/candidate/", values);
      if (res.data?.access) setAccessToken(res.data.access);
      await refetchUser();
      navigate("/candidate/dashboard");
    } catch (err: any) {
      setServerError(
        err?.response?.data?.message ||
          JSON.stringify(err?.response?.data?.errors) ||
          "Registration failed."
      );
    }
  };

  return (
    <div className="bg-[#F5F7FA] px-4 py-12 sm:py-16">
      <div className="mx-auto max-w-lg border-t-4 border-[#F4B400] bg-white p-8 shadow-sm sm:p-10">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#F4B400]">
          For Educators &amp; Staff
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#071B4D] sm:text-3xl">
          Candidate Registration
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Free for all teaching, non-teaching, and education leadership professionals.
        </p>

        <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)}>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#102B50]">Full Name</label>
              <Input placeholder="e.g. Priya Nair" {...register("full_name")} />
              {errors.full_name && <p className="mt-1 text-xs text-red-600">{errors.full_name.message}</p>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#102B50]">Email</label>
                <Input type="email" placeholder="priya@example.com" {...register("email")} />
                {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#102B50]">Mobile Number</label>
                <Input placeholder="9876543210" {...register("mobile_number")} />
                {errors.mobile_number && (
                  <p className="mt-1 text-xs text-red-600">{errors.mobile_number.message}</p>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#102B50]">
                Primary Career Track
              </label>
              <select
                {...register("preferred_category")}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="TEACHING">Teaching (Pre-Primary, PRT, TGT, PGT, Specialist)</option>
                <option value="NON_TEACHING">Non-Teaching (Admin, Admissions, HR, IT, Accounts)</option>
                <option value="LEADERSHIP">Leadership (Principal, VP, HOD, Coordinator)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#102B50]">Password</label>
              <Input type="password" placeholder="Minimum 8 characters" {...register("password")} />
              {errors.password && (
                <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
              )}
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-600">
              <input type="checkbox" {...register("consent_accepted")} className="mt-0.5 h-4 w-4" />
              <span>
                I agree to the{" "}
                <Link to="/privacy" className="text-[#2459A6] underline">
                  Privacy Policy & Candidate Guidelines
                </Link>{" "}
                and consent to sharing my profile only when I apply or opt in.
              </span>
            </label>
            {errors.consent_accepted && (
              <p className="text-xs text-red-600">{errors.consent_accepted.message}</p>
            )}

            {serverError && (
              <p className="rounded-lg bg-red-50 p-3 text-xs font-medium text-red-700">
                {serverError}
              </p>
            )}

            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "Creating Account..." : "Create Candidate Account"}
            </Button>
          </form>
      </div>
    </div>
  );
}
