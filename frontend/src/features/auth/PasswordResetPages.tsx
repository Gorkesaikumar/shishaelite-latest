import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2, Eye, EyeOff, Loader2, XCircle } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const forgotSchema = z.object({
  email: z.string().email("Enter a valid email address"),
});

const resetLinkSchema = z
  .object({
    new_password: z.string().min(8, "Password must be at least 8 characters"),
    confirm_password: z.string().min(8, "Confirm your new password"),
  })
  .refine((data) => data.new_password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });

const resetCodeSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  code: z.string().min(4, "Enter the verification code sent to your email"),
  new_password: z.string().min(8, "Password must be at least 8 characters"),
});

export function ForgotPasswordPage() {
  const [sentMessage, setSentMessage] = useState("");
  const [serverError, setServerError] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof forgotSchema>>({
    resolver: zodResolver(forgotSchema),
  });

  const onSubmit = async (values: z.infer<typeof forgotSchema>) => {
    setServerError("");
    try {
      const res = await apiClient.post<{ message: string }>(
        "/auth/password-reset/request/",
        values
      );
      setSentMessage(res.data.message);
    } catch {
      setServerError("Unable to process request right now. Please try again.");
    }
  };

  return (
    <div className="bg-[#F5F7FA] px-4 py-14 sm:py-20">
      <div className="mx-auto max-w-md border-t-4 border-[#F4B400] bg-white p-8 shadow-sm sm:p-10">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#F4B400]">
          Account Recovery
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#071B4D]">
          Forgot Password
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Enter your registered email address to receive password reset instructions.
        </p>

        {sentMessage ? (
          <div className="mt-6 space-y-4">
            <div className="border-l-4 border-emerald-600 bg-emerald-50 p-4 text-sm text-emerald-900">
              {sentMessage}
            </div>
            <p className="text-xs text-slate-500">
              Please check your inbox and spam folder for the reset link.
            </p>
          </div>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)}>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#071B4D]">
                Email Address
              </label>
              <Input type="email" placeholder="you@example.com" {...register("email")} />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>
            {serverError && <p className="text-xs text-red-600">{serverError}</p>}
            <Button
              type="submit"
              size="lg"
              className="w-full rounded-none bg-[#071B4D] text-xs font-bold uppercase tracking-[0.15em] text-white hover:bg-[#F4B400] hover:text-[#071B4D]"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Sending..." : "Send Reset Link →"}
            </Button>
          </form>
        )}

        <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
          <Link to="/login" className="font-semibold text-[#071B4D] underline hover:text-[#F4B400]">
            Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const { uid, token } = useParams<{ uid?: string; token?: string }>();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState("");
  const [done, setDone] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const isLinkMode = Boolean(uid && token);

  const linkForm = useForm<z.infer<typeof resetLinkSchema>>({
    resolver: zodResolver(resetLinkSchema),
  });
  const codeForm = useForm<z.infer<typeof resetCodeSchema>>({
    resolver: zodResolver(resetCodeSchema),
  });

  const onSubmitLink = async (values: z.infer<typeof resetLinkSchema>) => {
    setServerError("");
    try {
      await apiClient.post("/auth/password-reset/confirm/", {
        uid,
        token,
        new_password: values.new_password,
        confirm_password: values.confirm_password,
      });
      setDone(true);
      setTimeout(() => navigate("/login"), 1800);
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setServerError(detail || "Invalid or expired password reset link.");
    }
  };

  const onSubmitCode = async (values: z.infer<typeof resetCodeSchema>) => {
    setServerError("");
    try {
      await apiClient.post("/auth/reset-password/", values);
      setDone(true);
      setTimeout(() => navigate("/login"), 1500);
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setServerError(detail || "Invalid or expired reset code.");
    }
  };

  return (
    <div className="bg-[#F5F7FA] px-4 py-14 sm:py-20">
      <div className="mx-auto max-w-md border-t-4 border-[#F4B400] bg-white p-8 shadow-sm sm:p-10">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#F4B400]">
          Account Recovery
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#071B4D]">
          Reset Password
        </h1>

        {done ? (
          <div className="mt-6 space-y-4">
            <div className="border-l-4 border-emerald-600 bg-emerald-50 p-4 text-sm text-emerald-900">
              Password updated successfully. Redirecting to login...
            </div>
            <Link to="/login" className="block text-center text-xs font-semibold text-[#071B4D] underline">
              Go to Login
            </Link>
          </div>
        ) : isLinkMode ? (
          <form className="mt-6 space-y-4" onSubmit={linkForm.handleSubmit(onSubmitLink)}>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#071B4D]">
                New Password
              </label>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  placeholder="Minimum 8 characters"
                  className="pr-10"
                  {...linkForm.register("new_password")}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-[#071B4D]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {linkForm.formState.errors.new_password && (
                <p className="mt-1 text-xs text-red-600">
                  {linkForm.formState.errors.new_password.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#071B4D]">
                Confirm New Password
              </label>
              <div className="relative">
                <Input
                  type={showConfirm ? "text" : "password"}
                  placeholder="Re-enter new password"
                  className="pr-10"
                  {...linkForm.register("confirm_password")}
                />
                <button
                  type="button"
                  aria-label={showConfirm ? "Hide password" : "Show password"}
                  onClick={() => setShowConfirm((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-[#071B4D]"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {linkForm.formState.errors.confirm_password && (
                <p className="mt-1 text-xs text-red-600">
                  {linkForm.formState.errors.confirm_password.message}
                </p>
              )}
            </div>

            <p className="text-[11px] text-slate-500">
              Use at least 8 characters and avoid common or numeric-only passwords.
            </p>
            {serverError && <p className="text-xs text-red-600">{serverError}</p>}
            <Button
              type="submit"
              size="lg"
              className="w-full rounded-none bg-[#071B4D] text-xs font-bold uppercase tracking-[0.15em] text-white hover:bg-[#F4B400] hover:text-[#071B4D]"
              disabled={linkForm.formState.isSubmitting}
            >
              {linkForm.formState.isSubmitting ? "Updating..." : "Update Password →"}
            </Button>
          </form>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={codeForm.handleSubmit(onSubmitCode)}>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#071B4D]">Email</label>
              <Input type="email" placeholder="you@example.com" {...codeForm.register("email")} />
              {codeForm.formState.errors.email && (
                <p className="mt-1 text-xs text-red-600">{codeForm.formState.errors.email.message}</p>
              )}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#071B4D]">
                Verification Code
              </label>
              <Input placeholder="6-digit code" {...codeForm.register("code")} />
              {codeForm.formState.errors.code && (
                <p className="mt-1 text-xs text-red-600">{codeForm.formState.errors.code.message}</p>
              )}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#071B4D]">
                New Password
              </label>
              <Input type="password" placeholder="Minimum 8 characters" {...codeForm.register("new_password")} />
              {codeForm.formState.errors.new_password && (
                <p className="mt-1 text-xs text-red-600">
                  {codeForm.formState.errors.new_password.message}
                </p>
              )}
            </div>
            {serverError && <p className="text-xs text-red-600">{serverError}</p>}
            <Button
              type="submit"
              size="lg"
              className="w-full rounded-none bg-[#071B4D] text-xs font-bold uppercase tracking-[0.15em] text-white hover:bg-[#F4B400] hover:text-[#071B4D]"
              disabled={codeForm.formState.isSubmitting}
            >
              {codeForm.formState.isSubmitting ? "Updating..." : "Update Password →"}
            </Button>
          </form>
        )}

        <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
          <Link to="/login" className="font-semibold text-[#071B4D] underline hover:text-[#F4B400]">
            Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
}

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [state, setState] = useState<"loading" | "success" | "error">(token ? "loading" : "error");
  const [message, setMessage] = useState(
    token ? "Verifying your email address..." : "Missing verification token."
  );
  const [resendEmail, setResendEmail] = useState("");
  const [resendStatus, setResendStatus] = useState("");
  const [resending, setResending] = useState(false);
  const verifiedOnce = useRef(false);

  useEffect(() => {
    if (!token || verifiedOnce.current) return;
    verifiedOnce.current = true;
    apiClient
      .post<{ verified: boolean; message: string }>("/auth/verify-email/", { token })
      .then((res) => {
        setState("success");
        setMessage(res.data.message || "Email verified successfully.");
      })
      .catch((err: unknown) => {
        const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
        setState("error");
        setMessage(detail || "Invalid or expired verification link.");
      });
  }, [token]);

  const handleResend = async () => {
    if (!resendEmail.trim()) return;
    setResending(true);
    setResendStatus("");
    try {
      const res = await apiClient.post<{ message: string }>("/auth/resend-verification/", {
        email: resendEmail.trim(),
      });
      setResendStatus(res.data.message);
    } catch {
      setResendStatus("Could not resend verification email right now. Please try again later.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="bg-[#F5F7FA] px-4 py-14 sm:py-20">
      <div className="mx-auto max-w-md border-t-4 border-[#F4B400] bg-white p-8 shadow-sm sm:p-10">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#F4B400]">
          Email Verification
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#071B4D]">
          {state === "loading"
            ? "Verifying Email"
            : state === "success"
              ? "Email Verified"
              : "Verification Failed"}
        </h1>

        <div className="mt-5 flex items-start gap-3">
          {state === "loading" && <Loader2 className="mt-0.5 h-5 w-5 animate-spin text-[#2459A6]" />}
          {state === "success" && <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />}
          {state === "error" && <XCircle className="mt-0.5 h-5 w-5 text-rose-600" />}
          <p className="text-sm text-slate-700">{message}</p>
        </div>

        {state === "success" && (
          <div className="mt-6 flex flex-col gap-2">
            <Link to="/login">
              <Button className="w-full rounded-none bg-[#071B4D] text-xs font-bold uppercase tracking-[0.15em] text-white hover:bg-[#F4B400] hover:text-[#071B4D]">
                Sign In to Your Account
              </Button>
            </Link>
          </div>
        )}

        {state === "error" && (
          <div className="mt-6 space-y-3 border-t border-slate-100 pt-4">
            <p className="text-xs font-semibold text-[#071B4D]">Resend Verification Email</p>
            <Input
              type="email"
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              placeholder="Enter your registered email"
            />
            <Button
              type="button"
              variant="primary"
              className="w-full rounded-sm"
              disabled={resending || !resendEmail.trim()}
              onClick={handleResend}
            >
              {resending ? "Sending..." : "Resend Verification Email"}
            </Button>
            {resendStatus && <p className="text-xs text-slate-600">{resendStatus}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
