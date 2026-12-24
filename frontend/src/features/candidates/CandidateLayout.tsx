import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Bookmark,
  Briefcase,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Shield,
  Sliders,
  User as UserIcon,
  X,
} from "lucide-react";
import { useAuth } from "@/app/providers/AuthProvider";

const workspaceLinks = [
  { label: "Overview", to: "/candidate/dashboard", icon: LayoutDashboard },
  { label: "My Profile", to: "/candidate/profile", icon: UserIcon },
  { label: "My Resume", to: "/candidate/resume", icon: FileText },
  { label: "Find Jobs", to: "/jobs", icon: Search },
  { label: "Saved Jobs", to: "/candidate/saved-jobs", icon: Bookmark },
  { label: "My Applications", to: "/candidate/applications", icon: Briefcase },
  { label: "Career Preferences", to: "/candidate/preferences", icon: Sliders },
];

const accountLinks = [
  { label: "Notifications", to: "/candidate/notifications", icon: Bell },
  { label: "Account Settings", to: "/candidate/settings", icon: Settings },
  { label: "Security & Sessions", to: "/candidate/settings/security", icon: Shield },
];

function getInitials(fullName?: string): string {
  if (!fullName) return "SE";
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function CandidateLayout({
  title,
  unreadCount = 0,
  children,
}: {
  title: string;
  unreadCount?: number;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const renderNavItem = (item: { label: string; to: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }) => {
    const Icon = item.icon;
    const active = location.pathname === item.to;
    return (
      <Link
        key={item.to}
        to={item.to}
        onClick={() => setMobileOpen(false)}
        className={`flex h-10 items-center justify-between rounded-sm px-3 text-[13px] font-medium transition-colors ${
          active
            ? "border-l-2 border-[#F5B400] bg-[#0B1F50] font-semibold text-[#F5B400]"
            : "border-l-2 border-transparent text-slate-300 hover:bg-white/5 hover:text-white"
        }`}
      >
        <span className="flex items-center gap-3">
          <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span className="truncate">{item.label}</span>
        </span>
        {item.to === "/candidate/notifications" && unreadCount > 0 && (
          <span className="rounded-sm bg-[#F5B400] px-1.5 py-0.5 text-[10px] font-bold text-[#061329] tabular-nums">
            {unreadCount}
          </span>
        )}
      </Link>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#061329] text-white">
      <div>
        {/* Workspace Identity & Candidate Summary */}
        <div className="border-b border-white/10 px-5 py-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#F5B400]">
            Candidate Workspace
          </p>
          <div className="mt-3 flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-[#0B1F50] text-xs font-bold text-[#F5B400] ring-1 ring-white/10">
              {getInitials(user?.full_name)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white">{user?.full_name}</p>
              <p className="truncate text-xs text-[#7A8798]">{user?.email}</p>
            </div>
          </div>
        </div>

        {/* Navigation Groups */}
        <div className="space-y-5 px-3 py-4">
          <nav className="space-y-1" aria-label="Workspace navigation">
            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A8798]">
              Navigation
            </p>
            {workspaceLinks.map(renderNavItem)}
          </nav>

          <nav className="space-y-1 border-t border-white/10 pt-4" aria-label="Account navigation">
            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A8798]">
              Account
            </p>
            {accountLinks.map(renderNavItem)}
          </nav>
        </div>
      </div>

      {/* Bottom Logout */}
      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex h-10 w-full cursor-pointer items-center gap-3 rounded-sm px-3 text-[13px] font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-[#F5B400]"
        >
          <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-[calc(100vh-var(--se-navbar-height,84px))] w-full flex-1 gap-0 bg-[#F5F6FA] p-0 m-0">
      {/* Desktop Sidebar — Flush left at x=0 */}
      <aside className="hidden w-[260px] shrink-0 bg-[#061329] lg:sticky lg:top-[var(--se-navbar-height,84px)] lg:block lg:h-[calc(100vh-var(--se-navbar-height,84px))] lg:overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[270px] shrink-0 overflow-y-auto bg-[#061329] shadow-2xl">
            {sidebarContent}
          </div>
          <button
            type="button"
            aria-label="Close navigation menu"
            className="flex-1 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Dashboard Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E9F0] bg-white px-6 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-sm border border-[#E5E9F0] text-[#0B1F50] lg:hidden"
              aria-label="Toggle candidate menu"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#F5B400]">
                ShikshaElite Educator Portal
              </p>
              <h1 className="text-lg font-extrabold tracking-tight text-[#0B1F50] sm:text-xl">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/jobs"
              className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-[#E5E9F0] bg-[#F5F6FA] px-3.5 text-xs font-semibold text-[#0B1F50] transition-colors hover:border-[#0B1F50] hover:bg-white"
            >
              <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Browse Jobs</span>
            </Link>
            <Link
              to="/candidate/notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-sm border border-[#E5E9F0] bg-white text-[#0B1F50] transition-colors hover:border-[#F5B400]"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" strokeWidth={1.75} />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#F5B400] text-[10px] font-bold text-[#061329]">
                  {unreadCount}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* Workspace Body */}
        <div className="w-full max-w-[1360px] space-y-6 p-6 sm:p-8">{children}</div>
      </div>
    </div>
  );
}
