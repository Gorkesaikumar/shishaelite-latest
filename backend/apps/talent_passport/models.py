import uuid
from django.conf import settings
from django.db import models
from apps.candidates.models import CandidateProfile


class TalentPassport(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.OneToOneField(CandidateProfile, on_delete=models.CASCADE, related_name="talent_passport")
    headline = models.CharField(max_length=180, blank=True)
    demo_video_url = models.URLField(blank=True)
    portfolio_url = models.URLField(blank=True)
    reference_check_status = models.CharField(
        max_length=40,
        default="NOT_REQUESTED",
        choices=[
            ("NOT_REQUESTED", "Not Requested"),
            ("PENDING", "Pending"),
            ("COMPLETED_POSITIVE", "Reference Checked"),
            ("UNVERIFIED", "Could Not Verify"),
        ],
    )
    reference_summary = models.TextField(blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"TalentPassport({self.candidate.user.email})"


class VerificationRecord(models.Model):
    class CheckType(models.TextChoices):
        EMAIL_VERIFIED = "EMAIL_VERIFIED", "Email verified"
        MOBILE_VERIFIED = "MOBILE_VERIFIED", "Mobile verified"
        QUALIFICATION_REVIEWED = "QUALIFICATION_REVIEWED", "Qualification document reviewed"
        REFERENCE_CHECKED = "REFERENCE_CHECKED", "Employment reference checked"
        DEMO_VIDEO_ADDED = "DEMO_VIDEO_ADDED", "Demo video added"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    passport = models.ForeignKey(TalentPassport, on_delete=models.CASCADE, related_name="verifications")
    check_type = models.CharField(max_length=40, choices=CheckType.choices)
    label = models.CharField(max_length=120)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    notes = models.TextField(blank=True)
    checked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("passport", "check_type")
        ordering = ["-checked_at"]
