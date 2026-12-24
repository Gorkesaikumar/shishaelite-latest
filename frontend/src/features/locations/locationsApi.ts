import { apiClient } from "@/lib/api/client";

export interface CountryItem {
  id: string;
  name: string;
  iso_code: string;
  is_active: boolean;
}

export interface StateOrUTItem {
  id: string;
  country: string;
  country_name?: string;
  name: string;
  location_type: "STATE" | "UNION_TERRITORY";
  lgd_code: string;
  source?: string;
  last_verified_date?: string | null;
  is_active: boolean;
  districts_count?: number;
}

export interface DistrictItem {
  id: string;
  state: string;
  state_name?: string;
  state_type?: "STATE" | "UNION_TERRITORY";
  name: string;
  lgd_code: string;
  source?: string;
  last_verified_date?: string | null;
  is_active: boolean;
  cities_count?: number;
}

export type CityLocationType =
  | "MUNICIPAL_CORPORATION"
  | "MUNICIPALITY"
  | "TOWN"
  | "CENSUS_TOWN"
  | "OTHER";

export interface CityOrTownItem {
  id: string;
  district: string;
  district_name?: string;
  state_id?: string;
  state_name?: string;
  name: string;
  location_type: CityLocationType;
  alternative_names?: string[];
  default_pin_code: string;
  lgd_code: string;
  source?: string;
  last_verified_date?: string | null;
  is_active: boolean;
  areas_count?: number;
}

export interface AreaLocalityItem {
  id: string;
  city: string;
  city_name?: string;
  district_id?: string;
  district_name?: string;
  state_id?: string;
  state_name?: string;
  name: string;
  pin_code: string;
  source?: string;
  last_verified_date?: string | null;
  is_active: boolean;
}

export interface LocationSuggestionItem {
  id: string;
  entity_type: "DISTRICT" | "CITY" | "AREA";
  requested_name: string;
  location_type: string;
  pin_code: string;
  state: string | null;
  state_name: string;
  district: string | null;
  district_name: string;
  city: string | null;
  city_name: string;
  reference_source: string;
  notes: string;
  submitted_by_name: string;
  submitted_by_email: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewed_by_name: string;
  reviewed_at: string | null;
  review_notes: string;
  created_at: string;
}

export interface LocationStats {
  countries: number;
  states: number;
  union_territories: number;
  districts: number;
  cities: number;
  areas: number;
  pending_suggestions: number;
}

export interface SelectedIndiaLocation {
  country_id: string | null;
  country_name: string;
  state_id: string | null;
  state_name: string;
  district_id: string | null;
  district_name: string;
  city_id: string | null;
  city_name: string;
  area_id: string | null;
  area_name: string;
  pin_code: string;
}

export function formatLocationSummary(loc: {
  area_name?: string;
  city_name?: string;
  district_name?: string;
  state_name?: string;
  country_name?: string;
}): string {
  const parts: string[] = [];
  const seen = new Set<string>();
  for (const raw of [loc.area_name, loc.city_name, loc.district_name, loc.state_name, loc.country_name || "India"]) {
    const val = (raw || "").trim();
    if (val && !seen.has(val.toLowerCase())) {
      seen.add(val.toLowerCase());
      parts.push(val);
    }
  }
  return parts.join(", ");
}

// Public read-only endpoints
export async function fetchCountries(search = ""): Promise<CountryItem[]> {
  const { data } = await apiClient.get("/locations/countries/", {
    params: search ? { search } : undefined,
  });
  return Array.isArray(data) ? data : data.results ?? [];
}

export async function fetchStates(countryId?: string | null, search = ""): Promise<StateOrUTItem[]> {
  const { data } = await apiClient.get("/locations/states/", {
    params: {
      ...(countryId ? { country_id: countryId } : {}),
      ...(search ? { search } : {}),
    },
  });
  return Array.isArray(data) ? data : data.results ?? [];
}

