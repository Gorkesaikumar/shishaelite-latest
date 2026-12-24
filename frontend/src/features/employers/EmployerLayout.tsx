import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FilePlus2,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  Sparkles,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/app/providers/AuthProvider";
import { Badge } from "@/components/ui/badge";

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  ownerOnly?: boolean;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

const employerNavGroups: NavGroup[] = [
  {
    heading: "Overview",
    items: [{ label: "Dashboard", to: "/employer/dashboard", icon: LayoutDashboard }],
  },
  {
    heading: "Recruitment",
    items: [
      { label: "Post a Job", to: "/employer/jobs/create", icon: FilePlus2 },
      { label: "Manage Jobs", to: "/employer/jobs", icon: Briefcase },
      { label: "Draft Jobs", to: "/employer/jobs/drafts", icon: Clock },
      { label: "Pending Approval", to: "/employer/jobs/pending", icon: AlertCircle },
      { label: "Published Jobs", to: "/employer/jobs/published", icon: CheckCircle2 },
      { label: "Expired Jobs", to: "/employer/jobs/expired", icon: Calendar },
    ],
  },
  {
    heading: "Talent Management",
    items: [
      { label: "Applicants", to: "/employer/applicants", icon: Users },
      { label: "Shortlisted Candidates", to: "/employer/shortlisted", icon: UserCheck },
      { label: "Interviews", to: "/employer/interviews", icon: Calendar },
      { label: "Offers & Hiring", to: "/employer/offers", icon: Sparkles },
    ],
  },
  {
    heading: "Organization",
    items: [
      { label: "Institution Profile", to: "/employer/profile", icon: Building2 },
      { label: "Branches / Campuses", to: "/employer/branches", icon: GitBranch },
      { label: "Recruiter Management", to: "/employer/team", icon: Users, ownerOnly: true },
    ],
  },
  {
    heading: "Business & Account",
    items: [
      { label: "Hiring Analytics", to: "/employer/analytics", icon: BarChart3 },
      { label: "Notifications", to: "/employer/notifications", icon: Bell },
      { label: "Security & Sessions", to: "/employer/security", icon: Shield },
    ],
  },
];

export function EmployerLayout({
  title,
  organisationName,
  verificationStatus,
  actions,
  children,
}: {
  title: string;
  organisationName?: string;
  verificationStatus?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/employer/login");
  };

  const isOwner = user?.role === "EMPLOYER_OWNER";
  const isVerified = verificationStatus === "VERIFIED";

  const sidebarBody = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col justify-between bg-[#061329] text-white">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          {!isCollapsed && (
            <Link to="/employer/dashboard" className="text-lg font-extrabold tracking-tight text-white">
              Shiksha<span className="text-[#F5B400]">Elite</span>
              <span className="ml-2 text-[10px] font-bold uppercase tracking-widest text-[#C7A35A]">
                Employer
              </span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-sm border border-white/10 text-slate-300 hover:border-[#F5B400] hover:text-[#F5B400] lg:flex"
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <div className="space-y-4 px-2.5 py-4">
          {employerNavGroups.map((group) => {
            const visibleItems = group.items.filter((item) => !item.ownerOnly || isOwner);
            if (visibleItems.length === 0) return null;

            return (
              <nav key={group.heading} className="space-y-0.5" aria-label={group.heading}>
                {!isCollapsed && (
                  <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A8798]">
                    {group.heading}
                  </p>
                )}
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = location.pathname === item.to;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      title={isCollapsed ? item.label : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={`flex h-9 items-center gap-3 rounded-sm px-3 text-[13px] font-medium transition-colors ${
                        active
                          ? "border-l-2 border-[#F5B400] bg-[#102B50] font-semibold text-[#F5B400]"
                          : "border-l-2 border-transparent text-slate-300 hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                      {!isCollapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </nav>
            );
          })}
        </div>
      </div>

      <div className="border-t border-white/10 p-2.5">
        <button
          type="button"
          onClick={handleLogout}
          className="flex h-9 w-full cursor-pointer items-center gap-3 rounded-sm px-3 text-[13px] font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-[#F5B400]"
        >
          <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          {!isCollapsed && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-[#F3F6FA]">
      <aside
        className={`hidden shrink-0 bg-[#061329] transition-all duration-200 lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto ${
          collapsed ? "w-[72px]" : "w-[260px]"
        }`}
      >
        {sidebarBody(collapsed)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[270px] shrink-0 overflow-y-auto bg-[#061329] shadow-2xl">
            {sidebarBody(false)}
          </div>
          <button
            type="button"
            aria-label="Close employer menu"
            className="flex-1 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-4 border-b border-[#E5E9F0] bg-white px-5 py-3 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-sm border border-[#E5E9F0] text-[#102B50] lg:hidden"
              aria-label="Toggle employer menu"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#C7A35A]">
                SHIKSHAELITE EMPLOYER PORTAL
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg font-extrabold tracking-tight text-[#102B50] sm:text-xl">
                  {title}
                </h1>
                {organisationName && (
                  <span className="text-xs font-medium text-slate-500">• {organisationName}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {actions}
            <Badge variant={isVerified ? "success" : "warning"}>
              {isVerified ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5" />
              )}
              {verificationStatus || "PENDING"}
            </Badge>
            <div className="hidden border-l border-[#E5E9F0] pl-3 text-right sm:block">
              <p className="text-xs font-bold text-[#102B50]">{user?.full_name}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#2459A6]">
                {user?.role.replace("_", " ")}
              </p>
            </div>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8">{children}</main>
      </div>
    </div>
  );
}
