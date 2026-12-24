import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Building2, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { apiClient, setAccessToken } from "@/lib/api/client";
import { useAuth } from "@/app/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthSplitLayout } from "./AuthSplitLayout";

const employerLoginSchema = z.object({
  email: z.string().email("Enter your registered institution email"),
  password: z.string().min(1, "Password is required"),
});

type EmployerLoginValues = z.infer<typeof employerLoginSchema>;

export function EmployerLoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, refetchUser } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");

  useEffect(() => {
    if (user && (user.role === "EMPLOYER_OWNER" || user.role === "EMPLOYER_RECRUITER")) {
      navigate("/employer/dashboard", { replace: true });
    }
  }, [user, navigate]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EmployerLoginValues>({
    resolver: zodResolver(employerLoginSchema),
  });

  const onSubmit = async (values: EmployerLoginValues) => {
    setServerError("");
    try {
      const res = await apiClient.post("/employer/auth/login/", values);
      const role = res.data?.user?.role;
      const portal = res.data?.portal;
      if (
        (role !== "EMPLOYER_OWNER" && role !== "EMPLOYER_RECRUITER") ||
        (portal && portal !== "employer")
      ) {
        setAccessToken(null);
        setServerError(
          "Unable to sign in to this portal. Please check your credentials or use the correct login portal."
        );
        return;
      }
      if (res.data?.access) setAccessToken(res.data.access);
      await refetchUser();
      const next = searchParams.get("next");
      navigate(next && next.startsWith("/employer") ? next : "/employer/dashboard", {
        replace: true,
      });
    } catch (err: any) {
      setAccessToken(null);
      setServerError(
        err?.response?.data?.detail ||
          err?.response?.data?.message ||
          "Unable to sign in to this portal. Please check your credentials or use the correct login portal."
      );
    }
  };

  return (
    <AuthSplitLayout
      brandEyebrow="Institution & Recruiter Portal"
      brandTitle="Hire Verified Teachers & Academic Leaders"
      brandDescription="Publish structured vacancies, collaborate across school campuses, and manage your educator hiring pipeline from one verified workspace."
      features={[
        {
          icon: Building2,
          title: "Multi-branch campus & recruiter team management",
        },
        {
          icon: ShieldCheck,
          title: "Verified institution trust badge for higher applicant quality",
        },
      ]}
      supportPrompt="Need assistance with institution verification?"
      formEyebrow="For Institutions & Recruiters"
      formTitle="Welcome Back"
      formDescription="Sign in to manage your institution's recruitment activities."
      footerLinks={
        <>
          <p>
            New school or educational institution?{" "}
            <Link to="/employer/register" className="font-semibold text-[#2459A6] hover:underline">
              Register Your Institution
            </Link>
          </p>
          <p>
            Need help?{" "}
            <Link to="/contact" className="font-semibold text-[#102B50] hover:underline">
              Contact Support
            </Link>
          </p>
        </>
      }
    >
      <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <div>
          <label htmlFor="emp-email" className="mb-1.5 block text-xs font-semibold text-[#102B50]">
            Registered Email
          </label>
          <Input
            id="emp-email"
            type="email"
            autoComplete="email"
            placeholder="hr@institution.edu.in"
            {...register("email")}
          />
          {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="emp-password" className="block text-xs font-semibold text-[#102B50]">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-[#2459A6] underline hover:text-[#102B50]"
            >
              Forgot Password?
            </Link>
          </div>
          <div className="relative">
            <Input
              id="emp-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              className="pr-10"
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-[#102B50]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
          )}
        </div>

        {serverError && (
          <div className="border-l-4 border-red-600 bg-red-50 p-3 text-xs font-medium text-red-700">
            {serverError}
          </div>
        )}

        <Button
          type="submit"
          size="lg"
          className="w-full rounded-sm bg-[#102B50] text-xs font-bold uppercase tracking-[0.15em] text-white hover:bg-[#F5B400] hover:text-[#061329]"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Signing In..." : "Sign In →"}
        </Button>
      </form>
    </AuthSplitLayout>
  );
}
