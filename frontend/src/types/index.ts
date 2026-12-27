export type UserRole =
  | "SUPER_ADMIN"
  | "ADMIN"
  | "MODERATOR"
  | "RECRUITER"
  | "EMPLOYER_OWNER"
  | "EMPLOYER_RECRUITER"
  | "CANDIDATE";

export interface User {
  id: string;
  email: string;
  full_name: string;
  mobile_number: string;
  role: UserRole;
  preferred_language: string;
  is_email_verified: boolean;
  is_mobile_verified: boolean;
  is_staff?: boolean;
  is_superuser?: boolean;
  consent_accepted: boolean;
  date_joined: string;
  organisation_id: string | null;
  organisation_status: string | null;
  organisation_name: string | null;
}

export type JobTrack = "TEACHING" | "NON_TEACHING" | "LEADERSHIP";

export interface Job {
  id: string;
  title: string;
  slug: string;
  track: JobTrack;
  category_name: string;
  subject_or_department: string;
  reporting_designation: string;
  institution_type: string;
  board_curriculum: string;
  city: string;
  district?: string;
  state: string;
  pin_code: string;
  formatted_location?: string;
  country_ref?: string | null;
  state_ref?: string | null;
  district_ref?: string | null;
  city_ref?: string | null;
  area_ref?: string | null;
  work_mode: "ON_SITE" | "HYBRID" | "REMOTE";
  min_experience_years: number;
  max_experience_years: number | null;
  qualification_required: string;
  grade_levels: string[];
  salary_min: number | null;
  salary_max: number | null;
  salary_period: "MONTHLY" | "ANNUAL";
  salary_currency: string;
  is_salary_negotiable: boolean;
  employment_type: "FULL_TIME" | "PART_TIME" | "CONTRACT";
  number_of_openings: number | null;
  is_immediate_joining: boolean;
  has_accommodation: boolean;
  has_food: boolean;
  interview_mode: string;
  description: string;
  responsibilities: string[];
  required_skills: string[];
  benefits: string[];
  application_questions: Array<string | JobQuestion>;
  closing_date: string | null;
  status: string;
  moderation_notes: string;
  published_at: string | null;
  is_featured: boolean;
  is_expired: boolean;
  organisation: string;
  organisation_name: string;
  organisation_verified: boolean;
  organisation_website: string;
  organisation_description: string;
  application_count?: number;
  publishing_mode?: "RECRUITER" | "ON_BEHALF_OF_RECRUITER" | "ADMIN";
  is_platform_org?: boolean;
  created_by_role?: string;
  posted_by_name?: string;
  approved_by_name?: string;
  published_by_name?: string;
  approved_at?: string | null;
  created_at?: string;
  allowed_actions?: string[];
  hide_salary?: boolean;
  country?: string;
  area_location?: string;
  contact_email?: string;
  contact_phone?: string;
  application_instructions?: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface TaxonomyItem {
  id: number;
  name: string;
  slug: string;
  description: string;
  example_designations?: string;
}

export interface TaxonomyBundle {
  teaching_categories: TaxonomyItem[];
  non_teaching_departments: TaxonomyItem[];
  leadership_categories: TaxonomyItem[];
  subjects: TaxonomyItem[];
  qualifications: TaxonomyItem[];
  boards: TaxonomyItem[];
  institution_types: TaxonomyItem[];
  locations: Array<{ id: number; city: string; district: string; state: string; country: string }>;
}

export type JobQuestionType =
  | "text"
  | "textarea"
  | "single_select"
  | "multi_select"
  | "yes_no"
  | "date"
  | "file";

export interface JobQuestion {
  id: string;
  label: string;
  type: JobQuestionType;
  required?: boolean;
  options?: string[];
  placeholder?: string;
}

export interface JobFilterOptions {
  states: string[];
  cities: string[];
  categories: string[];
  departments: string[];
}

export interface JobApplication {
  id: string;
  reference_id?: string;
  job: string;
  job_title: string;
  job_slug: string;
  organisation_name: string;
  candidate: string;
  candidate_name: string;
  candidate_email: string;
  candidate_mobile: string;
  candidate_designation: string;
  candidate_experience: string;
  candidate_city: string;
  resume: string | null;
  resume_download_url: string | null;
  candidate_photo?: string | null;
  photo_download_url?: string | null;
  cover_note: string;
  personal_info?: Record<string, string>;
  screening_answers?: Record<string, unknown>;
  additional_info?: Record<string, unknown>;
  declaration_accepted?: boolean;
  status: string;
  employer_notes: string;
  viewed_at: string | null;
  applied_at: string;
  status_history: Array<{
    id: string;
    from_status: string;
    to_status: string;
    changed_by_name?: string;
    changed_by_role?: string;
    notes: string;
    changed_at: string;
  }>;
}

export interface ApplicationDocumentMeta {
  id: string;
  doc_type: string;
  title: string;
  original_filename: string;
  file_size: number;
  content_type: string;
  is_primary_resume: boolean;
  uploaded_at: string | null;
  download_url: string;
  preview_url: string;
}

export interface ResolvedApplicationQuestion {
  id: string;
  label: string;
  type: string;
  answer: unknown;
  document_id?: string | null;
  download_url?: string | null;
}

export interface AdminApplicationDetail extends JobApplication {
  candidate_profile: CandidateProfile & {
    full_name?: string;
    email?: string;
    mobile_number?: string;
    languages_known?: string[];
    job_skills?: string[];
    tools_systems?: string[];
    functional_experience?: string;
    willing_to_relocate?: boolean;
    educations: Array<{
      id: string;
      qualification: string;
      institution: string;
      completion_year: number | null;
      subject_specialisation?: string;
      is_teacher_training?: boolean;
    }>;
    experiences: Array<{
      id: string;
      employer_name: string;
      role_title: string;
      start_date: string;
      end_date: string | null;
      is_current: boolean;
      employment_type?: string;
      responsibilities?: string;
    }>;
  };
  job_detail: {
    id: string;
    title: string;
    slug: string;
    track: JobTrack;
    category_name: string;
    subject_or_department: string;
    city: string;
    state: string;
    country: string;
    organisation_name: string;
    employment_type: string;
    work_mode: string;
    min_experience_years: number;
    max_experience_years: number | null;
    qualification_required: string;
  };
  resume_meta: ApplicationDocumentMeta | null;
  photo_meta: ApplicationDocumentMeta | null;
  documents: ApplicationDocumentMeta[];
  resolved_questions: ResolvedApplicationQuestion[];
  allowed_status_transitions: string[];
}

export interface CandidateProfile {
  id: string;
  primary_category: JobTrack;
  current_designation: string;
  total_experience_years: number | string;
  current_employer: string;
  preferred_role: string;
  bio: string;
  city: string;
  state: string;
  teaching_subjects: string[];
  grade_levels: string[];
  curriculum_boards: string[];
  preferred_locations: string[];
  expected_salary_amount: number | null;
  expected_salary_period: "MONTHLY" | "ANNUAL";
  notice_period_days: number;
  availability_status: string;
  job_type_preference: string;
  profile_visibility: "PRIVATE" | "APPLIED_ONLY" | "VERIFIED_EMPLOYERS";
  completeness_score: number;
  educations: Array<{
    id: string;
    qualification: string;
    institution: string;
    completion_year: number | null;
    subject_specialisation?: string;
    is_teacher_training?: boolean;
  }>;
  experiences: Array<{
    id: string;
    employer_name: string;
    role_title: string;
    location?: string;
    start_date: string | null;
    end_date: string | null;
    is_current: boolean;
    employment_type?: string;
    responsibilities?: string;
  }>;
  skills?: Array<{
    id: string;
    skill: string;
    proficiency: string;
    years_of_experience: number;
  }>;
  documents: Array<{
    id: string;
    doc_type: string;
    title: string;
    original_filename: string;
    file_size: number;
    is_primary_resume: boolean;
    uploaded_at: string;
    download_url: string;
  }>;
}

export interface SavedJobItem {
  id: string;
  job: string;
  job_detail: Job;
  saved_at: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  link?: string;
  is_read: boolean;
  created_at: string;
}
