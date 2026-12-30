import mimetypes
from urllib.parse import quote


def is_preview_request(request) -> bool:
    """Return True when the caller requests inline preview mode."""
    preview_param = str(request.query_params.get("preview", "")).strip().lower()
    mode_param = str(request.query_params.get("mode", "")).strip().lower()
    return preview_param in ("1", "true", "yes") or mode_param == "preview"


def guess_document_content_type(filename: str) -> str:
    """Determine accurate MIME type from the original filename."""
    guessed_type, _ = mimetypes.guess_type(filename or "")
    return guessed_type or "application/octet-stream"


def build_content_disposition(filename: str, *, inline: bool = False) -> str:
    """Build an RFC 6266 / RFC 5987 safe Content-Disposition header.

    Handles filenames containing spaces, parentheses, or non-ASCII characters
    (e.g. ``resume_chakradhar_iit (1) (1).pdf``).
    """
    disposition = "inline" if inline else "attachment"
    clean_name = (filename or "document").replace("\r", " ").replace("\n", " ").strip()
    if not clean_name:
        clean_name = "document"
    ascii_fallback = (
        clean_name.encode("ascii", "replace")
        .decode("ascii")
        .replace("\\", "\\\\")
        .replace('"', '\\"')
    )
    encoded = quote(clean_name, safe="")
    return f"{disposition}; filename=\"{ascii_fallback}\"; filename*=UTF-8''{encoded}"
