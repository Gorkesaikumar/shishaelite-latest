import { useEffect, useState } from "react";
import { signatureApi } from "@/features/admin/settings/signatureApi";

/**
 * Fetches the active official authorized signature as an authenticated blob URL
 * for live document previews (Invoice, MOU, SLA). Silently returns null when
 * no signature is uploaded or the user lacks permission.
 */
export function useOfficialSignaturePreview(): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    signatureApi
      .getStatus()
      .then(async (status) => {
        if (!active || !status.has_active_signature) return;
        const blobUrl = await signatureApi.fetchPreviewBlobUrl();
        if (!active) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        createdUrl = blobUrl;
        setUrl(blobUrl);
      })
      .catch(() => {
        // Silently leave signature area blank when unavailable
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, []);

  return url;
}
