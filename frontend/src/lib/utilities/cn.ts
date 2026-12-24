import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatSalary(
  min?: number | null,
  max?: number | null,
  period: "MONTHLY" | "ANNUAL" = "MONTHLY"
): string {
  if (!min && !max) return "Competitive / Disclosed on interview";
  const fmt = (val: number) => {
    if (period === "ANNUAL") {
      return `₹${(val / 100000).toFixed(1).replace(/\.0$/, "")}L`;
    }
    return `₹${val.toLocaleString("en-IN")}`;
  };
  const suffix = period === "ANNUAL" ? " LPA" : " / month";
  if (min && max) return `${fmt(min)} - ${fmt(max)}${suffix}`;
  if (min) return `From ${fmt(min)}${suffix}`;
  return `Up to ${fmt(max!)}${suffix}`;
}
