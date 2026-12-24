"""
Secure management API and validation helpers for ShikshaElite's official authorized signature.

Storage:
    Files are persisted in PRIVATE_MEDIA_ROOT/signatures/ (outside public MEDIA_ROOT and Nginx).
    They are never stored as base64 in the database and never served unauthenticated.

Permissions:
    - Management (detail, upload, update, history): Super Admin only (IsSuperAdmin).
    - Read-only image preview & status (for Invoice/MOU/SLA live preview): Super Admin or Admin
      with billing.view / agreements.view permission. Candidates, recruiters, employers, moderators,
      and anonymous users are always rejected.
"""

from __future__ import annotations

import mimetypes
import os
from io import BytesIO

from django.db import transaction
from django.http import FileResponse, HttpResponse
from PIL import Image, UnidentifiedImageError
from rest_framework import serializers, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsSuperAdmin, ROLE_PERMISSIONS, _token_portal_matches

from .models import AuthorizedSignature
from .services import log_audit_event

ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}
ALLOWED_PIL_FORMATS = {"PNG", "JPEG", "WEBP"}
ALLOWED_CONTENT_TYPES = {"image/png", "image/jpeg", "image/jpg", "image/webp"}
MAX_SIGNATURE_FILE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
MIN_WIDTH_PX = 50
MIN_HEIGHT_PX = 20
MAX_WIDTH_PX = 6000
MAX_HEIGHT_PX = 6000


def _client_ip(request) -> str | None:
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    if xff:
        return xff.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


class CanViewOfficialSignatureForDocuments(BasePermission):
    """
    Allows read-only access to the active official signature preview strictly for
    Super Admins or platform Admins authorized to view invoices/agreements.
    """

    def has_permission(self, request, view):
        user = getattr(request, "user", None)
        if not (user and user.is_authenticated):
            return False
        if not _token_portal_matches(request, "admin"):
            return False
        if user.is_superuser or getattr(user, "role", "") == "SUPER_ADMIN":
            return True
        perms = ROLE_PERMISSIONS.get(getattr(user, "role", ""), [])
        return "billing.view" in perms or "agreements.view" in perms


def validate_official_signature_file(file_obj) -> dict:
    """
    Validate an uploaded signature image strictly for format, size, readability, and dimensions.
    Returns dict with width, height, content_type, pil_format, ext, file_size_bytes.
    """
    if not file_obj:
        raise serializers.ValidationError("Please select a signature image file to upload.")

    file_size = getattr(file_obj, "size", 0) or 0
    if file_size <= 0:
        raise serializers.ValidationError("The uploaded file is empty.")

    if file_size > MAX_SIGNATURE_FILE_SIZE_BYTES:
        raise serializers.ValidationError("Signature file size must not exceed 5 MB.")

    filename = getattr(file_obj, "name", "") or ""
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise serializers.ValidationError(
            f"Unsupported file format '.{ext or 'unknown'}'. Allowed formats: PNG, JPG, JPEG, WebP."
        )

    raw_content_type = (getattr(file_obj, "content_type", "") or "").lower().split(";")[0].strip()
    if raw_content_type and raw_content_type not in ALLOWED_CONTENT_TYPES:
        raise serializers.ValidationError(
            f"Invalid file MIME type '{raw_content_type}'. Allowed: PNG, JPEG, WebP images only."
        )

    # Read bytes once and validate with Pillow
    pos = file_obj.tell() if hasattr(file_obj, "tell") else 0
    try:
        file_obj.seek(0)
        raw_bytes = file_obj.read()
    finally:
        if hasattr(file_obj, "seek"):
            file_obj.seek(pos)

    if not raw_bytes:
        raise serializers.ValidationError("The uploaded file is empty or unreadable.")

    # Verify image structure
    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            pil_format = (img.format or "").upper()
            if pil_format not in ALLOWED_PIL_FORMATS:
                raise serializers.ValidationError(
                    f"Unsupported or mismatched image format '{pil_format or 'unknown'}'. "
                    "Only PNG, JPEG, and WebP images are accepted."
                )
            img.verify()
    except serializers.ValidationError:
        raise
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
        raise serializers.ValidationError(
            "The uploaded file is corrupted or is not a valid image."
        )

    # Re-open and decode pixel data to ensure completeness and read dimensions
    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img.load()
            width, height = img.size
            pil_format = (img.format or "").upper()
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
        raise serializers.ValidationError(
            "The uploaded image could not be decoded. Please upload a valid signature image."
        )

    if width < MIN_WIDTH_PX or height < MIN_HEIGHT_PX:
        raise serializers.ValidationError(
            f"Image dimensions ({width}×{height}px) are too small. "
            f"Minimum required: {MIN_WIDTH_PX}×{MIN_HEIGHT_PX}px."
        )
    if width > MAX_WIDTH_PX or height > MAX_HEIGHT_PX:
        raise serializers.ValidationError(
            f"Image dimensions ({width}×{height}px) exceed the maximum allowed "
            f"({MAX_WIDTH_PX}×{MAX_HEIGHT_PX}px)."
        )

    canonical_ct = {
        "PNG": "image/png",
        "JPEG": "image/jpeg",
        "WEBP": "image/webp",
    }.get(pil_format, "image/png")

    return {
        "width": int(width),
        "height": int(height),
        "content_type": canonical_ct,
        "pil_format": pil_format,
        "ext": ext,
        "file_size_bytes": len(raw_bytes),
    }


