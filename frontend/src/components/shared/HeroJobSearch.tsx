import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Briefcase, ChevronDown, Loader2, MapPin, Search, X } from "lucide-react";
import { apiClient } from "@/lib/api/client";

const CATEGORY_OPTIONS = [
  { value: "", label: "All Categories" },
  { value: "teaching", label: "Teaching Jobs" },
  { value: "non_teaching", label: "Non-Teaching Jobs" },
  { value: "leadership", label: "Leadership Jobs" },
  { value: "administrative", label: "Administrative Jobs" },
  { value: "school_management", label: "School Management" },
  { value: "academic_research", label: "Academic & Research" },
];

const EMPLOYMENT_OPTIONS = [
  { value: "", label: "All Types" },
  { value: "FULL_TIME", label: "Full Time" },
  { value: "PART_TIME", label: "Part Time" },
  { value: "CONTRACT", label: "Contract" },
  { value: "TEMPORARY", label: "Temporary" },
  { value: "INTERNSHIP", label: "Internship" },
];

const QUICK_LINKS = [
  { label: "Teaching Jobs", params: { category: "teaching" } },
  { label: "Non-Teaching Jobs", params: { category: "non_teaching" } },
  { label: "Leadership Jobs", params: { category: "leadership" } },
  { label: "Remote Opportunities", params: { location: "Remote" } },
];

