import { Link } from "react-router-dom";
import {
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  GraduationCap,
  MapPin,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatSalary } from "@/lib/utilities/cn";
import type { Job } from "@/types";

export function JobCard({ job }: { job: Job }) {
  const trackLabel =
    job.track === "TEACHING"
      ? "Teaching"
      : job.track === "NON_TEACHING"
        ? "Non-Teaching"
        : "Leadership";

  return (
    <Card className="transition-colors hover:border-[#2459A6]/40">
      <CardContent className="p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="blue">{trackLabel}</Badge>
              <Badge variant="secondary">{job.category_name}</Badge>
              {job.subject_or_department && (
                <Badge variant="secondary">{job.subject_or_department}</Badge>
              )}
              {job.is_featured && <Badge variant="gold">Featured</Badge>}
            </div>

            <Link
              to={`/jobs/${job.slug}`}
              className="block text-lg font-semibold text-[#102B50] hover:text-[#2459A6]"
            >
              {job.title}
            </Link>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#102B50]">
                <Building2 className="h-4 w-4 text-slate-500" strokeWidth={1.5} />
                {job.organisation_name}
              </span>
              {job.organisation_verified && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Verified Employer
                </span>
              )}
              {job.institution_type && (
                <span className="text-xs text-slate-500">• {job.institution_type}</span>
              )}
            </div>
          </div>

          <div className="shrink-0 text-left sm:text-right">
            <p className="text-sm font-semibold text-[#102B50] tabular-nums">
              {formatSalary(job.salary_min, job.salary_max, job.salary_period)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {job.employment_type.replace("_", "-")} • {job.work_mode.replace("_", "-")}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.5} />
            {job.formatted_location || `${job.city}, ${job.state}`}
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Briefcase className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.5} />
            {job.min_experience_years}
            {job.max_experience_years ? `-${job.max_experience_years}` : "+"} yrs exp
          </span>
          {job.qualification_required && (
            <span className="inline-flex items-center gap-1.5">
              <GraduationCap className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.5} />
              {job.qualification_required}
            </span>
          )}
          {job.closing_date && (
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.5} />
              Apply by {job.closing_date}
            </span>
          )}
          <div className="ml-auto flex items-center gap-2">
            <Link to={`/jobs/${job.slug}`}>
              <Button variant="primary" size="sm">
                View Details & Apply
              </Button>
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
