import { useState } from "react";
import { MapPin, Plus, X } from "lucide-react";
import type { SelectedLocationPreference } from "@/features/candidates/teacherRegistrationApi";

interface CityAreaSelectorProps {
  value: SelectedLocationPreference[];
  onChange: (next: SelectedLocationPreference[]) => void;
  maxCities?: number;
  maxAreasPerCity?: number;
  error?: string;
}

export function CityAreaSelector({
  value,
  onChange,
  maxCities = 5,
  error,
}: CityAreaSelectorProps) {
  const [otherCityInput, setOtherCityInput] = useState("");

  const atMaxCities = value.length >= maxCities;

  const addOtherCity = () => {
    const trimmed = otherCityInput.trim();
    if (!trimmed || atMaxCities) return;
    if (value.some((v) => v.city_name.toLowerCase() === trimmed.toLowerCase())) return;
    onChange([
      ...value,
      {
        key: `other-${trimmed.toLowerCase()}-${Date.now()}`,
        city_id: null,
        city_name: trimmed,
        other_city_name: trimmed,
        area_ids: [],
        area_names: [],
        any_area: true,
        other_area_text: "",
      },
    ]);
    setOtherCityInput("");
  };

  const removeCity = (key: string) => {
    onChange(value.filter((v) => v.key !== key));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-sm font-semibold text-[#1C2430]">
          Preferred Job Locations <span className="text-red-600">*</span>
        </label>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            value.length >= maxCities
              ? "bg-amber-100 text-amber-800"
              : "bg-slate-100 text-[#697386]"
          }`}
        >
          {value.length}/{maxCities} cities selected
        </span>
      </div>

      {/* Manual city entry (permanently visible) */}
      {!atMaxCities && (
        <div className="flex flex-col gap-2 rounded-md border border-dashed border-[#1769AA]/50 bg-[#F0F7FC]/60 p-3 sm:flex-row">
          <input
            type="text"
            value={otherCityInput}
            onChange={(e) => setOtherCityInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addOtherCity();
              }
            }}
            placeholder="Enter city name manually"
            className="h-10 flex-1 rounded-md border border-slate-300 bg-white px-3 text-sm focus:border-[#1769AA] focus:outline-none"
          />
          <button
            type="button"
            onClick={addOtherCity}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-[#1769AA] px-4 text-sm font-semibold text-white hover:bg-[#12568c]"
          >
            <Plus className="h-4 w-4" />
            Add City
          </button>
        </div>
      )}

      {/* Selected cities */}
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map((loc) => (
            <div
              key={loc.key}
              className="inline-flex items-center gap-2 rounded-full border border-[#1769AA]/30 bg-[#F0F7FC] px-3.5 py-1.5 text-sm"
            >
              <MapPin className="h-3.5 w-3.5 text-[#1769AA]" />
              <span className="font-medium text-[#10264D]">{loc.city_name}</span>
              <button
                type="button"
                onClick={() => removeCity(loc.key)}
                aria-label={`Remove ${loc.city_name}`}
                className="inline-flex items-center text-[#697386] hover:text-red-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