export async function fetchDistricts(stateId: string, search = ""): Promise<DistrictItem[]> {
  const { data } = await apiClient.get(`/locations/states/${stateId}/districts/`, {
    params: search ? { search } : undefined,
  });
  return Array.isArray(data) ? data : data.results ?? [];
}

export async function fetchCities(districtId: string, search = ""): Promise<CityOrTownItem[]> {
  const { data } = await apiClient.get(`/locations/districts/${districtId}/cities/`, {
    params: search ? { search } : undefined,
  });
  return Array.isArray(data) ? data : data.results ?? [];
}

export async function fetchAreas(cityId: string, search = ""): Promise<AreaLocalityItem[]> {
  const { data } = await apiClient.get(`/locations/cities/${cityId}/areas/`, {
    params: search ? { search } : undefined,
  });
  return Array.isArray(data) ? data : data.results ?? [];
}

// Admin creation / management endpoints
export async function createDistrict(payload: {
  state: string;
  name: string;
  lgd_code?: string;
  source?: string;
}): Promise<DistrictItem> {
  const { data } = await apiClient.post("/admin/locations/districts/", payload);
  return data;
}

export async function updateDistrict(id: string, payload: Partial<DistrictItem>): Promise<DistrictItem> {
  const { data } = await apiClient.patch(`/admin/locations/districts/${id}/`, payload);
  return data;
}

export async function createCity(payload: {
  state?: string;
  district: string;
  name: string;
  location_type: CityLocationType;
  default_pin_code?: string;
  source?: string;
  alternative_names?: string[];
}): Promise<CityOrTownItem> {
  const { data } = await apiClient.post("/admin/locations/cities/", payload);
  return data;
}

export async function updateCity(id: string, payload: Partial<CityOrTownItem>): Promise<CityOrTownItem> {
  const { data } = await apiClient.patch(`/admin/locations/cities/${id}/`, payload);
  return data;
}

export async function createArea(payload: {
  state?: string;
  district?: string;
  city: string;
  name: string;
  pin_code?: string;
  source?: string;
}): Promise<AreaLocalityItem> {
  const { data } = await apiClient.post("/admin/locations/areas/", payload);
  return data;
}

export async function updateArea(id: string, payload: Partial<AreaLocalityItem>): Promise<AreaLocalityItem> {
  const { data } = await apiClient.patch(`/admin/locations/areas/${id}/`, payload);
  return data;
}

export async function submitLocationSuggestion(payload: {
  entity_type: "DISTRICT" | "CITY" | "AREA";
  requested_name: string;
  state?: string | null;
  district?: string | null;
  city?: string | null;
  location_type?: string;
  pin_code?: string;
  reference_source?: string;
  notes?: string;
}): Promise<LocationSuggestionItem> {
  const { data } = await apiClient.post("/locations/suggestions/", payload);
  return data;
}

export async function fetchLocationStats(): Promise<LocationStats> {
  const { data } = await apiClient.get("/admin/locations/stats/");
  return data;
}

export async function fetchAdminSuggestions(status = ""): Promise<LocationSuggestionItem[]> {
  const { data } = await apiClient.get("/admin/locations/suggestions/", {
    params: status ? { status } : undefined,
  });
  return Array.isArray(data) ? data : data.results ?? [];
}

export async function reviewLocationSuggestion(
  id: string,
  action: "APPROVE" | "REJECT",
  reviewNotes = ""
): Promise<LocationSuggestionItem & { created_entity_id?: string }> {
  const { data } = await apiClient.patch(`/admin/locations/suggestions/${id}/`, {
    action,
    review_notes: reviewNotes,
  });
  return data;
}

export async function updateStateOrUT(id: string, payload: Partial<StateOrUTItem>): Promise<StateOrUTItem> {
  const { data } = await apiClient.patch(`/admin/locations/states/${id}/`, payload);
  return data;
}

export async function importLocationRecords(records: Record<string, unknown>[], source: string) {
  const { data } = await apiClient.post("/admin/locations/import/", { records, source });
  return data as {
    created_districts: number;
    created_cities: number;
    created_areas: number;
    skipped: number;
  };
}
