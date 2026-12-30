import { apiClient } from "@/lib/api/client";

export const MAX_RESUME_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB (2,097,152 bytes)
export const MAX_PHOTO_SIZE_BYTES = 1 * 1024 * 1024; // 1 MB (1,048,576 bytes)

export interface OptionItem {
  value: string;
  label: string;
}

export interface RegistrationOptions {
  consent_version: string;
  consent_texts: {
    DECLARATION: string;
    RECRUITMENT_PROCESSING: string;
    CONTACT_PERMISSION: string;
  };
  genders: OptionItem[];
  experience_ranges: string[];
  previous_designations: string[];
  classes_taught: string[];
  highest_qualifications: string[];
  teaching_qualification_statuses: string[];
  eligibility_certificates: string[];
  opportunities: string[];
  subjects: string[];
  curricula: string[];
  relocation_options: OptionItem[];
  joining_availability: string[];
  languages: string[];
  indian_states: string[];
  workflow_statuses: OptionItem[];
  limits: {
    max_preferred_cities: number;
    max_areas_per_city: number;
    max_resume_size_bytes: number;
  };
}

export interface CityItem {
  id: string;
  name: string;
  state: string;
  is_active: boolean;
  is_featured: boolean;
  display_order: number;
  areas_count?: number;
}

export interface AreaItem {
  id: string;
  city: string;
  city_name?: string;
  name: string;
  zone: string;
  is_active: boolean;
  display_order: number;
}

export interface SelectedLocationPreference {
  key: string;
  city_id: string | null;
  city_name: string;
  other_city_name: string;
  area_ids: string[];
  area_names: string[];
  any_area: boolean;
  other_area_text: string;
}

export interface TeacherRegistrationResponse {
  message: string;
  candidate_id: string;
  candidate_uuid: string;
  full_name: string;
  registered_at: string;
  access: string;
  user: Record<string, unknown>;
}

export async function fetchRegistrationOptions(): Promise<RegistrationOptions> {
  const { data } = await apiClient.get("/candidates/registration-options/");
  return data;
}

export async function fetchCities(search = ""): Promise<CityItem[]> {
  const { data } = await apiClient.get("/candidates/cities/", {
    params: search ? { search } : undefined,
  });
  return Array.isArray(data) ? data : data.results ?? [];
}

export async function fetchCityAreas(cityId: string): Promise<AreaItem[]> {
  const { data } = await apiClient.get(`/candidates/cities/${cityId}/areas/`);
  return Array.isArray(data) ? data : data.results ?? [];
}

export async function checkCandidateDuplicate(email: string, mobile: string) {
  const { data } = await apiClient.get("/candidates/check-duplicate/", {
    params: { email, mobile },
  });
  return data as { email_exists: boolean; mobile_exists: boolean; duplicate: boolean };
}

export async function submitTeacherRegistration(
  payload: Record<string, unknown>,
  resumeFile: File,
  onProgress?: (percent: number) => void
): Promise<TeacherRegistrationResponse> {
  const formData = new FormData();
  formData.append("payload", JSON.stringify(payload));
  formData.append("resume", resumeFile);

  const { data } = await apiClient.post("/candidates/register/", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (evt) => {
      if (evt.total && onProgress) {
        onProgress(Math.round((evt.loaded * 100) / evt.total));
      }
    },
  });
  return data;
}
