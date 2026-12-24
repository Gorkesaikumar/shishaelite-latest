import React from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utilities/cn";

export function ContentContainer({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mx-auto max-w-7xl px-6 md:px-10", className)}>
      {children}
    </div>
  );
}

export function SectionEyebrow({
  label,
  variant = "light",
  centered = false,
  className,
}: {
  label: string;
  variant?: "light" | "dark";
  centered?: boolean;
  className?: string;
}) {
  if (centered) {
    return (
      <p
        className={cn(
          "text-xs font-bold uppercase tracking-[0.25em] text-[#F4B400]",
          className
        )}
      >
        {label}
      </p>
    );
  }

  return (
    <div className={cn("flex items-center gap-4", className)}>
      <span className="h-[3px] w-14 shrink-0 bg-[#F4B400]" />
      <span
        className={cn(
          "text-xs font-bold uppercase tracking-[0.2em]",
          variant === "dark" ? "text-[#F4B400]" : "text-[#071B4D]"
        )}
      >
        {label}
      </span>
    </div>
  );
}

export function SectionHeading({
  title,
  highlight,
  highlightBlock = false,
  variant = "light",
  className,
}: {
  title: string;
  highlight?: string;
  highlightBlock?: boolean;
  variant?: "light" | "dark";
  className?: string;
}) {
  return (
    <h2
      className={cn(
        "text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl md:text-5xl",
        variant === "dark" ? "text-white" : "text-[#071B4D]",
        className
      )}
    >
      {title}{" "}
      {highlight && (
        <span className={cn("text-[#F4B400]", highlightBlock && "block")}>
          {highlight}
        </span>
      )}
    </h2>
  );
}

