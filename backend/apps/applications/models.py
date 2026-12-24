import secrets
import uuid
from django.conf import settings
from django.db import models


def generate_application_reference_id() -> str:
    return f"SE-APP-{secrets.token_hex(4).upper()}"


class JobApplication(models.Model):
    class Status(models.TextChoices):
        SUBMITTED = "SUBMITTED", "Submitted"
        VIEWED = "VIEWED", "Viewed"
        SHORTLISTED = "SHORTLISTED", "Shortlisted"
        INTERVIEW = "INTERVIEW", "Interview"
        OFFERED = "OFFERED", "Offered"
        HIRED = "HIRED", "Hired"
        REJECTED = "REJECTED", "Rejected"
        WITHDRAWN = "WITHDRAWN", "Withdrawn"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference_id = models.CharField(max_length=32, unique=True, null=True, blank=True, db_index=True)
    job = models.ForeignKey("jobs.Job", on_delete=models.CASCADE, related_name="applications")
    candidate = models.ForeignKey(
        "candidates.CandidateProfile", on_delete=models.CASCADE, related_name="applications"
    )
    resume = models.ForeignKey(
        "candidates.CandidateDocument",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="applications",
    )
    candidate_photo = models.ForeignKey(
        "candidates.CandidateDocument",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="photo_applications",
    )
    cover_note = models.TextField(blank=True)
    personal_info = models.JSONField(default=dict, blank=True)
    screening_answers = models.JSONField(default=dict, blank=True)
    additional_info = models.JSONField(default=dict, blank=True)
    declaration_accepted = models.BooleanField(default=False)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.SUBMITTED, db_index=True)
    employer_notes = models.TextField(blank=True)
    viewed_at = models.DateTimeField(null=True, blank=True)
    applied_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if not self.reference_id:
            for _ in range(5):
                candidate_ref = generate_application_reference_id()
                if not JobApplication.objects.filter(reference_id=candidate_ref).exists():
                    self.reference_id = candidate_ref
                    break
        super().save(*args, **kwargs)

    class Meta:
        unique_together = ("job", "candidate")
        ordering = ["-applied_at"]


class ApplicationStatusHistory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    application = models.ForeignKey(JobApplication, on_delete=models.CASCADE, related_name="status_history")
    from_status = models.CharField(max_length=20, blank=True)
    to_status = models.CharField(max_length=20)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    notes = models.TextField(blank=True)
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-changed_at"]


class SavedJob(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(
        "candidates.CandidateProfile", on_delete=models.CASCADE, related_name="saved_jobs"
    )
    job = models.ForeignKey("jobs.Job", on_delete=models.CASCADE, related_name="saved_by")
    saved_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("candidate", "job")
        ordering = ["-saved_at"]
