import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderTree,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PenTool,
  ReceiptText,
  Settings,
  Shield,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/app/providers/AuthProvider";

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  roles?: string[];
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

const adminNavGroups: NavGroup[] = [
  {
    heading: "Main",
    items: [
      { label: "Overview", to: "/admin/dashboard", icon: LayoutDashboard },
      { label: "Job Management", to: "/admin/jobs", icon: Briefcase },
      { label: "Job Moderation", to: "/admin/jobs/pending", icon: ClipboardCheck, roles: ["SUPER_ADMIN", "ADMIN", "MODERATOR"] },
      { label: "Applications", to: "/admin/applications", icon: FileSpreadsheet, roles: ["SUPER_ADMIN", "ADMIN", "RECRUITER"] },
    ],
  },
  {
    heading: "People",
    items: [
      { label: "Candidates", to: "/admin/candidates", icon: Users, roles: ["SUPER_ADMIN", "ADMIN", "RECRUITER"] },
      { label: "Employers & Institutions", to: "/admin/employers", icon: Building2, roles: ["SUPER_ADMIN", "ADMIN", "MODERATOR"] },
    ],
  },
  {
    heading: "Finance & Documents",
    items: [
      { label: "Invoice Generator", to: "/admin/invoices", icon: ReceiptText, roles: ["SUPER_ADMIN", "ADMIN"] },
      { label: "Agreement Management", to: "/admin/agreements", icon: FileCheck2, roles: ["SUPER_ADMIN", "ADMIN"] },
      { label: "MOU / SLA Generator", to: "/admin/agreements/new", icon: FilePlus2, roles: ["SUPER_ADMIN", "ADMIN"] },
      { label: "Document Templates", to: "/admin/agreements/templates", icon: FileText, roles: ["SUPER_ADMIN", "ADMIN"] },
      { label: "Authorized Signature", to: "/admin/settings/signature", icon: PenTool, roles: ["SUPER_ADMIN"] },
    ],
  },
  {
    heading: "Platform",
    items: [
      { label: "Categories & Taxonomy", to: "/admin/taxonomy", icon: FolderTree, roles: ["SUPER_ADMIN", "ADMIN"] },
      { label: "Locations Master", to: "/admin/locations", icon: MapPin, roles: ["SUPER_ADMIN", "ADMIN"] },
      { label: "Notifications & Templates", to: "/admin/notifications", icon: Bell, roles: ["SUPER_ADMIN", "ADMIN"] },
      { label: "Reports & Analytics", to: "/admin/reports", icon: BarChart3, roles: ["SUPER_ADMIN", "ADMIN"] },
    ],
  },
  {
    heading: "System",
    items: [
      { label: "Audit Logs", to: "/admin/audit-logs", icon: Activity, roles: ["SUPER_ADMIN", "ADMIN", "MODERATOR"] },
      { label: "Admin Users & Roles", to: "/admin/users", icon: UserCog, roles: ["SUPER_ADMIN"] },
      { label: "Settings", to: "/admin/settings", icon: Settings, roles: ["SUPER_ADMIN", "ADMIN"] },
      { label: "Security & Sessions", to: "/admin/security", icon: Shield },
    ],
  },
];

export function AdminLayout({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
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
    navigate("/admin/login");
  };

  const userRole = user?.role || "";

  const sidebarBody = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col justify-between bg-[#061329] text-white">
      <div>
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          {!isCollapsed && (
            <Link to="/admin/dashboard" className="text-lg font-extrabold tracking-tight text-white">
              Shiksha<span className="text-[#F5B400]">Elite</span>
              <span className="ml-2 text-[10px] font-bold uppercase tracking-widest text-[#C7A35A]">
                Admin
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

        {/* Grouped Navigation */}
        <div className="space-y-4 px-2.5 py-4">
          {adminNavGroups.map((group) => {
            const visibleItems = group.items.filter(
              (item) => !item.roles || item.roles.includes(userRole)
            );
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
                  const active =
                    location.pathname === item.to ||
                    (item.to === "/admin/invoices" && location.pathname.startsWith("/admin/invoices"));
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

      {/* Logout */}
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
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 bg-[#061329] transition-all duration-200 lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto ${
          collapsed ? "w-[72px]" : "w-[260px]"
        }`}
      >
        {sidebarBody(collapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[270px] shrink-0 overflow-y-auto bg-[#061329] shadow-2xl">
            {sidebarBody(false)}
          </div>
          <button
            type="button"
            aria-label="Close admin menu"
            className="flex-1 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Admin Bar */}
        <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-4 border-b border-[#E5E9F0] bg-white px-5 py-3 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-sm border border-[#E5E9F0] text-[#102B50] lg:hidden"
              aria-label="Toggle admin menu"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#C7A35A]">
                SHIKSHAELITE ADMINISTRATION
              </p>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-[#102B50] sm:text-xl">
                  {title}
                </h1>
              </div>
              {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {actions}
            <div className="hidden items-center gap-2 border-l border-[#E5E9F0] pl-3 sm:flex">
              <div className="text-right">
                <p className="text-xs font-bold text-[#102B50]">{user?.full_name}</p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#2459A6]">
                  {user?.role.replace("_", " ")}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Workspace Content */}
        <main className="flex-1 p-5 sm:p-8">{children}</main>
      </div>
    </div>
  );
}
