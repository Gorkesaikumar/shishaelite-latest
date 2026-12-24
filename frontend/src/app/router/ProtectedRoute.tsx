import React from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/app/providers/AuthProvider";
import type { UserRole } from "@/types";

function resolveLoginPath(pathname: string, portalLoginPath?: string): string {
  if (portalLoginPath) return portalLoginPath;
  if (pathname.startsWith("/admin")) return "/admin/login";
  if (pathname.startsWith("/employer")) return "/employer/login";
  return "/candidate/login";
}

export function ProtectedRoute({
  allowedRoles,
  allowSuperuser = false,
  portalLoginPath,
  portalLabel = "this portal",
  children,
}: {
  allowedRoles: UserRole[];
  allowSuperuser?: boolean;
  portalLoginPath?: string;
  portalLabel?: string;
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  const loginPath = resolveLoginPath(location.pathname, portalLoginPath);

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-500">
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to={`${loginPath}?next=${encodeURIComponent(location.pathname)}`} replace />;
  }

  const roleAllowed = allowedRoles.includes(user.role) || (allowSuperuser && Boolean(user.is_superuser));
  if (!roleAllowed) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-[#F3F6FA] px-4 py-12">
        <div className="w-full max-w-md border border-[#E2E8F0] border-t-4 border-t-[#F5B400] bg-white p-8 text-center shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#B45309]">
            Access Restricted
          </p>
          <h1 className="mt-2 text-xl font-bold text-[#0B1F50]">Unauthorized Portal Access</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your current account does not have permission to access {portalLabel}. Please sign in
            with an authorized account for this portal.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Link
              to={loginPath}
              className="bg-[#0B1F50] px-4 py-2 text-xs font-bold uppercase tracking-[0.1em] text-white transition hover:bg-[#102B50]"
            >
              Portal Login
            </Link>
            <Link
              to="/"
              className="border border-slate-300 px-4 py-2 text-xs font-bold uppercase tracking-[0.1em] text-slate-700 transition hover:bg-slate-50"
            >
              Return Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function CandidateProtectedRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute
      allowedRoles={["CANDIDATE"]}
      portalLoginPath="/candidate/login"
      portalLabel="the Candidate Portal"
    >
      {children}
    </ProtectedRoute>
  );
}

export function EmployerProtectedRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute
      allowedRoles={["EMPLOYER_OWNER", "EMPLOYER_RECRUITER"]}
      portalLoginPath="/employer/login"
      portalLabel="the Institution & Recruiter Portal"
    >
      {children}
    </ProtectedRoute>
  );
}

export function AdminProtectedRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute
      allowedRoles={["SUPER_ADMIN", "ADMIN", "MODERATOR"]}
      allowSuperuser
      portalLoginPath="/admin/login"
      portalLabel="the Admin Portal"
    >
      {children}
    </ProtectedRoute>
  );
}