export function HeroJobSearch() {
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const [employmentType, setEmploymentType] = useState("");

  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = keyword.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSuggestionsOpen(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const res = await apiClient.get<{ suggestions: string[] }>("/jobs/suggestions/", {
          params: { q: trimmed },
          signal: controller.signal,
        });
        const items = res.data?.suggestions || [];
        setSuggestions(items);
        setSuggestionsOpen(items.length > 0);
      } catch {
        if (!controller.signal.aborted) {
          setSuggestions([]);
          setSuggestionsOpen(false);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingSuggestions(false);
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [keyword]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setSuggestionsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const hasFilters = Boolean(keyword.trim() || category || location.trim() || employmentType);

  const navigateToJobs = (overrides?: { category?: string; location?: string }) => {
    setSuggestionsOpen(false);
    const params = new URLSearchParams();
    const nextCategory = overrides?.category ?? category;
    const nextLocation = overrides?.location ?? location.trim();

    if (keyword.trim()) params.set("q", keyword.trim());
    if (nextCategory) params.set("category", nextCategory);
    if (nextLocation) params.set("location", nextLocation);
    if (employmentType) params.set("employment_type", employmentType);

    const qs = params.toString();
    navigate(qs ? `/jobs?${qs}` : "/jobs");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateToJobs();
  };

  const handleClear = () => {
    setKeyword("");
    setCategory("");
    setLocation("");
    setEmploymentType("");
    setSuggestions([]);
    setSuggestionsOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className="se-hero-fade-4 mx-auto mt-10 w-full max-w-[1140px] border-t border-white/10 pt-8 text-left"
    >
      {/* Centered Introduction */}
      <div className="mx-auto max-w-[850px] text-center">
        <h2 className="text-[clamp(1.625rem,2.6vw,2.5rem)] font-bold leading-[1.15] tracking-[-0.02em] text-white md:whitespace-nowrap">
          Find your next opportunity.
        </h2>
        <p className="mx-auto mt-2.5 max-w-[850px] text-[15px] font-normal leading-relaxed text-[#A7AFBD] sm:text-[17px] md:text-[18px]">
          Discover verified teaching, non-teaching and leadership opportunities across India.
        </p>
      </div>

      {/* Dark Search Form */}
      <form
        onSubmit={handleSubmit}
        className="mt-7 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-[1.45fr_1fr_1.15fr_0.95fr_auto]"
        role="search"
        aria-label="Search verified education jobs"
      >
        {/* Field 1: Job Keyword */}
        <div className="relative">
          <label
            htmlFor="hero-job-keyword"
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9AA6B8]"
          >
            Job Keyword
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA6B8]"
              strokeWidth={1.75}
            />
            <input
              id="hero-job-keyword"
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onFocus={() => {
                if (suggestions.length > 0) setSuggestionsOpen(true);
              }}
              placeholder="Job title, subject, skill or keyword"
              autoComplete="off"
              className="h-12 w-full border border-[#34445D] bg-[#101A2D] pl-10 pr-8 text-sm text-white placeholder:text-[#9AA6B8] transition-colors focus:border-[#F5B400] focus:outline-none"
            />
            {loadingSuggestions && (
              <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#F5B400]" />
            )}
          </div>

          {suggestionsOpen && suggestions.length > 0 && (
            <ul
              role="listbox"
              aria-label="Job keyword suggestions"
              className="absolute left-0 right-0 top-full z-40 mt-1 max-h-56 overflow-auto border border-[#34445D] bg-[#0B1F50] shadow-xl"
            >
              {suggestions.map((item) => (
                <li key={item}>
                  <button
                    type="button"
                    onClick={() => {
                      setKeyword(item);
                      setSuggestionsOpen(false);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-white transition-colors hover:bg-[#101A2D] hover:text-[#F5B400]"
                  >
                    <Search className="h-3.5 w-3.5 shrink-0 text-[#F5B400]" strokeWidth={1.75} />
                    <span className="truncate">{item}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Field 2: Job Category */}
        <div>
          <label
            htmlFor="hero-job-category"
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9AA6B8]"
          >
            Job Category
          </label>
          <div className="relative">
            <select
              id="hero-job-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-12 w-full appearance-none border border-[#34445D] bg-[#101A2D] pl-3.5 pr-9 text-sm text-white transition-colors focus:border-[#F5B400] focus:outline-none"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#0B1F50] text-white">
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA6B8]"
              strokeWidth={1.75}
            />
          </div>
        </div>

        {/* Field 3: Location */}
        <div>
          <label
            htmlFor="hero-job-location"
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9AA6B8]"
          >
            Location
          </label>
          <div className="relative">
            <MapPin
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA6B8]"
              strokeWidth={1.75}
            />
            <input
              id="hero-job-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Enter city, state or location"
              className="h-12 w-full border border-[#34445D] bg-[#101A2D] pl-10 pr-3.5 text-sm text-white placeholder:text-[#9AA6B8] transition-colors focus:border-[#F5B400] focus:outline-none"
            />
          </div>
        </div>

        {/* Field 4: Employment Type */}
        <div>
          <label
            htmlFor="hero-employment-type"
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9AA6B8]"
          >
            Employment Type
          </label>
          <div className="relative">
            <Briefcase
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA6B8]"
              strokeWidth={1.75}
            />
            <select
              id="hero-employment-type"
              value={employmentType}
              onChange={(e) => setEmploymentType(e.target.value)}
              className="h-12 w-full appearance-none border border-[#34445D] bg-[#101A2D] pl-10 pr-9 text-sm text-white transition-colors focus:border-[#F5B400] focus:outline-none"
            >
              {EMPLOYMENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#0B1F50] text-white">
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA6B8]"
              strokeWidth={1.75}
            />
          </div>
        </div>

        {/* Search Button */}
        <div className="flex items-end md:col-span-2 lg:col-span-1">
          <button
            type="submit"
            className="h-12 w-full cursor-pointer whitespace-nowrap bg-[#F5B400] px-7 text-xs font-bold uppercase tracking-[0.15em] text-[#061329] transition-colors hover:bg-[#FFCA28] lg:w-auto"
          >
            SEARCH JOBS →
          </button>
        </div>
      </form>

      {/* Subtle Quick-Search Links */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-[#9AA6B8]">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A8798]">
            Quick Search:
          </span>
          {QUICK_LINKS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                if (item.params.category) setCategory(item.params.category);
                if (item.params.location) setLocation(item.params.location);
                navigateToJobs(item.params);
              }}
              className="cursor-pointer transition-colors hover:text-[#F5B400]"
            >
              {item.label}
            </button>
          ))}
        </div>

        {hasFilters && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#9AA6B8] transition-colors hover:text-[#F5B400]"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            Clear Filters
          </button>
        )}
      </div>
    </div>
  );
}
