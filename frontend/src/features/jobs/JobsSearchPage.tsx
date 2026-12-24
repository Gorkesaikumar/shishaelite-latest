import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionEyebrow } from "@/components/common/DesignSystem";
import { formatSalary } from "@/lib/utilities/cn";
import type { Job, JobFilterOptions, JobTrack, PaginatedResponse, TaxonomyBundle } from "@/types";

interface JobsSearchPageProps {
  defaultTrack?: JobTrack;
  heading?: string;
  subheading?: string;
}

const PAGE_SIZE = 20;

const EXPERIENCE_LEVEL_OPTIONS = [
  { value: "", label: "All Experience Levels" },
  { value: "entry", label: "Entry Level (0–2 yrs)" },
  { value: "experienced", label: "Experienced (3+ yrs)" },
  { value: "senior", label: "Senior / Leadership (7+ yrs)" },
];

export function JobsSearchPage({
  defaultTrack,
  heading = "Careers at ShikshaElite",
  subheading = "Explore verified teaching, non-teaching, and education leadership opportunities with leading schools and institutions across India.",
}: JobsSearchPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Active URL params
  const track = defaultTrack || searchParams.get("track") || "";
  const urlQ = searchParams.get("q") || searchParams.get("search") || "";
  const urlState = searchParams.get("state") || "";
  const urlCity = searchParams.get("city") || searchParams.get("location") || "";
  const urlCategoryName = searchParams.get("category_name") || searchParams.get("category") || "";
  const urlExperienceLevel = searchParams.get("experience_level") || "";
  const urlDepartment = searchParams.get("department") || searchParams.get("subject") || "";
  const page = Math.max(1, Number(searchParams.get("page") || "1"));

  // Form buffer for "Refine your search" sidebar
  const [keyword, setKeyword] = useState(urlQ);
  const [stateFilter, setStateFilter] = useState(urlState);
  const [cityFilter, setCityFilter] = useState(urlCity);
  const [categoryFilter, setCategoryFilter] = useState(urlCategoryName);
  const [experienceFilter, setExperienceFilter] = useState(urlExperienceLevel);
  const [departmentFilter, setDepartmentFilter] = useState(urlDepartment);

  // Keep local form synchronized when URL changes (e.g., navbar dropdown Entry Level / Experienced)
  useEffect(() => {
    setKeyword(urlQ);
    setStateFilter(urlState);
    setCityFilter(urlCity);
    setCategoryFilter(urlCategoryName);
    setExperienceFilter(urlExperienceLevel);
    setDepartmentFilter(urlDepartment);
  }, [urlQ, urlState, urlCity, urlCategoryName, urlExperienceLevel, urlDepartment]);

  const { data: filterOptions } = useQuery<JobFilterOptions>({
    queryKey: ["jobs", "filter-options"],
    queryFn: async () => (await apiClient.get("/jobs/filter-options/")).data,
    staleTime: 120_000,
  });

  const { data: taxonomy } = useQuery<TaxonomyBundle>({
    queryKey: ["taxonomy", "bundle"],
    queryFn: async () => (await apiClient.get("/taxonomy/bundle/")).data,
    staleTime: 300_000,
  });

  const stateOptions = useMemo(() => {
    const set = new Set<string>(filterOptions?.states || []);
    (taxonomy?.locations || []).forEach((l) => {
      if (l.state) set.add(l.state);
    });
    return Array.from(set).sort();
  }, [filterOptions, taxonomy]);

  const cityOptions = useMemo(() => {
    const set = new Set<string>(filterOptions?.cities || []);
    (taxonomy?.locations || []).forEach((l) => {
      if (l.city && (!stateFilter || l.state === stateFilter)) set.add(l.city);
    });
    return Array.from(set).sort();
  }, [filterOptions, taxonomy, stateFilter]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(filterOptions?.categories || []);
    const taxList =
      track === "TEACHING"
        ? taxonomy?.teaching_categories || []
        : track === "NON_TEACHING"
          ? taxonomy?.non_teaching_departments || []
          : track === "LEADERSHIP"
            ? taxonomy?.leadership_categories || []
            : [
                ...(taxonomy?.teaching_categories || []),
                ...(taxonomy?.non_teaching_departments || []),
                ...(taxonomy?.leadership_categories || []),
              ];
    taxList.forEach((c) => {
      if (c.name) set.add(c.name);
    });
    return Array.from(set).sort();
  }, [filterOptions, taxonomy, track]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>(filterOptions?.departments || []);
    (taxonomy?.subjects || []).forEach((s) => {
      if (s.name) set.add(s.name);
    });
    return Array.from(set).sort();
  }, [filterOptions, taxonomy]);

  const applyFilters = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const next = new URLSearchParams();
    if (!defaultTrack && track) next.set("track", track);
    if (keyword.trim()) next.set("q", keyword.trim());
    if (stateFilter) next.set("state", stateFilter);
    if (cityFilter) next.set("city", cityFilter);
    if (categoryFilter) next.set("category_name", categoryFilter);
    if (experienceFilter) next.set("experience_level", experienceFilter);
    if (departmentFilter) next.set("department", departmentFilter);
    next.set("page", "1");
    setSearchParams(next);
    setMobileFiltersOpen(false);
  };

  const clearFilters = () => {
    setKeyword("");
    setStateFilter("");
    setCityFilter("");
    setCategoryFilter("");
    setExperienceFilter("");
    setDepartmentFilter("");
    setSearchParams({});
    setMobileFiltersOpen(false);
  };

  const goToPage = (targetPage: number) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(targetPage));
    setSearchParams(next);
    window.scrollTo({ top: 320, behavior: "smooth" });
  };

  const queryString = new URLSearchParams({
    ...(track ? { track } : {}),
    ...(urlQ ? { q: urlQ } : {}),
    ...(urlState ? { state: urlState } : {}),
    ...(urlCity ? { city: urlCity } : {}),
    ...(urlCategoryName ? { category_name: urlCategoryName } : {}),
    ...(urlExperienceLevel ? { experience_level: urlExperienceLevel } : {}),
    ...(urlDepartment ? { department: urlDepartment } : {}),
    page: String(page),
  }).toString();

  const { data, isLoading, isError, refetch } = useQuery<PaginatedResponse<Job>>({
    queryKey: ["jobs", "list", queryString],
    queryFn: async ({ signal }) => (await apiClient.get(`/jobs/?${queryString}`, { signal })).data,
  });

  const totalCount = data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    const maxVisible = 6;
    let start = Math.max(1, page - Math.floor(maxVisible / 2));
    const end = Math.min(totalPages, start + maxVisible - 1);
    start = Math.max(1, end - maxVisible + 1);
    for (let p = start; p <= end; p++) pages.push(p);
    return pages;
  }, [page, totalPages]);

  const hasActiveFilters = Boolean(
    urlQ || urlState || urlCity || urlCategoryName || urlExperienceLevel || urlDepartment
  );

  const heroSubtitle =
    urlExperienceLevel === "entry"
      ? "Entry Level Opportunities"
      : urlExperienceLevel === "experienced"
        ? "Experienced Professional Roles"
        : "What impact will you make?";

  const filterForm = (
    <form onSubmit={applyFilters} className="space-y-4">
      <div>
        <label htmlFor="jobs-filter-keyword" className="sr-only">
          Search by keyword
        </label>
        <div className="relative">
          <input
            id="jobs-filter-keyword"
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Search by keyword"
            className="h-11 w-full border border-[#CBD5E1] bg-white pl-3.5 pr-10 text-sm text-[#071B4D] placeholder:text-[#64748B] transition-colors focus:border-[#071B4D] focus:outline-none"
          />
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
        </div>
      </div>

      <div>
        <label htmlFor="jobs-filter-state" className="mb-1 block text-xs font-semibold text-[#475569]">
          State
        </label>
        <select
          id="jobs-filter-state"
          value={stateFilter}
          onChange={(e) => {
            setStateFilter(e.target.value);
            setCityFilter("");
          }}
          className="h-11 w-full border border-[#CBD5E1] bg-white px-3 text-sm text-[#071B4D] focus:border-[#071B4D] focus:outline-none"
        >
          <option value="">All States</option>
          {stateOptions.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="jobs-filter-city" className="mb-1 block text-xs font-semibold text-[#475569]">
          City
        </label>
        <select
          id="jobs-filter-city"
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          className="h-11 w-full border border-[#CBD5E1] bg-white px-3 text-sm text-[#071B4D] focus:border-[#071B4D] focus:outline-none"
        >
          <option value="">All Cities</option>
          {cityOptions.map((ct) => (
            <option key={ct} value={ct}>
              {ct}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="jobs-filter-category" className="mb-1 block text-xs font-semibold text-[#475569]">
          Job Category
        </label>
        <select
          id="jobs-filter-category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-11 w-full border border-[#CBD5E1] bg-white px-3 text-sm text-[#071B4D] focus:border-[#071B4D] focus:outline-none"
        >
          <option value="">All Categories</option>
          {categoryOptions.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="jobs-filter-experience" className="mb-1 block text-xs font-semibold text-[#475569]">
          Experience Level
        </label>
        <select
          id="jobs-filter-experience"
          value={experienceFilter}
          onChange={(e) => setExperienceFilter(e.target.value)}
          className="h-11 w-full border border-[#CBD5E1] bg-white px-3 text-sm text-[#071B4D] focus:border-[#071B4D] focus:outline-none"
        >
          {EXPERIENCE_LEVEL_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="jobs-filter-department" className="mb-1 block text-xs font-semibold text-[#475569]">
          Business Area / Department
        </label>
        <select
          id="jobs-filter-department"
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          className="h-11 w-full border border-[#CBD5E1] bg-white px-3 text-sm text-[#071B4D] focus:border-[#071B4D] focus:outline-none"
        >
          <option value="">All Departments</option>
          {departmentOptions.map((dept) => (
            <option key={dept} value={dept}>
              {dept}
            </option>
          ))}
        </select>
      </div>

      <div className="pt-2 space-y-2.5">
        <button
          type="submit"
          className="h-11 w-full cursor-pointer bg-[#071B4D] px-5 text-xs font-bold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#F4B400] hover:text-[#071B4D]"
        >
          Search
        </button>
        <button
          type="button"
          onClick={clearFilters}
          className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 border border-[#CBD5E1] bg-white text-xs font-semibold text-[#475569] transition-colors hover:border-[#071B4D] hover:text-[#071B4D]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Clear Filters
        </button>
      </div>
    </form>
  );

  return (
    <div className="min-h-screen bg-[#F5F7FA]">
      {/* SECTION A — SHIKSHAELITE CAREERS HERO */}
      <section className="relative overflow-hidden border-b-4 border-[#F4B400] bg-[#071B4D] text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-0 h-full w-1/3 bg-gradient-to-l from-[#102B64]/60 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-24 h-64 w-64 rotate-45 border border-[#F4B400]/20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-10 top-10 h-32 w-32 rotate-12 border border-white/10"
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-6 py-12 md:px-10 md:py-16 lg:grid-cols-[1.35fr_0.65fr]">
          <div>
            <SectionEyebrow label="Verified Education Careers" variant="dark" />
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl md:text-5xl">
              {heading}
            </h1>
            <p className="mt-2.5 text-lg font-medium text-[#F4B400] md:text-xl">
              {heroSubtitle}
            </p>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-blue-100/85 md:text-base">
              {subheading}
            </p>
          </div>

          {/* ShikshaElite structured highlight card (replaces Deloitte graphic) */}
          <div className="hidden lg:block">
            <div className="border border-white/15 bg-[#051024]/85 p-6 backdrop-blur-xs">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#F4B400]">
                ShikshaElite Network
              </p>
              <div className="mt-4 grid grid-cols-2 gap-4">
                <div className="border-t border-white/15 pt-3">
                  <p className="text-2xl font-extrabold text-white tabular-nums">
                    {data ? totalCount : "—"}
                  </p>
                  <p className="mt-0.5 text-xs text-blue-100/75">Active Vacancies</p>
                </div>
                <div className="border-t border-white/15 pt-3">
                  <p className="text-2xl font-extrabold text-white tabular-nums">
                    {stateOptions.length || "—"}
                  </p>
                  <p className="mt-0.5 text-xs text-blue-100/75">States Covered</p>
                </div>
              </div>
              <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-5 text-blue-100/70">
                Direct applications to verified schools &amp; institutions. Zero candidate placement fees.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION B — TWO-COLUMN JOB SEARCH & LISTINGS */}
      <div className="mx-auto max-w-7xl px-6 py-8 md:px-10 md:py-10">
        {/* Mobile filter toggle */}
        <div className="mb-5 flex items-center justify-between gap-3 lg:hidden">
          <span className="text-sm font-bold text-[#071B4D] tabular-nums">
            {isLoading ? "Loading jobs..." : `${totalCount} ${totalCount === 1 ? "job" : "jobs"}`}
          </span>
          <Button
            type="button"
            variant="outline"
            className="gap-2 border-[#071B4D] text-[#071B4D]"
            onClick={() => setMobileFiltersOpen((v) => !v)}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Refine Your Search
          </Button>
        </div>

        {/* Collapsible mobile filter drawer */}
        {mobileFiltersOpen && (
          <div className="mb-6 border border-[#E5E7EB] bg-white shadow-sm lg:hidden">
            <div className="flex items-center justify-between bg-[#071B4D] px-5 py-3.5 text-white">
              <h2 className="text-sm font-bold tracking-wide">Refine your search</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close filters"
                className="cursor-pointer p-1 text-white/80 hover:text-[#F4B400]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5">{filterForm}</div>
          </div>
        )}

        <div className="grid items-start gap-8 lg:grid-cols-[290px_1fr]">
          {/* LEFT SIDEBAR: Refine Your Search */}
          <aside className="hidden lg:block">
            <div className="sticky top-24 border border-[#E5E7EB] bg-white shadow-xs">
              <div className="bg-[#071B4D] px-5 py-4">
                <h2 className="text-base font-bold text-white">Refine your search</h2>
              </div>
              <div className="p-5">{filterForm}</div>
            </div>
          </aside>

          {/* RIGHT COLUMN: Job Listings */}
          <div className="min-w-0">
            {/* Count + Pagination bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] bg-white px-5 py-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-bold text-[#071B4D] tabular-nums">
                  {isLoading ? "Searching jobs..." : `${totalCount} ${totalCount === 1 ? "job" : "jobs"}`}
                </span>
                {urlExperienceLevel && (
                  <span className="inline-flex items-center gap-1 border border-[#F4B400] bg-[#FFF8E1] px-2.5 py-0.5 text-xs font-semibold text-[#071B4D]">
                    {urlExperienceLevel === "entry"
                      ? "Entry Level"
                      : urlExperienceLevel === "experienced"
                        ? "Experienced"
                        : "Senior"}
                  </span>
                )}
              </div>

              {totalPages > 1 && (
                <nav
                  aria-label="Job search pagination"
                  className="flex flex-wrap items-center gap-1 text-sm"
                >
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => goToPage(page - 1)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 px-2 text-xs font-semibold text-[#071B4D] transition-colors hover:text-[#F4B400] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                  {pageNumbers.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => goToPage(num)}
                      aria-current={num === page ? "page" : undefined}
                      className={`h-8 min-w-8 cursor-pointer px-2 text-xs font-bold tabular-nums transition-colors ${
                        num === page
                          ? "bg-[#071B4D] text-white"
                          : "text-[#071B4D] hover:bg-[#F5F7FA]"
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => goToPage(page + 1)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 px-2 text-xs font-semibold text-[#071B4D] transition-colors hover:text-[#F4B400] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </nav>
              )}
            </div>

            {/* Active filter pills */}
            {hasActiveFilters && (
              <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] bg-[#F8FAFC] px-5 py-2.5 text-xs">
                <span className="font-semibold text-[#64748B]">Active filters:</span>
                {urlQ && (
                  <span className="border border-[#CBD5E1] bg-white px-2.5 py-0.5 font-medium text-[#071B4D]">
                    Keyword: {urlQ}
                  </span>
                )}
                {urlState && (
                  <span className="border border-[#CBD5E1] bg-white px-2.5 py-0.5 font-medium text-[#071B4D]">
                    State: {urlState}
                  </span>
                )}
                {urlCity && (
                  <span className="border border-[#CBD5E1] bg-white px-2.5 py-0.5 font-medium text-[#071B4D]">
                    City: {urlCity}
                  </span>
                )}
                {urlCategoryName && (
                  <span className="border border-[#CBD5E1] bg-white px-2.5 py-0.5 font-medium text-[#071B4D]">
                    Category: {urlCategoryName}
                  </span>
                )}
                {urlDepartment && (
                  <span className="border border-[#CBD5E1] bg-white px-2.5 py-0.5 font-medium text-[#071B4D]">
                    Department: {urlDepartment}
                  </span>
                )}
                <button
                  type="button"
                  onClick={clearFilters}
                  className="ml-auto cursor-pointer font-bold uppercase tracking-wider text-[#2459A6] hover:text-[#071B4D] hover:underline"
                >
                  Clear All
                </button>
              </div>
            )}

            {/* Listings body */}
            <div className="bg-white shadow-xs">
              {isError ? (
                <div className="border border-t-0 border-[#E5E7EB] p-12 text-center">
                  <p className="text-base font-bold text-red-700">
                    Unable to load job vacancies right now
                  </p>
                  <p className="mt-1.5 text-sm text-[#64748B]">
                    Please check your connection and try again.
                  </p>
                  <Button variant="outline" className="mt-5" onClick={() => refetch()}>
                    Retry Search
                  </Button>
                </div>
              ) : isLoading ? (
                <div className="divide-y divide-[#E5E7EB] border-x border-b border-[#E5E7EB]">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <div key={idx} className="space-y-3 p-6">
                      <Skeleton className="h-5 w-2/3" />
                      <Skeleton className="h-4 w-1/2" />
                      <Skeleton className="h-4 w-full" />
                    </div>
                  ))}
                </div>
              ) : data && data.results.length > 0 ? (
                <ul className="divide-y divide-[#E5E7EB] border-x border-b border-[#E5E7EB]">
                  {data.results.map((job) => {
                    const summary = job.description
                      ? job.description.replace(/\s+/g, " ").trim().slice(0, 180) +
                        (job.description.length > 180 ? "…" : "")
                      : "";
                    return (
                      <li key={job.id} className="transition-colors hover:bg-[#F8FAFC]">
                        <Link
                          to={`/jobs/${job.slug}`}
                          className="group block px-6 py-5 sm:px-7"
                        >
                          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                            <div className="min-w-0">
                              <h3 className="text-lg font-bold text-[#2459A6] transition-colors group-hover:text-[#071B4D] group-hover:underline">
                                {job.title}
                              </h3>
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#475569]">
                                <span className="inline-flex items-center gap-1 font-semibold text-[#071B4D]">
                                  <Building2 className="h-3.5 w-3.5 text-[#64748B]" />
                                  {job.organisation_name}
                                </span>
                                {job.organisation_verified && (
                                  <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                                  </span>
                                )}
                                <span className="text-[#CBD5E1]">|</span>
                                <span>{job.category_name}</span>
                                {job.subject_or_department && (
                                  <>
                                    <span className="text-[#CBD5E1]">|</span>
                                    <span>{job.subject_or_department}</span>
                                  </>
                                )}
                                <span className="text-[#CBD5E1]">|</span>
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3.5 w-3.5 text-[#64748B]" />
                                  {job.city}, {job.state}
                                </span>
                              </div>
                            </div>

                            <div className="shrink-0 text-left sm:text-right">
                              <p className="text-xs font-bold text-[#071B4D] tabular-nums">
                                {formatSalary(job.salary_min, job.salary_max, job.salary_period)}
                              </p>
                              <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#64748B] tabular-nums">
                                <Briefcase className="h-3 w-3" />
                                {job.min_experience_years}
                                {job.max_experience_years ? `–${job.max_experience_years}` : "+"} yrs
                              </p>
                            </div>
                          </div>

                          {summary && (
                            <p className="mt-2.5 line-clamp-2 text-sm leading-6 text-[#475569]">
                              {summary}
                            </p>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="border border-t-0 border-[#E5E7EB] p-12 text-center">
                  <p className="text-base font-bold text-[#071B4D]">
                    No vacancies match your current search criteria
                  </p>
                  <p className="mt-1.5 text-sm text-[#64748B]">
                    Try broadening your keyword, removing a location filter, or switching experience level.
                  </p>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-5 inline-flex h-10 cursor-pointer items-center gap-2 bg-[#071B4D] px-6 text-xs font-bold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#F4B400] hover:text-[#071B4D]"
                  >
                    Clear All Filters
                  </button>
                </div>
              )}

              {/* Bottom pagination */}
              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-4 border-x border-b border-[#E5E7EB] bg-[#F8FAFC] px-6 py-4">
                  <span className="text-xs text-[#64748B] tabular-nums">
                    Page {page} of {totalPages} ({totalCount} total jobs)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => goToPage(page - 1)}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages}
                      onClick={() => goToPage(page + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
