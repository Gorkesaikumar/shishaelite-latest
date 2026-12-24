import os
import uuid
from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.db import models


def get_private_signature_storage() -> FileSystemStorage:
    """Private storage outside public MEDIA_ROOT for official authorized signatures."""
    location = os.path.join(str(settings.PRIVATE_MEDIA_ROOT), "signatures")
    os.makedirs(location, exist_ok=True)
    return FileSystemStorage(location=location, base_url=None)


private_signature_storage = get_private_signature_storage()


def authorized_signature_upload_path(instance, filename: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "png"
    if ext not in ("png", "jpg", "jpeg", "webp"):
        ext = "png"
    return f"official/{uuid.uuid4().hex}.{ext}"


class AuditLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs",
    )
    actor_email = models.EmailField(blank=True)
    action = models.CharField(max_length=100, db_index=True)
    target_type = models.CharField(max_length=60, db_index=True)
    target_id = models.CharField(max_length=100, blank=True, db_index=True)
    metadata = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["target_type", "target_id"]),
        ]

    def __str__(self):
        return f"{self.action} on {self.target_type}:{self.target_id}"


class ReportedJob(models.Model):
    class Status(models.TextChoices):
        OPEN = "OPEN", "Open"
        INVESTIGATING = "INVESTIGATING", "Investigating"
        RESOLVED = "RESOLVED", "Resolved"
        DISMISSED = "DISMISSED", "Dismissed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    job = models.ForeignKey("jobs.Job", on_delete=models.CASCADE, related_name="reports")
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="job_reports",
    )
    reason = models.CharField(max_length=150)
    details = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN)
    resolution_notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)


class ReportedEmployer(models.Model):
    class Status(models.TextChoices):
        OPEN = "OPEN", "Open"
        INVESTIGATING = "INVESTIGATING", "Investigating"
        RESOLVED = "RESOLVED", "Resolved"
        DISMISSED = "DISMISSED", "Dismissed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organisation = models.ForeignKey(
        "employers.EmployerOrganisation",
        on_delete=models.CASCADE,
        related_name="reports",
    )
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="employer_reports",
    )
    reason = models.CharField(max_length=150)
    details = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN)
    resolution_notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)


class PlatformSetting(models.Model):
    key = models.CharField(max_length=100, primary_key=True)
    value = models.JSONField(default=dict)
    description = models.TextField(blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.key


class AuthorizedSignature(models.Model):
    """
    Managed official ShikshaElite authorized signatory image stored in private persistent media.
    Only one record is active at a time; replaced signatures are retained with is_active=False
    for auditability and historical document integrity.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    signature_image = models.ImageField(
        upload_to=authorized_signature_upload_path,
        storage=private_signature_storage,
    )
    original_filename = models.CharField(max_length=255, blank=True)
    content_type = models.CharField(max_length=60, blank=True)
    file_size_bytes = models.PositiveIntegerField(default=0)
    width_px = models.PositiveIntegerField(default=0)
    height_px = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True, db_index=True)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_authorized_signatures",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_active", "-updated_at", "-created_at"]
        verbose_name = "Authorized Signature"
        verbose_name_plural = "Authorized Signatures"

    def __str__(self) -> str:
        state = "Active" if self.is_active else "Archived"
        return f"AuthorizedSignature({state}, {self.original_filename or self.id})"

    @classmethod
    def get_active(cls):
        return cls.objects.filter(is_active=True).select_related("uploaded_by").order_by("-updated_at", "-created_at").first()

    def get_file_path(self) -> str | None:
        if not self.signature_image:
            return None
        try:
            path = self.signature_image.path
            return path if path and os.path.exists(path) else None
        except Exception:
            return None
