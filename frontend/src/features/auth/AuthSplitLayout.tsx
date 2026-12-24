import React from "react";
import { Link } from "react-router-dom";

export interface AuthFeatureItem {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  title: string;
  description?: string;
}

interface AuthSplitLayoutProps {
  brandEyebrow: string;
  brandTitle: React.ReactNode;
  brandDescription: string;
  features: AuthFeatureItem[];
  supportPrompt: string;
  formEyebrow: string;
  formTitle: string;
  formDescription: string;
  children: React.ReactNode;
  footerLinks?: React.ReactNode;
}

export function AuthSplitLayout({
  brandEyebrow,
  brandTitle,
  brandDescription,
  features,
  supportPrompt,
  formEyebrow,
  formTitle,
  formDescription,
  children,
  footerLinks,
}: AuthSplitLayoutProps) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left Brand Panel */}
      <div className="flex flex-col justify-between bg-[#102B50] p-8 text-white sm:p-12 lg:p-16">
        <div>
          <Link to="/" className="inline-block text-2xl font-extrabold tracking-tight text-white">
            Shiksha<span className="text-[#F5B400]">Elite</span>
          </Link>
          <div className="mt-4 h-[3px] w-12 bg-[#C7A35A]" />
        </div>

        <div className="my-10 max-w-md lg:my-12">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#C7A35A]">
            {brandEyebrow}
          </p>
          <h1 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            {brandTitle}
          </h1>
          <p className="mt-4 text-sm leading-7 text-blue-100/80">{brandDescription}</p>

          <div className="mt-8 space-y-4 border-t border-white/10 pt-6 text-xs text-blue-100/85">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="flex items-start gap-3">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#F5B400]" strokeWidth={1.75} />
                  <div>
                    <p className="font-semibold text-white">{feat.title}</p>
                    {feat.description && (
                      <p className="mt-0.5 text-blue-100/70">{feat.description}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="text-xs text-blue-200/60">
          {supportPrompt}{" "}
          <Link to="/contact" className="text-[#F5B400] underline">
            Contact Support
          </Link>
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex items-center justify-center bg-[#F3F6FA] p-6 sm:p-12">
        <div className="w-full max-w-[440px] border border-[#E5E9F0] border-t-4 border-t-[#C7A35A] bg-white p-8 shadow-xs sm:p-10">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#C7A35A]">
            {formEyebrow}
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#102B50]">
            {formTitle}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{formDescription}</p>

          {children}

          {footerLinks && (
            <div className="mt-6 space-y-2 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
              {footerLinks}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
