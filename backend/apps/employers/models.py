import uuid
from django.conf import settings
from django.db import models
from common.utilities import generate_unique_slug


class EmployerOrganisation(models.Model):
    class VerificationStatus(models.TextChoices):
        PENDING = "PENDING", "Pending"
        VERIFIED = "VERIFIED", "Verified"
        NEEDS_INFO = "NEEDS_INFO", "Needs More Information"
        SUSPENDED = "SUSPENDED", "Suspended"
        REJECTED = "REJECTED", "Rejected"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=200, db_index=True)
    slug = models.SlugField(max_length=220, unique=True, blank=True)
    organisation_type = models.CharField(max_length=80)  # e.g., K-12 School, Preschool, University
    website = models.URLField(blank=True)
    official_email = models.EmailField()
    contact_person = models.CharField(max_length=150)
    contact_mobile = models.CharField(max_length=20)
    address = models.TextField()
    city = models.CharField(max_length=100, db_index=True)
    state = models.CharField(max_length=100, db_index=True)
    pin_code = models.CharField(max_length=12, blank=True)
    curriculum_boards = models.JSONField(default=list, blank=True)
    description = models.TextField(blank=True)
    registration_number = models.CharField(max_length=120, blank=True)
    proof_notes = models.TextField(blank=True)

    verification_status = models.CharField(
        max_length=20,
        choices=VerificationStatus.choices,
        default=VerificationStatus.PENDING,
        db_index=True,
    )
    verification_notes = models.TextField(blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="verified_organisations",
    )
    is_featured = models.BooleanField(default=False)
    is_platform = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = generate_unique_slug(EmployerOrganisation, self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.verification_status})"


class EmployerUser(models.Model):
    class MemberRole(models.TextChoices):
        OWNER = "OWNER", "Owner"
        RECRUITER = "RECRUITER", "Recruiter"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organisation = models.ForeignKey(EmployerOrganisation, on_delete=models.CASCADE, related_name="members")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="employer_memberships")
    member_role = models.CharField(max_length=20, choices=MemberRole.choices, default=MemberRole.OWNER)
    designation = models.CharField(max_length=120, blank=True)
    can_post_jobs = models.BooleanField(default=True)
    can_manage_applicants = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("organisation", "user")


class InstitutionBranch(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organisation = models.ForeignKey(EmployerOrganisation, on_delete=models.CASCADE, related_name="branches")
    name = models.CharField(max_length=150)
    address = models.TextField()
    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100)
    contact_person = models.CharField(max_length=150, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