def serialize_authorized_signature(sig: AuthorizedSignature | None, request=None) -> dict | None:
    if not sig:
        return None
    uploaded_by = sig.uploaded_by
    uploaded_by_name = ""
    uploaded_by_email = ""
    if uploaded_by:
        uploaded_by_name = (
            f"{getattr(uploaded_by, 'first_name', '')} {getattr(uploaded_by, 'last_name', '')}".strip()
            or getattr(uploaded_by, "full_name", "")
            or getattr(uploaded_by, "email", "")
        )
        uploaded_by_email = getattr(uploaded_by, "email", "")

    preview_path = "/api/v1/admin/settings/signature/preview/"
    if not sig.is_active:
        preview_path = f"{preview_path}?version_id={sig.id}"
    preview_url = f"{preview_path}&v={int(sig.updated_at.timestamp())}" if ("?" in preview_path) else f"{preview_path}?v={int(sig.updated_at.timestamp())}"

    return {
        "id": str(sig.id),
        "is_active": sig.is_active,
        "status": "Active" if sig.is_active else "Archived",
        "original_filename": sig.original_filename,
        "content_type": sig.content_type,
        "file_size_bytes": sig.file_size_bytes,
        "width_px": sig.width_px,
        "height_px": sig.height_px,
        "uploaded_by": str(uploaded_by.id) if uploaded_by else None,
        "uploaded_by_name": uploaded_by_name,
        "uploaded_by_email": uploaded_by_email,
        "created_at": sig.created_at.isoformat() if sig.created_at else None,
        "updated_at": sig.updated_at.isoformat() if sig.updated_at else None,
        "preview_url": preview_url,
    }


def resolve_authorized_signature_file_path(
    snapshot: dict | None = None,
    *,
    is_locked: bool = False,
    allow_active_fallback: bool = False,
) -> str | None:
    """
    Resolve the filesystem path to the official authorized signature for PDF rendering.

    Rules:
    - If `snapshot` contains a frozen `authorized_signature_id` (saved when the document
      was generated/locked), use that exact historical signature file so replacing the
      active signature never silently alters an issued document.
    - If `is_locked` is True and `allow_active_fallback` is False (and no frozen key exists),
      return None for strict historical immutability.
    - Otherwise (drafts, previews, or legacy unsigned documents rendered on demand),
      return the current active AuthorizedSignature file path.
    """
    snap = snapshot or {}

    if "authorized_signature_id" in snap:
        frozen_id = snap.get("authorized_signature_id")
        if not frozen_id:
            return None
        frozen_sig = AuthorizedSignature.objects.filter(id=frozen_id).first()
        if frozen_sig:
            path = frozen_sig.get_file_path()
            if path:
                return path
        # Fallback if frozen record somehow missing on disk
        return None

    if is_locked and not allow_active_fallback:
        return None

    active = AuthorizedSignature.get_active()
    return active.get_file_path() if active else None


def _save_new_active_signature(request, file_obj, *, action_label: str | None = None) -> AuthorizedSignature:
    meta = validate_official_signature_file(file_obj)

    with transaction.atomic():
        previous = AuthorizedSignature.objects.filter(is_active=True).order_by("-updated_at").first()
        previous_id = str(previous.id) if previous else None
        AuthorizedSignature.objects.filter(is_active=True).update(is_active=False)

        sig = AuthorizedSignature.objects.create(
            signature_image=file_obj,
            original_filename=(getattr(file_obj, "name", "") or "signature.png")[:255],
            content_type=meta["content_type"],
            file_size_bytes=meta["file_size_bytes"],
            width_px=meta["width"],
            height_px=meta["height"],
            is_active=True,
            uploaded_by=request.user,
        )

    event_action = action_label or (
        "AUTHORIZED_SIGNATURE_REPLACED" if previous_id else "AUTHORIZED_SIGNATURE_UPLOADED"
    )
    log_audit_event(
        actor=request.user,
        action=event_action,
        target_type="AuthorizedSignature",
        target_id=str(sig.id),
        metadata={
            "original_filename": sig.original_filename,
            "content_type": sig.content_type,
            "file_size_bytes": sig.file_size_bytes,
            "width_px": sig.width_px,
            "height_px": sig.height_px,
            "previous_signature_id": previous_id,
        },
        ip_address=_client_ip(request),
    )
    return sig


