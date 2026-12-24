import { Link } from "react-router-dom";
import type { MegaMenuConfig } from "./megaMenuData";

interface MegaMenuPanelProps {
  config: MegaMenuConfig;
  activeCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
  onNavigate: () => void;
}

export function MegaMenuPanel({
  config,
  activeCategoryId,
  onSelectCategory,
  onNavigate,
}: MegaMenuPanelProps) {
  const activeCategory =
    config.categories.find((cat) => cat.id === activeCategoryId) ?? config.categories[0];

  const featured = activeCategory.featured ?? config.featured;
  const isWhoWeAre = config.id === "who-we-are";

  return (
    <div
      id={`${config.id}-mega-menu`}
      role="region"
      aria-label={config.ariaLabel}
      className="fixed left-0 right-0 top-[92px] z-[9998] hidden w-full border-t border-white/10 bg-[#050505] text-white shadow-2xl transition-opacity duration-200 lg:block"
    >
      <div className="mx-auto grid min-h-[430px] w-full max-w-[1500px] grid-cols-[240px_1fr_1.35fr] xl:grid-cols-[290px_1fr_1.5fr]">
        {/* Column 1 — Categories */}
        <div
          role="tablist"
          aria-orientation="vertical"
          aria-label={`${config.triggerLabel} categories`}
          className="border-r border-white/10 py-8"
        >
          {config.categories.map((category) => {
            const isSelected = category.id === activeCategory.id;
            return (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`${config.id}-panel-${category.id}`}
                onMouseEnter={() => onSelectCategory(category.id)}
                onFocus={() => onSelectCategory(category.id)}
                onClick={() => onSelectCategory(category.id)}
                className={`flex w-full cursor-pointer items-center justify-between border-l-4 px-6 py-5 text-left text-sm font-bold uppercase tracking-widest transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F4B400] xl:px-8 ${
                  isSelected
                    ? "border-[#F4B400] bg-[#071B4D] text-[#F4B400]"
                    : "border-transparent text-[#99A1AF] hover:bg-white/[0.03] hover:text-white"
                }`}
              >
                <span>{category.label}</span>
                <span
                  aria-hidden="true"
                  className={`text-base leading-none transition-transform duration-150 ${
                    isSelected ? "translate-x-0 text-[#F4B400]" : "text-[#99A1AF]"
                  }`}
                >
                  →
                </span>
              </button>
            );
          })}
        </div>

        {/* Column 2 — Services */}
        <div
          id={`${config.id}-panel-${activeCategory.id}`}
          role="tabpanel"
          aria-label={`${activeCategory.label} links`}
          className="border-r border-white/10 px-8 py-12 xl:px-12"
        >
          <ul className={isWhoWeAre ? "space-y-8" : "space-y-7"}>
            {activeCategory.services.map((service) => (
              <li key={`${activeCategory.id}-${service.label}`}>
                <Link
                  to={service.to}
                  onClick={onNavigate}
                  className="inline-block text-[17px] font-light tracking-normal text-[#D1D5DC] transition-colors duration-150 hover:text-[#F4B400] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] focus-visible:ring-offset-4 focus-visible:ring-offset-[#050505] xl:text-lg"
                >
                  {service.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* Column 3 — Featured Service */}
        <div
          key={`${config.id}-${activeCategory.id}-featured`}
          className="px-10 py-12 transition-opacity duration-200 xl:px-14"
        >
          <p className="text-[11px] font-bold uppercase tracking-[4px] text-[#F4B400]">
            {featured.eyebrow}
          </p>

          <div aria-hidden="true" className="mt-7 h-[2px] w-12 bg-[#F4B400]" />

          <h2 className="mt-8 text-[36px] font-light leading-[1.08] tracking-tight text-white xl:text-[44px]">
            {featured.headingLine1}
            <span className="block text-[#F4B400]">{featured.headingHighlight}</span>
          </h2>

          <div aria-hidden="true" className="mt-8 h-[2px] w-14 bg-[#F4B400]" />

          <p className="mt-7 max-w-[420px] text-base leading-7 text-[#99A1AF] xl:text-lg xl:leading-8">
            {featured.description}
          </p>

          <Link
            to={featured.ctaTo}
            onClick={onNavigate}
            className="mt-9 inline-flex items-center gap-3 text-base font-semibold text-[#F4B400] transition-all duration-200 hover:gap-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] focus-visible:ring-offset-4 focus-visible:ring-offset-[#050505]"
          >
            <span>{featured.ctaLabel}</span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
