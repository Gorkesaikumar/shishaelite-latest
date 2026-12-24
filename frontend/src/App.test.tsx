import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App, { AppRoutes } from "./App";
import * as AuthProviderModule from "@/app/providers/AuthProvider";
import { apiClient } from "@/lib/api/client";

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

describe("ShikshaElite App", () => {
  it("renders the refined ShikshaElite hero, navigation, and job search with public footer", () => {
    render(<App />);
    expect(screen.getByText(/^Empowering Education\. Elevating Futures\.$/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Explore Teaching Jobs/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Explore Non-Teaching Jobs/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Explore Leadership Jobs/i })).toBeInTheDocument();

    // Updated 9-item header navigation
    const mainNav = within(screen.getByRole("navigation", { name: /Main navigation/i }));
    const header = within(screen.getByRole("banner"));
    const jobsBtn = mainNav.getByRole("button", { name: /^Jobs$/i });
    expect(jobsBtn).toBeInTheDocument();
    expect(mainNav.getByRole("button", { name: /^Who we are$/i })).toBeInTheDocument();
    const employerSolutionsBtn = mainNav.getByRole("button", { name: /^Employer Solutions$/i });
    expect(employerSolutionsBtn).toBeInTheDocument();
    expect(mainNav.queryByRole("button", { name: /^What we do$/i })).not.toBeInTheDocument();
    expect(mainNav.getByRole("link", { name: /^Educator Careers$/i })).toHaveAttribute("href", "/jobs");
    const aboutBtn = mainNav.getByRole("button", { name: /^About Us$/i });
    expect(aboutBtn).toBeInTheDocument();
    const contactBtn = mainNav.getByRole("button", { name: /^Contact$/i });
    expect(contactBtn).toBeInTheDocument();
    expect(header.getByRole("link", { name: /^Search$/i })).toHaveAttribute("href", "/jobs");
    expect(header.queryByText(/IN - EN/i)).not.toBeInTheDocument();
    expect(header.queryByRole("link", { name: /^Admin Login$/i })).not.toBeInTheDocument();
    expect(header.queryByRole("link", { name: /^Educator Login$/i })).not.toBeInTheDocument();
    expect(header.getByRole("button", { name: /^Login$/i })).toBeInTheDocument();
    expect(header.getByRole("button", { name: /^Register$/i })).toBeInTheDocument();

    // Jobs dropdown checks
    fireEvent.click(jobsBtn);
    const jobsMenu = within(screen.getByRole("menu", { name: /Jobs options/i }));
    expect(jobsMenu.getByRole("menuitem", { name: /^Teaching Jobs$/i })).toHaveAttribute("href", "/teaching-jobs");
    expect(jobsMenu.getByRole("menuitem", { name: /^Non-Teaching Jobs$/i })).toHaveAttribute("href", "/non-teaching-jobs");
    expect(jobsMenu.getByRole("menuitem", { name: /^Leadership Jobs$/i })).toHaveAttribute("href", "/leadership-jobs");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu", { name: /Jobs options/i })).not.toBeInTheDocument();

    // About Us dropdown checks
    fireEvent.click(aboutBtn);
    const aboutMenu = within(screen.getByRole("menu", { name: /About Us options/i }));
    expect(aboutMenu.getByRole("menuitem", { name: /^Our Story$/i })).toHaveAttribute("href", "/about");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu", { name: /About Us options/i })).not.toBeInTheDocument();

    // Contact dropdown checks
    fireEvent.click(contactBtn);
    const contactMenu = within(screen.getByRole("menu", { name: /Contact options/i }));
    expect(contactMenu.getByRole("menuitem", { name: /^Contact Us$/i })).toHaveAttribute("href", "/contact");
    expect(contactMenu.getByRole("menuitem", { name: /^Help & Support$/i })).toHaveAttribute("href", "/contact");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu", { name: /Contact options/i })).not.toBeInTheDocument();

    // LOGIN dropdown checks
    fireEvent.click(header.getByRole("button", { name: /^Login$/i }));
    const loginMenu = within(screen.getByRole("menu", { name: /Login options/i }));
    expect(loginMenu.getByText(/Login As/i)).toBeInTheDocument();
    expect(loginMenu.getByRole("menuitem", { name: /Candidate Login/i })).toHaveAttribute("href", "/candidate/login");
    expect(loginMenu.getByRole("menuitem", { name: /Institution Login/i })).toHaveAttribute("href", "/employer/login");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu", { name: /Login options/i })).not.toBeInTheDocument();

    // Employer Solutions mega menu: default Consulting, switch to Technology, Escape closes
    fireEvent.click(employerSolutionsBtn);
    const megaMenu = within(screen.getByRole("region", { name: /Employer Solutions mega menu/i }));
    expect(megaMenu.getByRole("tab", { name: /^Consulting$/i })).toHaveAttribute("aria-selected", "true");
    expect(megaMenu.getByRole("link", { name: /^All Services$/i })).toHaveAttribute("href", "/institutions");
    expect(megaMenu.getByRole("link", { name: /^Leadership Recruitment$/i })).toHaveAttribute("href", "/leadership-jobs");
    expect(megaMenu.getByRole("link", { name: /^Teacher Placement$/i })).toHaveAttribute("href", "/teaching-jobs");
    expect(megaMenu.getByRole("link", { name: /^School Setup & Affiliation$/i })).toHaveAttribute("href", "/institutions#consultation-form");
    expect(megaMenu.getByRole("link", { name: /^Branding & Marketing$/i })).toHaveAttribute("href", "/institutions#consultation-form");
    expect(megaMenu.getByRole("link", { name: /Explore services/i })).toHaveAttribute("href", "/institutions");

    const techTab = megaMenu.getByRole("tab", { name: /^Technology$/i });
    fireEvent.mouseEnter(techTab);
    expect(techTab).toHaveAttribute("aria-selected", "true");
    expect(megaMenu.getByRole("link", { name: /^ERP Implementation$/i })).toHaveAttribute("href", "/institutions#consultation-form");
    expect(megaMenu.getByRole("link", { name: /^HRMS Solutions$/i })).toHaveAttribute("href", "/institutions#consultation-form");
    expect(megaMenu.getByRole("link", { name: /^Digital Classrooms$/i })).toHaveAttribute("href", "/institutions#consultation-form");
    expect(megaMenu.getByRole("link", { name: /^Digital Transformation$/i })).toHaveAttribute("href", "/institutions#consultation-form");
    expect(megaMenu.getByRole("link", { name: /Explore solution/i })).toHaveAttribute("href", "/institutions#consultation-form");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("region", { name: /Employer Solutions mega menu/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Find your next opportunity\./i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Search Jobs/i })).toBeInTheDocument();
    expect(screen.getByText(/ONE ECOSYSTEM\. TWO PATHS\./i)).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Admin Portal$/i })).toHaveAttribute("href", "/admin/login");
  });

  it("renders /admin/login without public footer", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <AuthProviderModule.AuthProvider>
          <MemoryRouter initialEntries={["/admin/login"]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProviderModule.AuthProvider>
      </QueryClientProvider>
    );
    expect(screen.getByText(/Welcome to ShikshaElite Admin Portal/i)).toBeInTheDocument();
    expect(screen.getByText(/Administrator Login/i)).toBeInTheDocument();
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
  });

  it("opens Register dropdown with candidate & institution options and renders /employer/login without footer", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const home = render(
      <QueryClientProvider client={qc}>
        <AuthProviderModule.AuthProvider>
          <MemoryRouter initialEntries={["/"]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProviderModule.AuthProvider>
      </QueryClientProvider>
    );
    const registerBtn = screen.getByRole("button", { name: /^Register$/i });
    fireEvent.click(registerBtn);
    expect(screen.getByRole("menuitem", { name: /For Educator/i })).toHaveAttribute(
      "href",
      "/candidate/register"
    );
    expect(
      screen.getByRole("menuitem", { name: /For Institution/i })
    ).toHaveAttribute("href", "/employer/register");
    home.unmount();

    render(
      <QueryClientProvider client={qc}>
        <AuthProviderModule.AuthProvider>
          <MemoryRouter initialEntries={["/employer/login"]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProviderModule.AuthProvider>
      </QueryClientProvider>
    );
    expect(screen.getByText(/Welcome Back/i)).toBeInTheDocument();
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
  });

  it("renders /candidate/login with split-screen layout and no public navbar or footer", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <AuthProviderModule.AuthProvider>
          <MemoryRouter initialEntries={["/candidate/login"]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProviderModule.AuthProvider>
      </QueryClientProvider>
    );
    expect(screen.getByText(/Your Next Career/i)).toBeInTheDocument();
    expect(screen.getByText(/Welcome Back/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Register as a Candidate$/i })).toHaveAttribute(
      "href",
      "/candidate/register"
    );
    expect(screen.getByRole("link", { name: /^Register Your Institution$/i })).toHaveAttribute(
      "href",
      "/employer/register"
    );
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: /Main navigation/i })).not.toBeInTheDocument();
  });

  it("excludes the public footer from authenticated candidate, employer, and admin dashboards", () => {
    const mockUseAuth = vi.spyOn(AuthProviderModule, "useAuth");

    const renderRoute = (path: string, role: "CANDIDATE" | "EMPLOYER_OWNER" | "ADMIN") => {
      mockUseAuth.mockReturnValue({
        user: {
          id: "u1",
          email: "user@example.com",
          full_name: "Test User",
          mobile_number: "9876543210",
          role,
          preferred_language: "en",
          is_email_verified: true,
          is_mobile_verified: false,
          consent_accepted: true,
          date_joined: new Date().toISOString(),
          organisation_id: null,
          organisation_status: null,
          organisation_name: null,
        },
        isLoading: false,
        refetchUser: vi.fn(),
        logout: vi.fn(),
      });
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      return render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={[path]}>
            <AppRoutes />
          </MemoryRouter>
        </QueryClientProvider>
      );
    };

    const cand = renderRoute("/candidate/dashboard", "CANDIDATE");
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
    cand.unmount();

    const candProfile = renderRoute("/candidate/profile", "CANDIDATE");
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
    candProfile.unmount();

    const emp = renderRoute("/employer/dashboard", "EMPLOYER_OWNER");
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
    emp.unmount();

    const admin = renderRoute("/admin/dashboard", "ADMIN");
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
    admin.unmount();

    mockUseAuth.mockRestore();
  });

  it("enforces strict portal route guards for Candidate, Employer, and Admin", () => {
    const mockUseAuth = vi.spyOn(AuthProviderModule, "useAuth");

    const renderWithRole = (
      path: string,
      role: "CANDIDATE" | "EMPLOYER_OWNER" | "SUPER_ADMIN"
    ) => {
      mockUseAuth.mockReturnValue({
        user: {
          id: "u1",
          email: "user@example.com",
          full_name: "Test User",
          mobile_number: "9876543210",
          role,
          preferred_language: "en",
          is_email_verified: true,
          is_mobile_verified: false,
          consent_accepted: true,
          date_joined: new Date().toISOString(),
          organisation_id: null,
          organisation_status: null,
          organisation_name: null,
        },
        isLoading: false,
        refetchUser: vi.fn(),
        logout: vi.fn(),
      });
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      return render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={[path]}>
            <AppRoutes />
          </MemoryRouter>
        </QueryClientProvider>
      );
    };

    const superOnCand = renderWithRole("/candidate/dashboard", "SUPER_ADMIN");
    expect(screen.getByText(/Unauthorized Portal Access/i)).toBeInTheDocument();
    superOnCand.unmount();

    const candOnEmp = renderWithRole("/employer/dashboard", "CANDIDATE");
    expect(screen.getByText(/Unauthorized Portal Access/i)).toBeInTheDocument();
    candOnEmp.unmount();

    const superOnEmp = renderWithRole("/employer/dashboard", "SUPER_ADMIN");
    expect(screen.getByText(/Unauthorized Portal Access/i)).toBeInTheDocument();
    superOnEmp.unmount();

    const candOnAdmin = renderWithRole("/admin/dashboard", "CANDIDATE");
    expect(screen.getByText(/Unauthorized Portal Access/i)).toBeInTheDocument();
    candOnAdmin.unmount();

    const empOnAdmin = renderWithRole("/admin/dashboard", "EMPLOYER_OWNER");
    expect(screen.getByText(/Unauthorized Portal Access/i)).toBeInTheDocument();
    empOnAdmin.unmount();

    mockUseAuth.mockRestore();
  });

  it("submits Candidate Login to /candidate/auth/login/ and shows generic error on cross-portal rejection", async () => {
    const postSpy = vi.spyOn(apiClient, "post").mockRejectedValueOnce({
      response: {
        status: 401,
        data: {
          detail:
            "Unable to sign in to this portal. Please check your credentials or use the correct login portal.",
        },
      },
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <AuthProviderModule.AuthProvider>
          <MemoryRouter initialEntries={["/candidate/login"]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProviderModule.AuthProvider>
      </QueryClientProvider>
    );

    fireEvent.change(screen.getByPlaceholderText(/you@example\.com/i), {
      target: { value: "superadmin@shikshaelite.com" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Enter your password/i), {
      target: { value: "Password123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Sign In/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith("/candidate/auth/login/", {
        email: "superadmin@shikshaelite.com",
        password: "Password123!",
      });
    });
    expect(
      await screen.findByText(/Unable to sign in to this portal\./i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Admin Dashboard/i)).not.toBeInTheDocument();

    postSpy.mockRestore();
  });
});
