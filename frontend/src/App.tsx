import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/app/providers/AuthProvider";
import {
  AdminProtectedRoute,
  CandidateProtectedRoute,
  EmployerProtectedRoute,
} from "@/app/router/ProtectedRoute";
import { AuthenticatedLayout } from "@/components/layouts/AuthenticatedLayout";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { HomePage } from "@/features/home/HomePage";
import { JobsSearchPage } from "@/features/jobs/JobsSearchPage";
import { JobDetailPage } from "@/features/jobs/JobDetailPage";
import { JobApplicationPage } from "@/features/jobs/JobApplicationPage";
import { LoginPage } from "@/features/auth/LoginPage";
import { EmployerLoginPage } from "@/features/auth/EmployerLoginPage";
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from "@/features/auth/PasswordResetPages";
import { CandidateRegisterPage } from "@/features/auth/CandidateRegisterPage";
import { EmployerRegisterPage } from "@/features/auth/EmployerRegisterPage";
import { CandidateDashboardPage } from "@/features/candidates/CandidateDashboardPage";
import { EmployerDashboardPage } from "@/features/employers/EmployerDashboardPage";
import { AdminDashboardPage } from "@/features/admin/AdminDashboardPage";
import { AdminApplicationDetailPage } from "@/features/admin/AdminApplicationDetailPage";
import { AdminCandidateDetailPage } from "@/features/admin/AdminCandidateDetailPage";
import { AdminCreateJobPage } from "@/features/admin/AdminCreateJobPage";
import { AdminLoginPage } from "@/features/admin/AdminLoginPage";
import { AgreementManagementPage } from "@/features/agreements/AgreementManagementPage";
import { AgreementCreatorPage } from "@/features/agreements/AgreementCreatorPage";
import { AgreementTemplatesPage } from "@/features/agreements/AgreementTemplatesPage";
import { InvoiceManagementPage } from "@/features/admin/invoices/InvoiceManagementPage";
import { InvoiceBuilderPage } from "@/features/admin/invoices/InvoiceBuilderPage";
import { AuthorizedSignaturePage } from "@/features/admin/settings/AuthorizedSignaturePage";
import { AdminLocationsPage } from "@/features/admin/locations/AdminLocationsPage";
import {
  AboutPage,
  CareerResourcesPage,
  ContactPage,
  ForSchoolsPage,
  InstitutionsPage,
  PrivacyPage,
} from "@/features/institutions/PublicPages";
import { ServicesPage } from "@/features/services/ServicesPage";
import { ServiceDetailPage } from "@/features/services/ServiceDetailPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export function AppRoutes() {
  return (
    <Routes>
      {/* PUBLIC WEBSITE ROUTES (Navbar + Content + Public Footer) */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/jobs" element={<JobsSearchPage />} />
        <Route
          path="/teaching-jobs"
          element={
            <JobsSearchPage
              defaultTrack="TEACHING"
              heading="Teaching Jobs Across India"
              subheading="Pre-Primary, PRT, TGT, PGT, Competitive Exam Faculty & Specialist Teaching vacancies."
            />
          }
        />
        <Route
          path="/non-teaching-jobs"
          element={
            <JobsSearchPage
              defaultTrack="NON_TEACHING"
              heading="Non-Teaching School & Education Careers"
              subheading="Administration, Admissions, Accounts, HR, IT, Academic Support, Operations & Front Office."
            />
          }
        />
        <Route
          path="/leadership-jobs"
          element={
            <JobsSearchPage
              defaultTrack="LEADERSHIP"
              heading="Education Leadership Opportunities"
              subheading="Principal, Vice Principal, Head of School, Academic Director, HOD & Coordinator roles."
            />
          }
        />
        <Route path="/jobs/:slug" element={<JobDetailPage />} />
        <Route path="/jobs/:slug/apply" element={<JobApplicationPage />} />

        <Route path="/for-schools" element={<ForSchoolsPage />} />
        <Route path="/institutions" element={<InstitutionsPage />} />
        <Route path="/services" element={<ServicesPage />} />
        <Route path="/services/:slug" element={<ServiceDetailPage />} />
        <Route path="/career-resources" element={<CareerResourcesPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />

        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/reset-password/:uid/:token" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/candidate/register" element={<CandidateRegisterPage />} />
        <Route path="/employer/register" element={<EmployerRegisterPage />} />

        {/* Legacy route redirects */}
        <Route path="/find-jobs" element={<Navigate to="/jobs" replace />} />
        <Route path="/hire-educators" element={<Navigate to="/jobs" replace />} />
        <Route path="/institutional-solutions" element={<Navigate to="/institutions" replace />} />
        <Route path="/educator/login" element={<Navigate to="/login" replace />} />
        <Route path="/admin" element={<Navigate to="/admin/login" replace />} />
      </Route>

      {/* DEDICATED AUTHENTICATION PORTALS (No Public Header / No Public Footer) */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/candidate/login" element={<LoginPage />} />
      <Route path="/employer/login" element={<EmployerLoginPage />} />
      <Route path="/admin/login" element={<AdminLoginPage />} />

      {/* DEDICATED EMPLOYER WORKSPACE ROUTES (EmployerLayout — No Public Footer) */}
      {[
        { path: "/employer/dashboard", section: "overview" as const },
        { path: "/employer/jobs/create", section: "jobs-create" as const },
        { path: "/employer/jobs", section: "jobs" as const },
        { path: "/employer/jobs/drafts", section: "jobs-drafts" as const },
        { path: "/employer/jobs/pending", section: "jobs-pending" as const },
        { path: "/employer/jobs/published", section: "jobs-published" as const },
        { path: "/employer/jobs/expired", section: "jobs-expired" as const },
        { path: "/employer/applicants", section: "applicants" as const },
        { path: "/employer/shortlisted", section: "shortlisted" as const },
        { path: "/employer/interviews", section: "interviews" as const },
        { path: "/employer/offers", section: "offers" as const },
        { path: "/employer/profile", section: "profile" as const },
        { path: "/employer/branches", section: "branches" as const },
        { path: "/employer/team", section: "team" as const },
        { path: "/employer/analytics", section: "analytics" as const },
        { path: "/employer/notifications", section: "notifications" as const },
        { path: "/employer/security", section: "security" as const },
      ].map((r) => (
        <Route
          key={r.path}
          path={r.path}
          element={
            <EmployerProtectedRoute>
              <EmployerDashboardPage section={r.section} />
            </EmployerProtectedRoute>
          }
        />
      ))}

      {/* DEDICATED ADMIN WORKSPACE ROUTES (AdminLayout — No Public Footer) */}
      <Route
        path="/admin/jobs/create"
        element={
          <AdminProtectedRoute>
            <AdminCreateJobPage />
          </AdminProtectedRoute>
        }
      />
      <Route
        path="/admin/applications/:applicationId"
        element={
          <AdminProtectedRoute>
            <AdminApplicationDetailPage />
          </AdminProtectedRoute>
        }
      />
      <Route
        path="/admin/candidates/:candidateId"
        element={
          <AdminProtectedRoute>
            <AdminCandidateDetailPage />
          </AdminProtectedRoute>
        }
      />
      <Route
        path="/admin/agreements"
        element={
          <AdminProtectedRoute>
            <AgreementManagementPage />
          </AdminProtectedRoute>
        }
      />
      <Route
        path="/admin/agreements/new"
        element={
          <AdminProtectedRoute>
            <AgreementCreatorPage />
          </AdminProtectedRoute>
        }
      />
      <Route
        path="/admin/agreements/:id/edit"
        element={
          <AdminProtectedRoute>
            <AgreementCreatorPage />
          </AdminProtectedRoute>
        }
      />
      <Route
        path="/admin/agreements/templates"
        element={
          <AdminProtectedRoute>
            <AgreementTemplatesPage />
          </AdminProtectedRoute>
        }
      />
      <Route
        path="/admin/settings/signature"
        element={
          <AdminProtectedRoute>
            <AuthorizedSignaturePage />
          </AdminProtectedRoute>
        }
      />
      <Route
        path="/admin/locations"
        element={
          <AdminProtectedRoute>
            <AdminLocationsPage />
          </AdminProtectedRoute>
        }
      />
      {[
        { path: "/admin/dashboard", section: "overview" as const },
        { path: "/admin/jobs", section: "jobs" as const },
        { path: "/admin/jobs/pending", section: "jobs-pending" as const },
        { path: "/admin/jobs/approved", section: "jobs-approved" as const },
        { path: "/admin/jobs/rejected", section: "jobs-rejected" as const },
        { path: "/admin/jobs/expired", section: "jobs-expired" as const },
        { path: "/admin/employers", section: "employers" as const },
        { path: "/admin/candidates", section: "candidates" as const },
        { path: "/admin/applications", section: "applications" as const },
        { path: "/admin/taxonomy", section: "taxonomy" as const },
        { path: "/admin/notifications", section: "notifications" as const },
        { path: "/admin/settings/email-templates", section: "notifications" as const },
        { path: "/admin/reports", section: "reports" as const },
        { path: "/admin/audit-logs", section: "audit-logs" as const },
        { path: "/admin/users", section: "users" as const },
        { path: "/admin/settings", section: "settings" as const },
        { path: "/admin/security", section: "security" as const },
      ].map((r) => (
        <Route
          key={r.path}
          path={r.path}
          element={
            <AdminProtectedRoute>
              <AdminDashboardPage section={r.section} />
            </AdminProtectedRoute>
          }
        />
      ))}

      {/* ADMIN INVOICE GENERATOR ROUTES */}
      <Route
        path="/admin/invoices"
        element={
          <AdminProtectedRoute>
            <InvoiceManagementPage />
          </AdminProtectedRoute>
        }
      />
      <Route
        path="/admin/invoices/new"
        element={
          <AdminProtectedRoute>
            <InvoiceBuilderPage />
          </AdminProtectedRoute>
        }
      />
      <Route
        path="/admin/invoices/:id/edit"
        element={
          <AdminProtectedRoute>
            <InvoiceBuilderPage />
          </AdminProtectedRoute>
        }
      />

      {/* AUTHENTICATED WORKSPACE ROUTES (No Public Footer) */}
      <Route element={<AuthenticatedLayout />}>
        <Route
          path="/candidate/dashboard"
          element={
            <CandidateProtectedRoute>
              <CandidateDashboardPage section="overview" />
            </CandidateProtectedRoute>
          }
        />
        <Route
          path="/candidate/profile"
          element={
            <CandidateProtectedRoute>
              <CandidateDashboardPage section="profile" />
            </CandidateProtectedRoute>
          }
        />
        <Route
          path="/candidate/resume"
          element={
            <CandidateProtectedRoute>
              <CandidateDashboardPage section="resume" />
            </CandidateProtectedRoute>
          }
        />
        <Route
          path="/candidate/applications"
          element={
            <CandidateProtectedRoute>
              <CandidateDashboardPage section="applications" />
            </CandidateProtectedRoute>
          }
        />
        <Route
          path="/candidate/saved-jobs"
          element={
            <CandidateProtectedRoute>
              <CandidateDashboardPage section="saved-jobs" />
            </CandidateProtectedRoute>
          }
        />
        <Route
          path="/candidate/preferences"
          element={
            <CandidateProtectedRoute>
              <CandidateDashboardPage section="preferences" />
            </CandidateProtectedRoute>
          }
        />
        <Route
          path="/candidate/notifications"
          element={
            <CandidateProtectedRoute>
              <CandidateDashboardPage section="notifications" />
            </CandidateProtectedRoute>
          }
        />
        <Route
          path="/candidate/settings"
          element={
            <CandidateProtectedRoute>
              <CandidateDashboardPage section="settings" />
            </CandidateProtectedRoute>
          }
        />
        <Route
          path="/candidate/settings/security"
          element={
            <CandidateProtectedRoute>
              <CandidateDashboardPage section="security" />
            </CandidateProtectedRoute>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
