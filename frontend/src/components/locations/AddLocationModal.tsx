import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createArea,
  createCity,
  createDistrict,
  submitLocationSuggestion,
  type AreaLocalityItem,
  type CityLocationType,
  type CityOrTownItem,
  type DistrictItem,
} from "@/features/locations/locationsApi";

export type AddLocationEntityType = "DISTRICT" | "CITY" | "AREA";

interface AddLocationModalProps {
  open: boolean;
  entityType: AddLocationEntityType;
  canManageDirect: boolean;
  stateId: string | null;
  stateName: string;
  districtId?: string | null;
  districtName?: string;
  cityId?: string | null;
  cityName?: string;
  onClose: () => void;
  onCreatedDistrict?: (district: DistrictItem) => void;
  onCreatedCity?: (city: CityOrTownItem) => void;
  onCreatedArea?: (area: AreaLocalityItem) => void;
  onSuggestionSubmitted?: (message: string) => void;
}

const CITY_TYPE_OPTIONS: Array<{ value: CityLocationType; label: string }> = [
  { value: "MUNICIPAL_CORPORATION", label: "Municipal Corporation" },
  { value: "MUNICIPALITY", label: "Municipality" },
  { value: "TOWN", label: "Town" },
  { value: "CENSUS_TOWN", label: "Census Town" },
  { value: "OTHER", label: "Other" },
];

const PIN_RE = /^\d{6}$/;

function extractApiError(err: unknown): string {
  const e = err as { response?: { data?: Record<string, unknown> } };
  const data = e?.response?.data;
  if (!data) return "Unable to save location. Please try again.";
  if (typeof data.detail === "string") return data.detail;
  const firstKey = Object.keys(data)[0];
  if (firstKey) {
    const val = data[firstKey];
    if (Array.isArray(val) && val[0]) return String(val[0]);
    if (typeof val === "string") return val;
  }
  return "Validation failed. Please check the entered details.";
}

