import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { apiClient, setAccessToken } from "@/lib/api/client";
import { useAuth } from "@/app/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const adminLoginSchema = z.object({
  email: z.string().email("Enter a valid administrator email address"),
  password: z.string().min(1, "Password is required"),
});

type AdminLoginValues = z.infer<typeof adminLoginSchema>;

const ADMIN_PORTAL_ROLES = new Set(["SUPER_ADMIN", "ADMIN", "MODERATOR"]);

function isAuthorizedAdminUser(user: { role?: string; is_superuser?: boolean } | null | undefined): boolean {
  if (!user) return false;
  return Boolean(user.is_superuser || (user.role && ADMIN_PORTAL_ROLES.has(user.role)));
}

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { user, refetchUser } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");

  useEffect(() => {
    if (isAuthorizedAdminUser(user)) {
      navigate("/admin/dashboard", { replace: true });
    }
  }, [user, navigate]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AdminLoginValues>({
    resolver: zodResolver(adminLoginSchema),
  });

  const onSubmit = async (values: AdminLoginValues) => {
    setServerError("");
    try {
      const res = await apiClient.post("/admin/auth/login/", {
        email: values.email.trim(),
        password: values.password,
      });
      const responseUser = res.data?.user;
      const portal = res.data?.portal;
      if (!isAuthorizedAdminUser(responseUser) || (portal && portal !== "admin")) {
        console.warn("[AdminLogin] Portal authorization check failed", {
          endpoint: "/admin/auth/login/",
          status: res.status,
          portal,
          role: responseUser?.role,
        });
        setAccessToken(null);
        setServerError(
          "Unable to sign in to this portal. Please check your credentials or use the correct login portal."
        );
        return;
      }
      if (res.data?.access) setAccessToken(res.data.access);
      await refetchUser();
      navigate("/admin/dashboard", { replace: true });
    } catch (err: any) {
      const status = err?.response?.status;
      const errorCode = err?.response?.data?.errors?.detail?.code || err?.response?.data?.status_code;
      const correlationId = err?.response?.data?.correlation_id;
      console.warn("[AdminLogin] Request failed", {
        endpoint: "/admin/auth/login/",
        status: status ?? "network_error",
        errorCode,
        correlationId,
      });
      setAccessToken(null);
      setServerError(
        err?.response?.data?.detail ||
          err?.response?.data?.message ||
          "Unable to sign in to this portal. Please check your credentials or use the correct login portal."
      );
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left Section — Brand & Security Framing */}
      <div className="flex flex-col justify-between bg-[#061329] p-8 text-white sm:p-12 lg:p-16">
        <div>
          <Link to="/" className="inline-block text-2xl font-extrabold tracking-tight text-white">
            Shiksha<span className="text-[#F5B400]">Elite</span>
          </Link>
          <div className="mt-4 h-[3px] w-12 bg-[#F5B400]" />
        </div>

        <div className="my-12 max-w-md">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#F5B400]">
            Admin Portal
          </p>
          <h1 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            Welcome to ShikshaElite Admin Portal
          </h1>
          <p className="mt-4 text-sm leading-7 text-slate-300">
            Manage education recruitment operations, verify institutions and maintain platform
            quality from one secure workspace.
          </p>

          <div className="mt-8 space-y-3 border-t border-white/10 pt-6 text-xs text-slate-300">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#F5B400]" />
              <span>Role-based access control &amp; full audit logging</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 shrink-0 text-[#F5B400]" />
              <span>Rotating session tokens with active device revocation</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#7A8798]">
          Restricted to authorized ShikshaElite operations staff.
        </p>
      </div>

      {/* Right Section — Administrator Login Form */}
      <div className="flex items-center justify-center bg-[#F3F6FA] p-6 sm:p-12">
        <div className="w-full max-w-md border-t-4 border-[#F5B400] bg-white p-8 shadow-xs sm:p-10">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#F5B400]">
            Authorized Access
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#102B50]">
            Administrator Login
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Sign in with your assigned ShikshaElite staff credentials.
          </p>

          <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)}>
            <div>
              <label htmlFor="admin-email" className="mb-1.5 block text-xs font-semibold text-[#102B50]">
                Email Address
              </label>
              <Input
                id="admin-email"
                type="email"
                autoComplete="email"
                placeholder="admin@shikshaelite.com"
                {...register("email")}
              />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="admin-password" className="block text-xs font-semibold text-[#102B50]">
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
                  id="admin-password"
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
              {isSubmitting ? "Verifying Credentials..." : "Sign In →"}
            </Button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
            <Link to="/" className="font-semibold text-[#102B50] hover:underline">
              ← Return to ShikshaElite Website
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
