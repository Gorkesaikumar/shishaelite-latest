import { useEffect, useState } from "react";
import { MapPin, Plus, Search, X } from "lucide-react";
import {
  fetchCities,
  fetchCityAreas,
  type AreaItem,
  type CityItem,
  type SelectedLocationPreference,
} from "@/features/candidates/teacherRegistrationApi";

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
  maxAreasPerCity = 5,
  error,
}: CityAreaSelectorProps) {
  const [cities, setCities] = useState<CityItem[]>([]);
  const [citySearch, setCitySearch] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [otherCityInput, setOtherCityInput] = useState("");
  const [showOtherCity, setShowOtherCity] = useState(false);
  const [areasByCity, setAreasByCity] = useState<Record<string, AreaItem[]>>({});

  useEffect(() => {
    fetchCities(citySearch)
      .then(setCities)
      .catch(() => setCities([]));
  }, [citySearch]);

  useEffect(() => {
    value.forEach((loc) => {
      if (loc.city_id && !areasByCity[loc.city_id]) {
        fetchCityAreas(loc.city_id)
          .then((list) =>
            setAreasByCity((prev) => ({ ...prev, [loc.city_id!]: list }))
          )
          .catch(() =>
            setAreasByCity((prev) => ({ ...prev, [loc.city_id!]: [] }))
          );
      }
    });
  }, [value, areasByCity]);

  const atMaxCities = value.length >= maxCities;

  const addCity = (city: CityItem) => {
    if (atMaxCities) return;
    if (value.some((v) => v.city_id === city.id)) return;
    onChange([
      ...value,
      {
        key: city.id,
        city_id: city.id,
        city_name: city.name,
        other_city_name: "",
        area_ids: [],
        area_names: [],
        any_area: false,
        other_area_text: "",
      },
    ]);
    setCitySearch("");
    setShowDropdown(false);
  };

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
    setShowOtherCity(false);
  };

  const removeCity = (key: string) => {
    onChange(value.filter((v) => v.key !== key));
  };

  const toggleAnyArea = (key: string) => {
    onChange(
      value.map((v) =>
        v.key === key
          ? {
              ...v,
              any_area: !v.any_area,
              area_ids: !v.any_area ? [] : v.area_ids,
              area_names: !v.any_area ? [] : v.area_names,
            }
          : v
      )
    );
  };

  const toggleArea = (key: string, area: AreaItem) => {
    onChange(
      value.map((v) => {
        if (v.key !== key) return v;
        const exists = v.area_ids.includes(area.id);
        if (exists) {
          return {
            ...v,
            area_ids: v.area_ids.filter((id) => id !== area.id),
            area_names: v.area_names.filter((n) => n !== area.name),
          };
        }
        if (v.area_ids.length >= maxAreasPerCity) return v;
        return {
          ...v,
          any_area: false,
          area_ids: [...v.area_ids, area.id],
          area_names: [...v.area_names, area.name],
        };
      })
    );
  };

  const updateOtherArea = (key: string, text: string) => {
    onChange(
      value.map((v) => (v.key === key ? { ...v, other_area_text: text } : v))
    );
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

      {/* Searchable city input */}
      <div className="relative">
        <div className="flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 focus-within:border-[#1769AA] focus-within:ring-2 focus-within:ring-[#1769AA]/20">
          <Search className="h-4 w-4 shrink-0 text-[#697386]" />
          <input
            type="text"
            disabled={atMaxCities}
            value={citySearch}
            onFocus={() => setShowDropdown(true)}
            onChange={(e) => {
              setCitySearch(e.target.value);
              setShowDropdown(true);
            }}
            placeholder={
              atMaxCities
                ? `Maximum ${maxCities} cities selected`
                : "Search city across India (e.g. Bengaluru, Hyderabad, Pune)..."
            }
            className="h-11 w-full bg-transparent text-sm text-[#1C2430] placeholder:text-[#697386] focus:outline-none disabled:cursor-not-allowed"
          />
          {!atMaxCities && (
            <button
              type="button"
              onClick={() => setShowOtherCity((v) => !v)}
              className="shrink-0 whitespace-nowrap text-xs font-semibold text-[#1769AA] hover:underline"
            >
              + Other City
            </button>
          )}
        </div>

        {showDropdown && !atMaxCities && (
          <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg">
            {cities.length === 0 ? (
              <div className="px-4 py-3 text-xs text-[#697386]">
                No matching city found. Use &ldquo;+ Other City&rdquo; to enter manually.
              </div>
            ) : (
              cities.map((city) => {
                const alreadySelected = value.some((v) => v.city_id === city.id);
                return (
                  <button
                    key={city.id}
                    type="button"
                    disabled={alreadySelected}
                    onClick={() => addCity(city)}
                    className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition-colors ${
                      alreadySelected
                        ? "cursor-not-allowed bg-slate-50 text-slate-400"
                        : "hover:bg-[#F0F7FC] text-[#1C2430]"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-[#1769AA]" />
                      <span className="font-medium">{city.name}</span>
                      {city.state && (
                        <span className="text-xs text-[#697386]">· {city.state}</span>
                      )}
                    </span>
                    {alreadySelected ? (
                      <span className="text-xs font-medium text-emerald-700">Selected</span>
                    ) : city.areas_count ? (
                      <span className="text-xs text-[#697386]">{city.areas_count} areas</span>
                    ) : null}
                  </button>
                );
              })
            )}
            <div className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-right">
              <button
                type="button"
                onClick={() => setShowDropdown(false)}
                className="text-xs font-semibold text-[#697386] hover:text-[#1C2430]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Other city manual entry */}
      {showOtherCity && !atMaxCities && (
        <div className="flex flex-col gap-2 rounded-md border border-dashed border-[#1769AA]/50 bg-[#F0F7FC]/60 p-3 sm:flex-row">
          <input
            type="text"
            value={otherCityInput}
            onChange={(e) => setOtherCityInput(e.target.value)}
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

      {/* Selected cities & dynamic city-specific areas */}
      {value.length > 0 && (
        <div className="space-y-3">
          {value.map((loc) => {
            const areas = loc.city_id ? areasByCity[loc.city_id] ?? [] : [];
            return (
              <div
                key={loc.key}
                className="rounded-md border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[#1769AA]" />
                    <span className="text-sm font-bold text-[#10264D]">
                      {loc.city_name}
                    </span>
                    {!loc.city_id && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                        Other City
                      </span>
                    )}
                    {!loc.any_area && areas.length > 0 && (
                      <span className="text-xs text-[#697386]">
                        ({loc.area_ids.length}/{maxAreasPerCity} areas)
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCity(loc.key)}
                    aria-label={`Remove ${loc.city_name}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
                  >
                    <X className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>

                {/* Area options */}
                <div className="mt-3 space-y-2.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#1C2430]">
                    <input
                      type="checkbox"
                      checked={loc.any_area}
                      onChange={() => toggleAnyArea(loc.key)}
                      className="h-4 w-4 accent-[#1769AA]"
                    />
                    Any Area Within This City
                  </label>

                  {!loc.any_area && areas.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {areas.map((area) => {
                        const selected = loc.area_ids.includes(area.id);
                        const disabled =
                          !selected && loc.area_ids.length >= maxAreasPerCity;
                        return (
                          <button
                            key={area.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => toggleArea(loc.key, area)}
                            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                              selected
                                ? "border-[#1769AA] bg-[#1769AA] text-white"
                                : disabled
                                  ? "cursor-not-allowed border-slate-200 bg-white text-slate-300"
                                  : "border-slate-300 bg-white text-[#1C2430] hover:border-[#1769AA] hover:text-[#1769AA]"
                            }`}
                          >
                            {area.name}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {!loc.any_area && (
                    <input
                      type="text"
                      value={loc.other_area_text}
                      onChange={(e) => updateOtherArea(loc.key, e.target.value)}
                      placeholder="Other area / locality (optional manual entry)"
                      className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-xs text-[#1C2430] placeholder:text-[#697386] focus:border-[#1769AA] focus:outline-none sm:max-w-sm"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