export function AddLocationModal({
  open,
  entityType,
  canManageDirect,
  stateId,
  stateName,
  districtId,
  districtName,
  cityId,
  cityName,
  onClose,
  onCreatedDistrict,
  onCreatedCity,
  onCreatedArea,
  onSuggestionSubmitted,
}: AddLocationModalProps) {
  const [name, setName] = useState("");
  const [lgdCode, setLgdCode] = useState("");
  const [cityType, setCityType] = useState<CityLocationType>("TOWN");
  const [pinCode, setPinCode] = useState("");
  const [source, setSource] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName("");
      setLgdCode("");
      setCityType("TOWN");
      setPinCode("");
      setSource("");
      setError("");
      setTimeout(() => nameInputRef.current?.focus(), 0);
    }
  }, [open, entityType]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [open, onClose]);

  if (!open) return null;

  const title =
    entityType === "DISTRICT"
      ? canManageDirect
        ? "Add New District"
        : "Suggest Missing District"
      : entityType === "CITY"
        ? canManageDirect
          ? "Add New City / Town"
          : "Suggest Missing City / Town"
        : canManageDirect
          ? "Add New Area / Locality"
          : "Suggest Missing Area / Locality";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = name.replace(/\s+/g, " ").trim();
    if (!cleanedName) {
      setError("Location name is required.");
      return;
    }
    if (!stateId) {
      setError("Please select a State / Union Territory first.");
      return;
    }
    if (entityType !== "DISTRICT" && !districtId) {
      setError("Please select a District first.");
      return;
    }
    if (entityType === "AREA" && !cityId) {
      setError("Please select a City / Town first.");
      return;
    }
    const cleanPin = pinCode.trim();
    if (cleanPin && !PIN_RE.test(cleanPin)) {
      setError("PIN code must be a valid 6-digit Indian postal code.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      if (!canManageDirect) {
        await submitLocationSuggestion({
          entity_type: entityType,
          requested_name: cleanedName,
          state: stateId,
          district: entityType === "DISTRICT" ? null : districtId,
          city: entityType === "AREA" ? cityId : null,
          location_type: entityType === "CITY" ? cityType : "",
          pin_code: cleanPin,
          reference_source: source.trim(),
        });
        onSuggestionSubmitted?.(
          `Your suggestion "${cleanedName}" has been submitted for admin approval.`
        );
        onClose();
        return;
      }

      if (entityType === "DISTRICT") {
        const created = await createDistrict({
          state: stateId,
          name: cleanedName,
          lgd_code: lgdCode.trim(),
          source: source.trim() || "ShikshaElite Admin Addition",
        });
        onCreatedDistrict?.(created);
      } else if (entityType === "CITY") {
        const created = await createCity({
          state: stateId,
          district: districtId!,
          name: cleanedName,
          location_type: cityType,
          default_pin_code: cleanPin,
          source: source.trim() || "ShikshaElite Admin Addition",
        });
        onCreatedCity?.(created);
      } else {
        const created = await createArea({
          state: stateId,
          district: districtId!,
          city: cityId!,
          name: cleanedName,
          pin_code: cleanPin,
          source: source.trim() || "ShikshaElite Admin Addition",
        });
        onCreatedArea?.(created);
      }
      onClose();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-location-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-sm border-t-4 border-[#F5B400] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#102B50]" />
            <h3 id="add-location-modal-title" className="text-sm font-bold text-[#102B50]">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="cursor-pointer rounded-sm p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 px-5 py-4">
          {!canManageDirect && (
            <div className="rounded-sm border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
              Suggestions are reviewed by an administrator before being added to the verified location master.
            </div>
          )}

          {error && (
            <div className="rounded-sm border-l-4 border-rose-600 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              State / Union Territory
            </label>
            <Input value={stateName} disabled className="h-9 bg-slate-50 text-xs text-slate-600" />
          </div>

          {entityType !== "DISTRICT" && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">District</label>
              <Input
                value={districtName || ""}
                disabled
                className="h-9 bg-slate-50 text-xs text-slate-600"
              />
            </div>
          )}

          {entityType === "AREA" && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">City / Town</label>
              <Input
                value={cityName || ""}
                disabled
                className="h-9 bg-slate-50 text-xs text-slate-600"
              />
            </div>
          )}

          <div>
            <label htmlFor="new-location-name" className="mb-1 block text-xs font-semibold text-slate-700">
              {entityType === "DISTRICT"
                ? "District Name"
                : entityType === "CITY"
                  ? "City / Town Name"
                  : "Area / Locality Name"}{" "}
              <span className="text-rose-600">*</span>
            </label>
            <Input
              id="new-location-name"
              ref={nameInputRef}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                entityType === "DISTRICT"
                  ? "e.g. Vikarabad"
                  : entityType === "CITY"
                    ? "e.g. Kompally"
                    : "e.g. Gachibowli"
              }
              className="h-9 text-xs"
            />
          </div>

          {entityType === "CITY" && (
            <div>
              <label htmlFor="new-city-type" className="mb-1 block text-xs font-semibold text-slate-700">
                Location Type
              </label>
              <select
                id="new-city-type"
                value={cityType}
                onChange={(e) => setCityType(e.target.value as CityLocationType)}
                className="h-9 w-full rounded-sm border border-slate-300 bg-white px-2.5 text-xs focus:border-[#102B50] focus:outline-none focus:ring-2 focus:ring-[#102B50]/20"
              >
                {CITY_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {entityType === "DISTRICT" && canManageDirect && (
            <div>
              <label htmlFor="new-district-code" className="mb-1 block text-xs font-semibold text-slate-700">
                Administrative / LGD Code (Optional)
              </label>
              <Input
                id="new-district-code"
                value={lgdCode}
                onChange={(e) => setLgdCode(e.target.value)}
                placeholder="e.g. 685"
                className="h-9 text-xs"
              />
            </div>
          )}

          {entityType !== "DISTRICT" && (
            <div>
              <label htmlFor="new-location-pin" className="mb-1 block text-xs font-semibold text-slate-700">
                PIN Code (Optional)
              </label>
              <Input
                id="new-location-pin"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="6-digit Indian PIN code"
                inputMode="numeric"
                maxLength={6}
                className="h-9 text-xs"
              />
            </div>
          )}

          <div>
            <label htmlFor="new-location-source" className="mb-1 block text-xs font-semibold text-slate-700">
              Source / Reference (Optional)
            </label>
            <Input
              id="new-location-source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="e.g. LGD / Official State Directory"
              className="h-9 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting}
              className="gap-1.5 bg-[#102B50] text-white hover:bg-[#1a3e70]"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" />
                  {canManageDirect ? "Save & Select" : "Submit Suggestion"}
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
