import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bookmark,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  Copy,
  ExternalLink,
  Flag,
  GraduationCap,
  Linkedin,
  Mail,
  MapPin,
  Share2,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAuth } from "@/app/providers/AuthProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { formatSalary } from "@/lib/utilities/cn";
import type { Job } from "@/types";

export function JobDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [saveMessage, setSaveMessage] = useState("");
  const [shareMessage, setShareMessage] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportDone, setReportDone] = useState(false);

  const { data: job, isLoading, isError } = useQuery<Job>({
    queryKey: ["jobs", "detail", slug],
    queryFn: async () => (await apiClient.get(`/jobs/${slug}/`)).data,
    enabled: Boolean(slug),
  });

  const { data: related } = useQuery<Job[]>({
    queryKey: ["jobs", "related", slug],
    queryFn: async () => (await apiClient.get(`/jobs/${slug}/related/`)).data,
    enabled: Boolean(slug),
  });

  const saveMutation = useMutation({
    mutationFn: async () => apiClient.post("/applications/saved/", { job: job!.id }),
    onSuccess: () => setSaveMessage("Saved to your dashboard."),
    onError: () => setSaveMessage("Could not save job. Please sign in as a candidate."),
  });

  const reportMutation = useMutation({
    mutationFn: async () =>
      apiClient.post("/audit/reported-jobs/", {
        job: job!.id,
        reason: reportReason || "Policy concern",
      }),
    onSuccess: () => {
      setReportDone(true);
      setReportOpen(false);
      setReportReason("");
    },
  });

  const handleApplyNow = () => {
    navigate(`/jobs/${slug}/apply`);
  };

  const shareUrl = typeof window !== "undefined" ? window.location.href : "";
  const shareTitle = job ? `${job.title} at ${job.organisation_name}` : "ShikshaElite Career Opportunity";

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareMessage("Link copied to clipboard.");
      setTimeout(() => setShareMessage(""), 2500);
    } catch {
      setShareMessage("Unable to copy link.");
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] px-6 py-10 md:px-10">
        <div className="mx-auto max-w-6xl space-y-6">
          <Skeleton className="h-40 w-full" />
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <Skeleton className="h-96 w-full" />
            <Skeleton className="h-80 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (isError || !job) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] px-6 py-20 text-center">
        <div className="mx-auto max-w-xl border border-[#E5E7EB] bg-white p-10 shadow-xs">
          <h1 className="text-2xl font-bold text-[#071B4D]">Vacancy Not Available</h1>
          <p className="mt-2 text-sm text-[#64748B]">
            This position may have closed, expired, or been removed by moderation.
          </p>
          <Link to="/jobs" className="mt-6 inline-block">
            <button
              type="button"
              className="cursor-pointer bg-[#071B4D] px-6 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#F4B400] hover:text-[#071B4D]"
            >
              Browse Active Jobs
            </button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] pb-16 pt-6 md:pt-8">
      <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6 lg:px-8">
        {/* TOP HEADER SECTION (Reference Layout 3) */}
        <section className="border border-[#E5E7EB] bg-white p-6 shadow-xs sm:p-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-start">
            {/* Left: Title, Location, Department, Back link */}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="blue">{job.track.replace("_", "-")}</Badge>
                <Badge variant="secondary">{job.category_name}</Badge>
                {job.subject_or_department && (
                  <Badge variant="secondary">{job.subject_or_department}</Badge>
                )}
              </div>

              <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#071B4D] sm:text-3xl">
                {job.title}
              </h1>

              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#475569]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#071B4D]">
                  <Building2 className="h-4 w-4 text-[#64748B]" />
                  {job.organisation_name}
                </span>
                {job.organisation_verified && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verified Employer
                  </span>
                )}
              </p>

              <p className="mt-1.5 flex items-center gap-1.5 text-sm text-[#475569]">
                <MapPin className="h-4 w-4 shrink-0 text-[#2459A6]" />
                <span>
                  {job.formatted_location || `${job.city}, ${job.state}`}
                  {job.country ? `, ${job.country}` : ""}
                </span>
              </p>

              <div className="mt-6">
                <Link
                  to="/jobs"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#071B4D] transition-colors hover:text-[#2459A6]"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Back to search results
                </Link>
              </div>
            </div>

            {/* Right: Apply Now + Share this job + Save */}
            <div className="flex w-full shrink-0 flex-col gap-3 md:w-[240px]">
              <button
                type="button"
                onClick={handleApplyNow}
                className="h-12 w-full cursor-pointer bg-[#071B4D] px-6 text-xs font-bold uppercase tracking-[0.15em] text-white transition-colors hover:bg-[#F4B400] hover:text-[#071B4D]"
              >
                Apply Now
              </button>

              <div className="pt-1">
                <p className="mb-2 text-xs font-bold text-[#071B4D]">Share this job:</p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Share on LinkedIn"
                    className="flex h-9 w-9 items-center justify-center border border-[#CBD5E1] bg-white text-[#071B4D] transition-colors hover:border-[#071B4D] hover:bg-[#071B4D] hover:text-white"
                  >
                    <Linkedin className="h-4 w-4" />
                  </a>
                  <a
                    href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareTitle)}&url=${encodeURIComponent(shareUrl)}`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Share on X"
                    className="flex h-9 w-9 items-center justify-center border border-[#CBD5E1] bg-white text-[#071B4D] transition-colors hover:border-[#071B4D] hover:bg-[#071B4D] hover:text-white"
                  >
                    <Share2 className="h-4 w-4" />
                  </a>
                  <a
                    href={`mailto:?subject=${encodeURIComponent(shareTitle)}&body=${encodeURIComponent(`${shareTitle}\n${shareUrl}`)}`}
                    aria-label="Share via Email"
                    className="flex h-9 w-9 items-center justify-center border border-[#CBD5E1] bg-white text-[#071B4D] transition-colors hover:border-[#071B4D] hover:bg-[#071B4D] hover:text-white"
                  >
                    <Mail className="h-4 w-4" />
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    aria-label="Copy job link"
                    className="flex h-9 w-9 cursor-pointer items-center justify-center border border-[#CBD5E1] bg-white text-[#071B4D] transition-colors hover:border-[#071B4D] hover:bg-[#071B4D] hover:text-white"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!user) return navigate(`/login?next=/jobs/${slug}`);
                      saveMutation.mutate();
                    }}
                    aria-label="Save job"
                    title="Save job"
                    className="flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#071B4D] transition-colors hover:border-[#F4B400] hover:bg-[#FFF8E1]"
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    Save
                  </button>
                </div>
                {shareMessage && <p className="mt-1.5 text-xs text-emerald-700">{shareMessage}</p>}
                {saveMessage && <p className="mt-1.5 text-xs text-emerald-700">{saveMessage}</p>}
              </div>
            </div>
          </div>
        </section>

        {/* MAIN CONTENT — TWO-COLUMN LAYOUT */}
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
          {/* LEFT COLUMN: Job Description */}
          <main className="space-y-6">
            <article className="border border-[#E5E7EB] bg-white p-6 shadow-xs sm:p-8">
              <h2 className="border-b border-[#E5E7EB] pb-3 text-lg font-extrabold text-[#071B4D]">
                Position Summary
              </h2>

              {/* Job Overview grid */}
              <div className="mt-5 grid gap-4 border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Compensation
                  </p>
                  <p className="mt-1 font-bold text-[#071B4D] tabular-nums">
                    {formatSalary(job.salary_min, job.salary_max, job.salary_period)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Experience
                  </p>
                  <p className="mt-1 flex items-center gap-1 font-bold text-[#071B4D] tabular-nums">
                    <Briefcase className="h-3.5 w-3.5 text-[#2459A6]" />
                    {job.min_experience_years}
                    {job.max_experience_years ? `–${job.max_experience_years}` : "+"} years
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Employment Type
                  </p>
                  <p className="mt-1 font-bold text-[#071B4D]">
                    {job.employment_type.replace("_", " ")} • {job.work_mode.replace("_", " ")}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Application Deadline
                  </p>
                  <p className="mt-1 flex items-center gap-1 font-bold text-[#071B4D] tabular-nums">
                    <Calendar className="h-3.5 w-3.5 text-[#2459A6]" />
                    {job.closing_date || "Open until filled"}
                  </p>
                </div>
              </div>

              <div className="mt-7 space-y-7 text-sm leading-7 text-[#334155]">
                <section>
                  <h3 className="text-base font-bold text-[#071B4D]">Job Overview</h3>
                  <p className="mt-2 whitespace-pre-line">{job.description}</p>
                </section>

                {job.responsibilities && job.responsibilities.length > 0 && (
                  <section>
                    <h3 className="text-base font-bold text-[#071B4D]">
                      What You&apos;ll Do — Responsibilities
                    </h3>
                    <ul className="mt-2.5 list-disc space-y-2 pl-5">
                      {job.responsibilities.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </section>
                )}

                {job.qualification_required && (
                  <section>
                    <h3 className="text-base font-bold text-[#071B4D]">Required Qualifications</h3>
                    <p className="mt-2 flex items-start gap-2 font-medium text-[#071B4D]">
                      <GraduationCap className="mt-1 h-4 w-4 shrink-0 text-[#2459A6]" />
                      <span>{job.qualification_required}</span>
                    </p>
                  </section>
                )}

                {(job.board_curriculum || job.grade_levels?.length > 0 || job.institution_type) && (
                  <section>
                    <h3 className="text-base font-bold text-[#071B4D]">Preferred Qualifications</h3>
                    <ul className="mt-2 list-disc space-y-1.5 pl-5">
                      {job.board_curriculum && (
                        <li>Experience with {job.board_curriculum} curriculum/board</li>
                      )}
                      {job.grade_levels?.length > 0 && (
                        <li>Prior teaching/support across grades: {job.grade_levels.join(", ")}</li>
                      )}
                      {job.institution_type && (
                        <li>Familiarity with {job.institution_type} environments</li>
                      )}
                    </ul>
                  </section>
                )}

                {job.required_skills && job.required_skills.length > 0 && (
                  <section>
                    <h3 className="text-base font-bold text-[#071B4D]">Skills and Competencies</h3>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {job.required_skills.map((skill, idx) => (
                        <span
                          key={idx}
                          className="border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-[#071B4D]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </section>
                )}

                <section>
                  <h3 className="text-base font-bold text-[#071B4D]">
                    The Team — {job.organisation_name}
                  </h3>
                  <p className="mt-2">
                    {job.organisation_description ||
                      `${job.organisation_name} is a verified education employer on ShikshaElite committed to academic excellence and transparent recruitment.`}
                  </p>
                  {job.organisation_website && (
                    <a
                      href={job.organisation_website}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#2459A6] hover:underline"
                    >
                      Visit Institution Website <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </section>

                {(job.has_accommodation ||
                  job.has_food ||
                  (job.benefits && job.benefits.length > 0) ||
                  job.application_instructions ||
                  job.number_of_openings) && (
                  <section>
                    <h3 className="text-base font-bold text-[#071B4D]">Additional Information</h3>
                    {job.number_of_openings && (
                      <p className="mt-1.5 text-sm text-[#475569] tabular-nums">
                        Number of openings: <strong className="text-[#071B4D]">{job.number_of_openings}</strong>
                      </p>
                    )}
                    {(job.has_accommodation || job.has_food || (job.benefits && job.benefits.length > 0)) && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {job.has_accommodation && <Badge variant="success">Accommodation Provided</Badge>}
                        {job.has_food && <Badge variant="success">Meals Provided</Badge>}
                        {job.benefits?.map((b, idx) => (
                          <Badge key={idx} variant="secondary">
                            {b}
                          </Badge>
                        ))}
                      </div>
                    )}
                    {job.application_instructions && (
                      <p className="mt-3 whitespace-pre-line text-sm text-[#475569]">
                        {job.application_instructions}
                      </p>
                    )}
                  </section>
                )}
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#E5E7EB] pt-6">
                <button
                  type="button"
                  onClick={handleApplyNow}
                  className="cursor-pointer bg-[#071B4D] px-8 py-3 text-xs font-bold uppercase tracking-[0.15em] text-white transition-colors hover:bg-[#F4B400] hover:text-[#071B4D]"
                >
                  Apply Now
                </button>

                <button
                  type="button"
                  onClick={() => setReportOpen((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-red-600"
                >
                  <Flag className="h-3.5 w-3.5" /> Report this job
                </button>
              </div>

              {reportDone && (
                <p className="mt-3 text-xs text-emerald-700">
                  Thank you. Our moderation team will review this report.
                </p>
              )}
              {reportOpen && (
                <div className="mt-4 max-w-md space-y-2 border border-[#E5E7EB] bg-[#F8FAFC] p-4">
                  <Textarea
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Describe the issue (e.g. fee demanded, misleading details)..."
                    rows={2}
                  />
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={reportMutation.isPending}
                    onClick={() => reportMutation.mutate()}
                  >
                    Submit Report
                  </Button>
                </div>
              )}
            </article>

            {/* Candidate Safety Warning */}
            <div className="flex items-start gap-3 border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="font-bold">Candidate Safety Notice</p>
                <p className="mt-0.5 text-xs leading-5">
                  Never pay an employer, recruiter, or third party to secure an interview or job
                  opportunity. ShikshaElite strictly prohibits candidate placement fees.
                </p>
              </div>
            </div>
          </main>

          {/* RIGHT COLUMN: Similar Jobs Sidebar */}
          <aside className="space-y-4">
            <div className="sticky top-24 border border-[#E5E7EB] bg-white shadow-xs">
              <div className="bg-[#071B4D] px-5 py-3.5">
                <h2 className="text-sm font-bold text-white">Similar jobs</h2>
              </div>

              {related && related.length > 0 ? (
                <ul className="divide-y divide-[#E5E7EB]">
                  {related.map((item) => {
                    const snippet = item.description
                      ? item.description.replace(/\s+/g, " ").trim().slice(0, 95) +
                        (item.description.length > 95 ? "…" : "")
                      : "";
                    return (
                      <li key={item.id}>
                        <Link
                          to={`/jobs/${item.slug}`}
                          className="group block px-5 py-4 transition-colors hover:bg-[#F8FAFC]"
                        >
                          <h3 className="text-sm font-bold leading-snug text-[#2459A6] group-hover:text-[#071B4D] group-hover:underline">
                            {item.title}
                          </h3>
                          <p className="mt-1 text-xs text-[#64748B]">
                            {item.city}, {item.state}
                            {item.category_name ? ` · ${item.category_name}` : ""}
                          </p>
                          {snippet && (
                            <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[#475569]">
                              {snippet}
                            </p>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="px-5 py-6 text-center text-xs text-[#64748B]">
                  No similar jobs found right now.
                </div>
              )}

              <div className="border-t border-[#E5E7EB] bg-[#F8FAFC] px-5 py-3 text-center">
                <Link
                  to="/jobs"
                  className="text-xs font-bold uppercase tracking-wider text-[#071B4D] hover:text-[#2459A6]"
                >
                  View all open jobs →
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
