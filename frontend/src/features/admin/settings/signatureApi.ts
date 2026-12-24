import { apiClient } from "@/lib/api/client";

export interface AuthorizedSignatureRecord {
  id: string;
  is_active: boolean;
  status: "Active" | "Archived";
  original_filename: string;
  content_type: string;
  file_size_bytes: number;
  width_px: number;
  height_px: number;
  uploaded_by: string | null;
  uploaded_by_name: string;
  uploaded_by_email: string;
  created_at: string;
  updated_at: string;
  preview_url: string;
}

export interface AuthorizedSignatureDetailResponse {
  has_active_signature: boolean;
  status: "Active" | "Not Uploaded";
  signature: AuthorizedSignatureRecord | null;
  history: AuthorizedSignatureRecord[];
  constraints: {
    max_file_size_bytes: number;
    max_file_size_mb: number;
    allowed_formats: string[];
    min_dimensions: { width: number; height: number };
    max_dimensions: { width: number; height: number };
  };
  message?: string;
}

export interface AuthorizedSignatureStatusResponse {
  has_active_signature: boolean;
  id?: string;
  preview_url: string | null;
  updated_at: string | null;
  width_px?: number;
  height_px?: number;
}

export const signatureApi = {
  getDetail: async (): Promise<AuthorizedSignatureDetailResponse> => {
    const res = await apiClient.get<AuthorizedSignatureDetailResponse>("/admin/settings/signature/");
    return res.data;
  },

  getStatus: async (): Promise<AuthorizedSignatureStatusResponse> => {
    const res = await apiClient.get<AuthorizedSignatureStatusResponse>("/admin/settings/signature/status/");
    return res.data;
  },

  upload: async (file: File): Promise<AuthorizedSignatureDetailResponse> => {
    const formData = new FormData();
    formData.append("signature_image", file);
    const res = await apiClient.post<AuthorizedSignatureDetailResponse>(
      "/admin/settings/signature/upload/",
      formData,
      { headers: { "Content-Type": "multipart/form-data" } }
    );
    return res.data;
  },

  replace: async (file: File): Promise<AuthorizedSignatureDetailResponse> => {
    const formData = new FormData();
    formData.append("signature_image", file);
    const res = await apiClient.put<AuthorizedSignatureDetailResponse>(
      "/admin/settings/signature/update/",
      formData,
      { headers: { "Content-Type": "multipart/form-data" } }
    );
    return res.data;
  },

  fetchPreviewBlobUrl: async (versionId?: string): Promise<string> => {
    const qs = versionId ? `?version_id=${encodeURIComponent(versionId)}&t=${Date.now()}` : `?t=${Date.now()}`;
    const res = await apiClient.get<Blob>(`/admin/settings/signature/preview/${qs}`, {
      responseType: "blob",
    });
    return URL.createObjectURL(res.data);
  },
};