def _build_detail_payload(request) -> dict:
    active = AuthorizedSignature.get_active()
    history_qs = (
        AuthorizedSignature.objects.select_related("uploaded_by")
        .order_by("-is_active", "-updated_at", "-created_at")[:10]
    )
    return {
        "has_active_signature": active is not None,
        "status": "Active" if active else "Not Uploaded",
        "signature": serialize_authorized_signature(active, request),
        "history": [serialize_authorized_signature(item, request) for item in history_qs],
        "constraints": {
            "max_file_size_bytes": MAX_SIGNATURE_FILE_SIZE_BYTES,
            "max_file_size_mb": 5,
            "allowed_formats": ["PNG", "JPG", "JPEG", "WebP"],
            "min_dimensions": {"width": MIN_WIDTH_PX, "height": MIN_HEIGHT_PX},
            "max_dimensions": {"width": MAX_WIDTH_PX, "height": MAX_HEIGHT_PX},
        },
    }


class AuthorizedSignatureDetailView(APIView):
    """GET /api/admin/settings/signature/ (Super Admin only)."""

    permission_classes = [IsSuperAdmin]

    def get(self, request):
        return Response(_build_detail_payload(request))


class AuthorizedSignatureUploadView(APIView):
    """POST /api/admin/settings/signature/upload/ (Super Admin only)."""

    permission_classes = [IsSuperAdmin]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        file_obj = request.FILES.get("signature_image") or request.FILES.get("file")
        if not file_obj:
            return Response(
                {"detail": "Please provide a signature image file in 'signature_image'."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            sig = _save_new_active_signature(request, file_obj)
        except serializers.ValidationError as exc:
            msg = exc.detail[0] if isinstance(exc.detail, list) and exc.detail else exc.detail
            return Response({"detail": str(msg)}, status=status.HTTP_400_BAD_REQUEST)

        payload = _build_detail_payload(request)
        payload["message"] = "Official signature uploaded successfully."
        return Response(payload, status=status.HTTP_201_CREATED)


class AuthorizedSignatureUpdateView(APIView):
    """PUT/PATCH /api/admin/settings/signature/update/ (Super Admin only)."""

    permission_classes = [IsSuperAdmin]
    parser_classes = [MultiPartParser, FormParser]

    def _handle(self, request):
        file_obj = request.FILES.get("signature_image") or request.FILES.get("file")
        if not file_obj:
            return Response(
                {"detail": "Please provide a new signature image file in 'signature_image'."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            _save_new_active_signature(request, file_obj, action_label="AUTHORIZED_SIGNATURE_REPLACED")
        except serializers.ValidationError as exc:
            msg = exc.detail[0] if isinstance(exc.detail, list) and exc.detail else exc.detail
            return Response({"detail": str(msg)}, status=status.HTTP_400_BAD_REQUEST)

        payload = _build_detail_payload(request)
        payload["message"] = "Official signature replaced successfully."
        return Response(payload, status=status.HTTP_200_OK)

    def put(self, request):
        return self._handle(request)

    def patch(self, request):
        return self._handle(request)


class AuthorizedSignaturePreviewView(APIView):
    """
    GET /api/admin/settings/signature/preview/
    Streams the private signature image bytes to authorized admins only.
    Never exposes the file in a public directory.
    """

    permission_classes = [CanViewOfficialSignatureForDocuments]

    def get(self, request):
        version_id = request.query_params.get("version_id")
        if version_id:
            # Historical versions restricted to Super Admin only
            if not (request.user.is_superuser or getattr(request.user, "role", "") == "SUPER_ADMIN"):
                return Response(
                    {"detail": "Only Super Admins may access archived signature versions."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            sig = AuthorizedSignature.objects.filter(id=version_id).first()
        else:
            sig = AuthorizedSignature.get_active()

        if not sig:
            return Response({"detail": "No authorized signature found."}, status=status.HTTP_404_NOT_FOUND)

        file_path = sig.get_file_path()
        if not file_path:
            return Response({"detail": "Signature file is unavailable on disk."}, status=status.HTTP_404_NOT_FOUND)

        content_type = sig.content_type or mimetypes.guess_type(file_path)[0] or "image/png"
        resp = FileResponse(open(file_path, "rb"), content_type=content_type)
        resp["Cache-Control"] = "private, no-store, max-age=0"
        resp["X-Content-Type-Options"] = "nosniff"
        return resp


class AuthorizedSignatureStatusView(APIView):
    """
    GET /api/admin/settings/signature/status/
    Lightweight status + preview URL for Invoice/MOU/SLA live preview components.
    """

    permission_classes = [CanViewOfficialSignatureForDocuments]

    def get(self, request):
        active = AuthorizedSignature.get_active()
        if not active:
            return Response({"has_active_signature": False, "preview_url": None, "updated_at": None})
        ts = int(active.updated_at.timestamp())
        return Response(
            {
                "has_active_signature": True,
                "id": str(active.id),
                "preview_url": f"/api/v1/admin/settings/signature/preview/?v={ts}",
                "updated_at": active.updated_at.isoformat(),
                "width_px": active.width_px,
                "height_px": active.height_px,
            }
        )
