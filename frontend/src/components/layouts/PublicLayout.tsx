import { Outlet } from "react-router-dom";
import { Footer } from "./Footer";
import { Navbar } from "./Navbar";

/**
 * Layout wrapper for all public marketing, informational, auth, and job-discovery routes.
 * Renders the global Navbar, page content, and public ShikshaElite Footer.
 */
export function PublicLayout() {
  return (
    <div
      className="flex min-h-screen flex-col bg-[#F3F6FA]"
      style={{ ["--se-navbar-height" as string]: "92px" }}
    >
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
