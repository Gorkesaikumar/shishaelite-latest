import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
  badge?: string;
  sublabel?: string;
  searchText?: string;
}

interface SearchableLocationSelectProps {
  id?: string;
  label: string;
  required?: boolean;
  value: string | null;
  selectedLabel?: string;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  loading?: boolean;
  error?: string;
  emptyText?: string;
  allowCustomValue?: boolean;
  onChange: (value: string | null, option: SelectOption | null) => void;
  onSearchChange?: (term: string) => void;
  actionButton?: React.ReactNode;
}

export function SearchableLocationSelect({
  id,
  label,
  required,
  value,
  selectedLabel,
  options,
  placeholder = "Select option...",
  disabled = false,
  loading = false,
  error,
  emptyText = "No matching locations found.",
  allowCustomValue = false,
  onChange,
  onSearchChange,
  actionButton,
}: SearchableLocationSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    if (open) {
      setHighlightedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    } else {
      setSearch("");
      onSearchChange?.("");
    }
  }, [open, onSearchChange]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const hay = `${opt.label} ${opt.badge || ""} ${opt.sublabel || ""} ${opt.searchText || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [options, search]);

  const currentDisplay = useMemo(() => {
    if (!value) return selectedLabel || "";
    const match = options.find((o) => o.value === value);
    return match ? match.label : selectedLabel || "";
  }, [options, value, selectedLabel]);

  const handleSelect = (opt: SelectOption) => {
    onChange(opt.value, opt);
    setOpen(false);
  };

  const handleUseCustom = () => {
    const trimmed = search.trim();
    if (!trimmed) return;
    onChange(null, { value: "", label: trimmed });
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIdx((prev) => Math.min(prev + 1, Math.max(filtered.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[highlightedIdx]) {
        handleSelect(filtered[highlightedIdx]);
      } else if (allowCustomValue && search.trim()) {
        handleUseCustom();
      }
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="mb-1 flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-semibold text-slate-700">
          {label} {required && <span className="text-rose-600">*</span>}
        </label>
        {actionButton}
      </div>

      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className={`flex h-9 w-full cursor-pointer items-center justify-between rounded-sm border px-2.5 text-left text-xs transition-colors focus:outline-none focus:ring-2 focus:ring-[#102B50]/25 ${
          disabled
            ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400"
            : error
              ? "border-rose-500 bg-white text-slate-900"
              : open
                ? "border-[#102B50] bg-white text-slate-900 ring-2 ring-[#102B50]/20"
                : "border-slate-300 bg-white text-slate-900 hover:border-[#102B50]"
        }`}
      >
        <span className={`truncate ${currentDisplay ? "text-slate-900" : "text-slate-400"}`}>
          {loading ? "Loading..." : currentDisplay || placeholder}
        </span>
        <span className="ml-1.5 flex shrink-0 items-center gap-1">
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#102B50]" />}
          {!disabled && (value || selectedLabel) && !loading && (
            <span
              role="button"
              tabIndex={-1}
              aria-label={`Clear ${label}`}
              onClick={(e) => {
                e.stopPropagation();
                onChange(null, null);
              }}
              className="rounded-sm p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3 w-3" />
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-400 transition-transform ${open ? "rotate-180 text-[#102B50]" : ""}`}
          />
        </span>
      </button>

      {open && !disabled && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-40 mt-1 overflow-hidden rounded-sm border border-[#CBD5E1] bg-white shadow-xl"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-2.5 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setHighlightedIdx(0);
                onSearchChange?.(e.target.value);
              }}
              onKeyDown={handleKeyDown}
              placeholder={`Search ${label.toLowerCase()}...`}
              className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearch("");
                  onSearchChange?.("");
                  inputRef.current?.focus();
                }}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="max-h-56 overflow-y-auto py-1">
            {loading ? (
              <div className="flex items-center justify-center gap-2 px-3 py-4 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#102B50]" />
                Loading options...
              </div>
            ) : filtered.length > 0 ? (
              filtered.map((opt, idx) => {
                const isSelected = value === opt.value;
                const isHighlighted = idx === highlightedIdx;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onClick={() => handleSelect(opt)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? "bg-[#EFF4FA] font-semibold text-[#102B50]"
                        : isHighlighted
                          ? "bg-slate-100 text-slate-900"
                          : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate">{opt.label}</span>
                        {opt.badge && (
                          <span
                            className={`shrink-0 rounded-sm px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                              opt.badge === "UT"
                                ? "bg-amber-50 text-amber-800 border border-amber-200"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      {opt.sublabel && (
                        <p className="truncate text-[10px] text-slate-400">{opt.sublabel}</p>
                      )}
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#102B50]" />}
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-3 text-center text-xs text-slate-500">{emptyText}</div>
            )}

            {allowCustomValue && search.trim() && (
              <button
                type="button"
                onClick={handleUseCustom}
                className="flex w-full cursor-pointer items-center justify-between border-t border-slate-100 bg-[#FCF9F0] px-3 py-2 text-left text-xs font-semibold text-[#102B50] hover:bg-[#F5EEDB]"
              >
                <span className="truncate">Use custom locality: &ldquo;{search.trim()}&rdquo;</span>
              </button>
            )}
          </div>
        </div>
      )}

      {error && <p className="mt-1 text-[11px] font-medium text-rose-600">{error}</p>}
    </div>
  );
}
