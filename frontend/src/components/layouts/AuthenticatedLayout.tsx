import { Outlet } from "react-router-dom";
import { Navbar } from "./Navbar";

/**
 * Shared layout foundation for all authenticated role-specific dashboards
 * (Candidate, Employer/Institution, Admin, and future Support/Reviewer/Recruiter portals).
 * Intentionally excludes the public website Footer so dashboards behave as full-height workspaces.
 */
export function AuthenticatedLayout() {
  return (
    <div
      className="flex min-h-screen flex-col bg-[#F5F6FA]"
      style={{ ["--se-navbar-height" as string]: "84px" }}
    >
      <Navbar />
      <main className="flex flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}