export function PageHero({
  eyebrow,
  title,
  highlight,
  description,
  theme = "navy",
  children,
}: {
  eyebrow: string;
  title: string;
  highlight?: string;
  description: string;
  theme?: "navy" | "black";
  children?: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "relative overflow-hidden px-6 py-16 text-white md:px-10 md:py-24",
        theme === "black" ? "bg-black" : "bg-[#071B4D]"
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full border border-[#F4B400]/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-20 h-[380px] w-[380px] rounded-full border border-[#F4B400]/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 -left-20 h-[460px] w-[460px] rounded-full bg-[#F4B400]/5 blur-3xl"
      />

      <ContentContainer className="relative">
        <div className="max-w-4xl">
          <SectionEyebrow label={eyebrow} variant="dark" />
          <h1 className="mt-6 text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-5xl md:text-6xl">
            {title}
            {highlight && (
              <span className="block text-[#F4B400]">{highlight}</span>
            )}
          </h1>
          <p className="mt-6 max-w-3xl text-base leading-7 text-blue-100/90 md:text-lg md:leading-8">
            {description}
          </p>
          {children && <div className="mt-8">{children}</div>}
        </div>
      </ContentContainer>
    </section>
  );
}

export function PrimaryButton({
  to,
  children,
  variant = "navy",
  className,
  onClick,
  type = "button",
  disabled,
}: {
  to?: string;
  children: React.ReactNode;
  variant?: "navy" | "gold";
  className?: string;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
}) {
  const baseClass = cn(
    "inline-flex items-center justify-center gap-2.5 px-7 py-3.5 text-xs font-bold uppercase tracking-[0.15em] transition cursor-pointer disabled:pointer-events-none disabled:opacity-50",
    variant === "gold"
      ? "bg-[#F4B400] text-[#071B4D] hover:bg-white"
      : "bg-[#071B4D] text-white hover:bg-[#F4B400] hover:text-[#071B4D]",
    className
  );

  if (to) {
    return (
      <Link to={to} className={baseClass}>
        {children}
      </Link>
    );
  }

  return (
    <button type={type} onClick={onClick} disabled={disabled} className={baseClass}>
      {children}
    </button>
  );
}

export function SecondaryButton({
  to,
  children,
  variant = "navy",
  className,
  onClick,
}: {
  to?: string;
  children: React.ReactNode;
  variant?: "navy" | "light";
  className?: string;
  onClick?: () => void;
}) {
  const baseClass = cn(
    "inline-flex items-center justify-center gap-2.5 border-2 px-7 py-3.5 text-xs font-bold uppercase tracking-[0.15em] transition cursor-pointer",
    variant === "light"
      ? "border-white/30 text-white hover:border-[#F4B400] hover:text-[#F4B400]"
      : "border-[#071B4D] text-[#071B4D] hover:bg-[#071B4D] hover:text-white",
    className
  );

  if (to) {
    return (
      <Link to={to} className={baseClass}>
        {children}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={baseClass}>
      {children}
    </button>
  );
}

export function ServiceCard({
  number,
  title,
  description,
  to,
  ctaLabel = "Explore in Detail",
}: {
  number: string;
  title: string;
  description: string;
  to: string;
  ctaLabel?: string;
}) {
  return (
    <Link
      to={to}
      className="group flex h-full flex-col justify-between border-t-4 border-transparent bg-[#051024] p-8 transition-all duration-300 hover:-translate-y-1 hover:border-[#F4B400] hover:shadow-2xl md:p-12"
    >
      <div>
        <div className="mb-8 flex items-center justify-between">
          <span className="text-sm font-bold tracking-[0.2em] text-gray-500 transition-colors group-hover:text-white">
            {number}
          </span>
          <span className="-translate-x-2 text-2xl text-[#F4B400] opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100">
            →
          </span>
        </div>

        <h3 className="mb-4 text-2xl font-bold tracking-tight text-white md:text-3xl">
          {title}
        </h3>

        <p className="font-light leading-relaxed text-gray-400">{description}</p>
      </div>

      <div className="mt-10 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-gray-500 transition-colors group-hover:text-[#F4B400]">
        {ctaLabel}
        <span className="transition-transform duration-300 group-hover:translate-x-2">
          →
        </span>
      </div>
    </Link>
  );
}

export function FeatureCard({
  number,
  title,
  description,
  theme = "light",
  meta,
}: {
  number: string;
  title: string;
  description: string;
  theme?: "light" | "navy";
  meta?: string;
}) {
  return (
    <article
      className={cn(
        "group p-8 transition-colors duration-300 md:p-10",
        theme === "navy"
          ? "bg-[#071B4D] text-white hover:bg-[#102B64]"
          : "bg-white hover:bg-[#071B4D]"
      )}
    >
      <span className="text-xs font-bold tracking-[0.2em] text-[#F4B400]">
        {number}
      </span>

      <h3
        className={cn(
          "mt-7 text-xl font-bold transition-colors md:text-2xl",
          theme === "navy"
            ? "text-white"
            : "text-[#071B4D] group-hover:text-white"
        )}
      >
        {title}
      </h3>

      <p
        className={cn(
          "mt-4 text-sm leading-7 transition-colors",
          theme === "navy"
            ? "text-blue-100/75"
            : "text-gray-600 group-hover:text-gray-300"
        )}
      >
        {description}
      </p>

      {meta && (
        <p
          className={cn(
            "mt-4 text-xs font-semibold uppercase tracking-wider transition-colors",
            theme === "navy"
              ? "text-[#F4B400]"
              : "text-[#071B4D]/70 group-hover:text-[#F4B400]"
          )}
        >
          {meta}
        </p>
      )}
    </article>
  );
}

export function FeatureGrid({
  children,
  columns = 3,
  theme = "light",
  className,
}: {
  children: React.ReactNode;
  columns?: 2 | 3;
  theme?: "light" | "navy";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid gap-px overflow-hidden border",
        theme === "navy"
          ? "border-white/10 bg-white/10"
          : "border-gray-200 bg-gray-200",
        columns === 2 ? "sm:grid-cols-2" : "md:grid-cols-2 xl:grid-cols-3",
        className
      )}
    >
      {children}
    </div>
  );
}

export function CTASection({
  eyebrow,
  title,
  highlight,
  description,
  primaryAction,
  secondaryAction,
}: {
  eyebrow: string;
  title: string;
  highlight: string;
  description: string;
  primaryAction: { label: string; to: string };
  secondaryAction?: { label: string; to: string };
}) {
  return (
    <section className="bg-white px-6 py-20 md:px-10 md:py-24">
      <div className="mx-auto max-w-5xl text-center">
        <SectionEyebrow label={eyebrow} centered />

        <h2 className="mt-5 text-3xl font-extrabold leading-tight text-[#071B4D] sm:text-4xl md:text-5xl">
          {title}
          <span className="block text-[#F4B400]">{highlight}</span>
        </h2>

        <p className="mx-auto mt-6 max-w-2xl text-base leading-8 text-gray-600 md:text-lg">
          {description}
        </p>

        <div className="mt-9 flex flex-wrap justify-center gap-4">
          <PrimaryButton to={primaryAction.to}>
            {primaryAction.label} →
          </PrimaryButton>
          {secondaryAction && (
            <SecondaryButton to={secondaryAction.to}>
              {secondaryAction.label} →
            </SecondaryButton>
          )}
        </div>
      </div>
    </section>
  );
}
