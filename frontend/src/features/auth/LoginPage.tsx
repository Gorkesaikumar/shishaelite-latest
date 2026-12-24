import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BriefcaseBusiness, Eye, EyeOff, LayoutDashboard, TrendingUp } from "lucide-react";
import { apiClient, setAccessToken } from "@/lib/api/client";
import { useAuth } from "@/app/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthSplitLayout } from "./AuthSplitLayout";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, refetchUser } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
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
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError("");
    try {
      const res = await apiClient.post("/candidate/auth/login/", values);
      const role = res.data?.user?.role;
      const portal = res.data?.portal;
      if (role !== "CANDIDATE" || (portal && portal !== "candidate")) {
        setAccessToken(null);
        setServerError(
          "Unable to sign in to this portal. Please check your credentials or use the correct login portal."
        );
        return;
      }
      if (res.data?.access) setAccessToken(res.data.access);
      await refetchUser();
      const next = searchParams.get("next");
      if (next && next.startsWith("/candidate")) {
        navigate(next, { replace: true });
        return;
      }
      navigate("/candidate/dashboard", { replace: true });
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
      brandEyebrow="Candidate Portal"
      brandTitle={
        <>
          Your Next Career
          <span className="block">Starts Here.</span>
        </>
      }
      brandDescription="Discover verified teaching, non-teaching and academic leadership opportunities across India. Manage your profile, applications and career journey in one place."
      features={[
        {
          icon: BriefcaseBusiness,
          title: "Verified Education Opportunities",
          description: "Explore opportunities from verified schools and institutions.",
        },
        {
          icon: LayoutDashboard,
          title: "Your Career Dashboard",
          description: "Track applications, interviews and hiring progress.",
        },
        {
          icon: TrendingUp,
          title: "Professional Growth",
          description: "Discover opportunities that match your qualifications and experience.",
        },
      ]}
      supportPrompt="Need assistance with your account?"
      formEyebrow="For Educators & Academic Professionals"
      formTitle="Welcome Back"
      formDescription="Sign in to access your candidate dashboard and explore career opportunities."
      footerLinks={
        <>
          <p>
            New to ShikshaElite?{" "}
            <Link to="/candidate/register" className="font-semibold text-[#2459A6] hover:underline">
              Register as a Candidate
            </Link>
          </p>
          <p>
            Looking to hire educators?{" "}
            <Link to="/employer/register" className="font-semibold text-[#102B50] hover:underline">
              Register Your Institution
            </Link>
          </p>
        </>
      }
    >
      <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <div>
          <label htmlFor="cand-email" className="mb-1.5 block text-xs font-semibold text-[#102B50]">
            Registered Email
          </label>
          <Input
            id="cand-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            {...register("email")}
          />
          {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="cand-password" className="block text-xs font-semibold text-[#102B50]">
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
              id="cand-password"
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
