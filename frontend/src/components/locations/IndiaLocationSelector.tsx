import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  fetchAreas,
  fetchCities,
  fetchCountries,
  fetchDistricts,
  fetchStates,
  formatLocationSummary,
  type SelectedIndiaLocation,
} from "@/features/locations/locationsApi";
import { AddLocationModal, type AddLocationEntityType } from "./AddLocationModal";
import { SearchableLocationSelect, type SelectOption } from "./SearchableLocationSelect";

interface IndiaLocationSelectorProps {
  value: SelectedIndiaLocation;
  onChange: (next: SelectedIndiaLocation) => void;
  canManageDirect?: boolean;
  pinCodeError?: string;
  onPinCodeErrorChange?: (err: string) => void;
}

const PIN_RE = /^\d{6}$/;

export function IndiaLocationSelector({
  value,
  onChange,
  canManageDirect = true,
  pinCodeError,
  onPinCodeErrorChange,
}: IndiaLocationSelectorProps) {
  const queryClient = useQueryClient();
  const [modalEntity, setModalEntity] = useState<AddLocationEntityType | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [citySearch, setCitySearch] = useState("");
  const [areaSearch, setAreaSearch] = useState("");

  // Countries
  const { data: countries = [], isLoading: countriesLoading } = useQuery({
    queryKey: ["locations", "countries"],
    queryFn: () => fetchCountries(),
    staleTime: 1000 * 60 * 30,
  });

  // Default country to India once loaded
  useEffect(() => {
    if (!value.country_id && countries.length > 0) {
      const india = countries.find((c) => c.iso_code === "IN") || countries[0];
      if (india) {
        onChange({ ...value, country_id: india.id, country_name: india.name });
      }
    }
  }, [countries, value, onChange]);

  // States & UTs
  const { data: states = [], isLoading: statesLoading } = useQuery({
    queryKey: ["locations", "states", value.country_id],
    queryFn: () => fetchStates(value.country_id),
    enabled: Boolean(value.country_id || countries.length === 0),
    staleTime: 1000 * 60 * 15,
  });

  // Districts for selected State/UT
  const { data: districts = [], isLoading: districtsLoading } = useQuery({
    queryKey: ["locations", "districts", value.state_id],
    queryFn: () => fetchDistricts(value.state_id!),
    enabled: Boolean(value.state_id),
    staleTime: 1000 * 60 * 5,
  });

  // Cities/Towns for selected District (server-side searchable)
  const { data: cities = [], isLoading: citiesLoading } = useQuery({
    queryKey: ["locations", "cities", value.district_id, citySearch],
    queryFn: () => fetchCities(value.district_id!, citySearch),
    enabled: Boolean(value.district_id),
    staleTime: 1000 * 60 * 2,
  });

  // Areas/Localities for selected City/Town (server-side searchable)
  const { data: areas = [], isLoading: areasLoading } = useQuery({
    queryKey: ["locations", "areas", value.city_id, areaSearch],
    queryFn: () => fetchAreas(value.city_id!, areaSearch),
    enabled: Boolean(value.city_id),
    staleTime: 1000 * 60 * 2,
  });

  const countryOptions: SelectOption[] = useMemo(
    () => countries.map((c) => ({ value: c.id, label: c.name })),
    [countries]
  );

  const stateOptions: SelectOption[] = useMemo(
    () =>
      states.map((s) => ({
        value: s.id,
        label: s.name,
        badge: s.location_type === "UNION_TERRITORY" ? "UT" : "State",
        sublabel: s.districts_count ? `${s.districts_count} districts` : undefined,
        searchText: s.location_type === "UNION_TERRITORY" ? "union territory ut" : "state",
      })),
    [states]
  );

  const districtOptions: SelectOption[] = useMemo(
    () =>
      districts.map((d) => ({
        value: d.id,
        label: d.name,
        sublabel: d.cities_count ? `${d.cities_count} cities/towns` : undefined,
        searchText: d.lgd_code || "",
      })),
    [districts]
  );

  const cityOptions: SelectOption[] = useMemo(
    () =>
      cities.map((c) => ({
        value: c.id,
        label: c.name,
        badge:
          c.location_type === "MUNICIPAL_CORPORATION"
            ? "Corp"
            : c.location_type === "MUNICIPALITY"
              ? "Muni"
              : undefined,
        sublabel: c.default_pin_code ? `PIN: ${c.default_pin_code}` : undefined,
        searchText: (c.alternative_names || []).join(" "),
      })),
    [cities]
  );

  const areaOptions: SelectOption[] = useMemo(
    () =>
      areas.map((a) => ({
        value: a.id,
        label: a.name,
        sublabel: a.pin_code ? `PIN: ${a.pin_code}` : undefined,
        searchText: a.pin_code || "",
      })),
    [areas]
  );

  const handlePinChange = (raw: string) => {
    const cleaned = raw.replace(/\D/g, "").slice(0, 6);
    if (cleaned && !PIN_RE.test(cleaned)) {
      onPinCodeErrorChange?.("Enter a valid 6-digit Indian PIN code.");
    } else {
      onPinCodeErrorChange?.("");
    }
    onChange({ ...value, pin_code: cleaned });
  };

  const summaryText = formatLocationSummary(value);

  return (
    <div className="space-y-3">
      {feedbackMsg && (
        <div className="rounded-sm border-l-4 border-emerald-600 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          {feedbackMsg}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        {/* STEP 1: COUNTRY */}
        <SearchableLocationSelect
          id="loc-country"
          label="Country"
          value={value.country_id}
          selectedLabel={value.country_name || "India"}
          options={countryOptions}
          loading={countriesLoading}
          placeholder="Select country..."
          onChange={(id, opt) => {
            onPinCodeErrorChange?.("");
            onChange({
              country_id: id,
              country_name: opt?.label || "",
              state_id: null,
              state_name: "",
              district_id: null,
              district_name: "",
              city_id: null,
              city_name: "",
              area_id: null,
              area_name: "",
              pin_code: "",
            });
          }}
        />

        {/* STEP 2: STATE / UNION TERRITORY */}
        <SearchableLocationSelect
          id="loc-state"
          label="State / Union Territory"
          required
          value={value.state_id}
          selectedLabel={value.state_name}
          options={stateOptions}
          loading={statesLoading}
          disabled={!value.country_id && countries.length > 0}
          placeholder="Select state or UT..."
          emptyText="No matching state or UT found."
          onChange={(id, opt) => {
            // Cascading reset: State change clears District, City, Area, PIN
            onPinCodeErrorChange?.("");
            onChange({
              ...value,
              state_id: id,
              state_name: opt?.label || "",
              district_id: null,
              district_name: "",
              city_id: null,
              city_name: "",
              area_id: null,
              area_name: "",
              pin_code: "",
            });
          }}
        />

        {/* STEP 3: DISTRICT */}
        <SearchableLocationSelect
          id="loc-district"
          label="District"
          required
          value={value.district_id}
          selectedLabel={value.district_name}
          options={districtOptions}
          loading={districtsLoading}
          disabled={!value.state_id}
          placeholder={value.state_id ? "Select district..." : "Select State/UT first"}
          emptyText="No matching district found."
          onChange={(id, opt) => {
            // Cascading reset: District change clears City, Area, PIN
            onPinCodeErrorChange?.("");
            onChange({
              ...value,
              district_id: id,
              district_name: opt?.label || "",
              city_id: null,
              city_name: "",
              area_id: null,
              area_name: "",
              pin_code: "",
            });
          }}
          actionButton={
            <button
              type="button"
              disabled={!value.state_id}
              onClick={() => setModalEntity("DISTRICT")}
              className="inline-flex cursor-pointer items-center gap-0.5 text-[11px] font-semibold text-[#2459A6] hover:text-[#102B50] disabled:cursor-not-allowed disabled:text-slate-300"
            >
              <Plus className="h-3 w-3" /> Add District
            </button>
          }
        />

        {/* STEP 4: CITY / TOWN */}
        <SearchableLocationSelect
          id="loc-city"
          label="City / Town"
          required
          value={value.city_id}
          selectedLabel={value.city_name}
          options={cityOptions}
          loading={citiesLoading}
          disabled={!value.district_id}
          placeholder={value.district_id ? "Select city or town..." : "Select District first"}
          emptyText="No matching city or town found."
          onSearchChange={setCitySearch}
          onChange={(id, opt) => {
            const matchedCity = cities.find((c) => c.id === id);
            onPinCodeErrorChange?.("");
            // Cascading reset: City change clears Area, resets PIN if no default on new city
            onChange({
              ...value,
              city_id: id,
              city_name: opt?.label || "",
              area_id: null,
              area_name: "",
              pin_code: matchedCity?.default_pin_code || "",
            });
          }}
          actionButton={
            <button
              type="button"
              disabled={!value.district_id}
              onClick={() => setModalEntity("CITY")}
              className="inline-flex cursor-pointer items-center gap-0.5 text-[11px] font-semibold text-[#2459A6] hover:text-[#102B50] disabled:cursor-not-allowed disabled:text-slate-300"
            >
              <Plus className="h-3 w-3" /> Add City
            </button>
          }
        />

        {/* STEP 5: AREA / LOCALITY */}
        <SearchableLocationSelect
          id="loc-area"
          label="Area / Locality"
          value={value.area_id}
          selectedLabel={value.area_name}
          options={areaOptions}
          loading={areasLoading}
          disabled={!value.city_id && !value.city_name}
          placeholder={value.city_id ? "Select or type locality..." : "Select City first"}
          emptyText="No saved areas yet. Add or type a custom locality."
          allowCustomValue
          onSearchChange={setAreaSearch}
          onChange={(id, opt) => {
            const matchedArea = areas.find((a) => a.id === id);
            onPinCodeErrorChange?.("");
            onChange({
              ...value,
              area_id: id,
              area_name: opt?.label || "",
              pin_code: matchedArea?.pin_code || value.pin_code,
            });
          }}
          actionButton={
            <button
              type="button"
              disabled={!value.city_id}
              onClick={() => setModalEntity("AREA")}
              className="inline-flex cursor-pointer items-center gap-0.5 text-[11px] font-semibold text-[#2459A6] hover:text-[#102B50] disabled:cursor-not-allowed disabled:text-slate-300"
            >
              <Plus className="h-3 w-3" /> Add Area
            </button>
          }
        />

        {/* STEP 6: PIN CODE */}
        <div>
          <label htmlFor="loc-pin-code" className="mb-1 block text-xs font-semibold text-slate-700">
            PIN Code
          </label>
          <Input
            id="loc-pin-code"
            value={value.pin_code}
            onChange={(e) => handlePinChange(e.target.value)}
            placeholder="e.g. 500032"
            inputMode="numeric"
            maxLength={6}
            className={`h-9 text-xs ${pinCodeError ? "border-rose-500" : ""}`}
          />
          {pinCodeError && (
            <p className="mt-1 text-[11px] font-medium text-rose-600">{pinCodeError}</p>
          )}
        </div>
      </div>

      {/* Live Preview Pill */}
      {summaryText && (value.state_name || value.city_name) && (
        <div className="flex items-center gap-1.5 rounded-sm border border-[#E5E9F0] bg-[#FAFBFD] px-3 py-1.5 text-[11px] text-[#334E68]">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#C7A35A]" />
          <span className="font-semibold text-[#102B50]">Selected location:</span>
          <span className="truncate">{summaryText}</span>
          {value.pin_code && <span className="text-slate-500">({value.pin_code})</span>}
        </div>
      )}

      {/* Add District / City / Area Modal */}
      {modalEntity && (
        <AddLocationModal
          open={Boolean(modalEntity)}
          entityType={modalEntity}
          canManageDirect={canManageDirect}
          stateId={value.state_id}
          stateName={value.state_name}
          districtId={value.district_id}
          districtName={value.district_name}
          cityId={value.city_id}
          cityName={value.city_name}
          onClose={() => setModalEntity(null)}
          onSuggestionSubmitted={(msg) => {
            setFeedbackMsg(msg);
            setTimeout(() => setFeedbackMsg(""), 5000);
          }}
          onCreatedDistrict={(district) => {
            queryClient.invalidateQueries({ queryKey: ["locations", "districts", value.state_id] });
            setFeedbackMsg(`District "${district.name}" added and selected.`);
            setTimeout(() => setFeedbackMsg(""), 4000);
            onChange({
              ...value,
              district_id: district.id,
              district_name: district.name,
              city_id: null,
              city_name: "",
              area_id: null,
              area_name: "",
              pin_code: "",
            });
          }}
          onCreatedCity={(city) => {
            queryClient.invalidateQueries({ queryKey: ["locations", "cities", value.district_id] });
            setFeedbackMsg(`City / Town "${city.name}" added and selected.`);
            setTimeout(() => setFeedbackMsg(""), 4000);
            onChange({
              ...value,
              city_id: city.id,
              city_name: city.name,
              area_id: null,
              area_name: "",
              pin_code: city.default_pin_code || "",
            });
          }}
          onCreatedArea={(area) => {
            queryClient.invalidateQueries({ queryKey: ["locations", "areas", value.city_id] });
            setFeedbackMsg(`Area / Locality "${area.name}" added and selected.`);
            setTimeout(() => setFeedbackMsg(""), 4000);
            onChange({
              ...value,
              area_id: area.id,
              area_name: area.name,
              pin_code: area.pin_code || value.pin_code,
            });
          }}
        />
      )}
    </div>
  );
}
