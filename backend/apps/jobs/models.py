import uuid
from django.conf import settings
from django.db import models
from django.utils import timezone
from common.utilities import generate_unique_slug


class Job(models.Model):
    class Track(models.TextChoices):
        TEACHING = "TEACHING", "Teaching"
        NON_TEACHING = "NON_TEACHING", "Non-Teaching"
        LEADERSHIP = "LEADERSHIP", "Leadership"

    class EmploymentType(models.TextChoices):
        FULL_TIME = "FULL_TIME", "Full-Time"
        PART_TIME = "PART_TIME", "Part-Time"
        CONTRACT = "CONTRACT", "Contract"
        TEMPORARY = "TEMPORARY", "Temporary"
        INTERNSHIP = "INTERNSHIP", "Internship"

    class WorkMode(models.TextChoices):
        ON_SITE = "ON_SITE", "On-Site"
        HYBRID = "HYBRID", "Hybrid"
        REMOTE = "REMOTE", "Remote"

    class SalaryPeriod(models.TextChoices):
        MONTHLY = "MONTHLY", "INR per month"
        ANNUAL = "ANNUAL", "INR LPA"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PENDING_REVIEW = "PENDING_REVIEW", "Pending Review"
        APPROVED = "APPROVED", "Approved"
        ACTIVE = "ACTIVE", "Active"
        PAUSED = "PAUSED", "Paused"
        REJECTED = "REJECTED", "Rejected"
        CLARIFICATION_REQUESTED = "CLARIFICATION_REQUESTED", "Clarification Requested"
        EXPIRED = "EXPIRED", "Expired"
        CLOSED = "CLOSED", "Closed"

    class PublishingMode(models.TextChoices):
        RECRUITER = "RECRUITER", "Recruiter"
        ON_BEHALF_OF_RECRUITER = "ON_BEHALF_OF_RECRUITER", "On Behalf of Recruiter"
        ADMIN = "ADMIN", "ShikshaElite Admin"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organisation = models.ForeignKey(
        "employers.EmployerOrganisation", on_delete=models.CASCADE, related_name="jobs"
    )
    branch = models.ForeignKey(
        "employers.InstitutionBranch",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="jobs",
    )
    posted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="posted_jobs"
    )

    title = models.CharField(max_length=200, db_index=True)
    slug = models.SlugField(max_length=230, unique=True, blank=True)
    track = models.CharField(max_length=24, choices=Track.choices, db_index=True)
    category_name = models.CharField(max_length=120, db_index=True)
    subject_or_department = models.CharField(max_length=120, blank=True, db_index=True)
    reporting_designation = models.CharField(max_length=120, blank=True)

    institution_type = models.CharField(max_length=100, blank=True, db_index=True)
    board_curriculum = models.CharField(max_length=80, blank=True, db_index=True)
    country_ref = models.ForeignKey(
        "locations.Country",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="jobs",
    )
    state_ref = models.ForeignKey(
        "locations.StateOrUT",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="jobs",
    )
    district_ref = models.ForeignKey(
        "locations.District",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="jobs",
    )
    city_ref = models.ForeignKey(
        "locations.CityOrTown",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="jobs",
    )
    area_ref = models.ForeignKey(
        "locations.AreaLocality",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="jobs",
    )
    city = models.CharField(max_length=100, db_index=True)
    district = models.CharField(max_length=120, blank=True, default="", db_index=True)
    state = models.CharField(max_length=100, db_index=True)
    country = models.CharField(max_length=80, default="India")
    area_location = models.CharField(max_length=150, blank=True)
    pin_code = models.CharField(max_length=12, blank=True)
    work_mode = models.CharField(max_length=16, choices=WorkMode.choices, default=WorkMode.ON_SITE)

    min_experience_years = models.PositiveSmallIntegerField(default=0, db_index=True)
    max_experience_years = models.PositiveSmallIntegerField(null=True, blank=True)
    qualification_required = models.CharField(max_length=180, blank=True)
    grade_levels = models.JSONField(default=list, blank=True)

    salary_min = models.PositiveIntegerField(null=True, blank=True)
    salary_max = models.PositiveIntegerField(null=True, blank=True)
    salary_period = models.CharField(max_length=12, choices=SalaryPeriod.choices, default=SalaryPeriod.MONTHLY)
    salary_currency = models.CharField(max_length=8, default="INR")
    is_salary_negotiable = models.BooleanField(default=False)
    hide_salary = models.BooleanField(default=False)

    employment_type = models.CharField(
        max_length=16, choices=EmploymentType.choices, default=EmploymentType.FULL_TIME, db_index=True
    )
    number_of_openings = models.PositiveSmallIntegerField(null=True, blank=True)
    is_immediate_joining = models.BooleanField(default=False, db_index=True)
    has_accommodation = models.BooleanField(default=False)
    has_food = models.BooleanField(default=False)
    interview_mode = models.CharField(max_length=80, blank=True)

    description = models.TextField()
    responsibilities = models.JSONField(default=list, blank=True)
    required_skills = models.JSONField(default=list, blank=True)
    benefits = models.JSONField(default=list, blank=True)
    application_questions = models.JSONField(default=list, blank=True)
    contact_email = models.EmailField(blank=True)
    contact_phone = models.CharField(max_length=30, blank=True)
    application_instructions = models.TextField(blank=True)

    closing_date = models.DateField(null=True, blank=True, db_index=True)
    status = models.CharField(max_length=32, choices=Status.choices, default=Status.DRAFT, db_index=True)
    publishing_mode = models.CharField(
        max_length=32, choices=PublishingMode.choices, default=PublishingMode.RECRUITER, db_index=True
    )
    created_by_role = models.CharField(max_length=32, blank=True, default="")
    moderation_notes = models.TextField(blank=True)
    moderated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="moderated_jobs",
    )
    moderated_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_jobs",
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="published_jobs",
    )
    published_at = models.DateTimeField(null=True, blank=True, db_index=True)
    is_featured = models.BooleanField(default=False)
    confirm_accurate_no_fee = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_featured", "-published_at", "-created_at"]
        indexes = [
            models.Index(fields=["status", "track", "published_at"]),
            models.Index(fields=["city", "state"]),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = generate_unique_slug(Job, self.title)
        super().save(*args, **kwargs)

    @property
    def is_expired(self) -> bool:
        return bool(self.closing_date and self.closing_date < timezone.localdate())

    @property
    def formatted_location(self) -> str:
        """Display formatted location using only available valid parts."""
        parts = []
        area_val = (self.area_ref.name if self.area_ref_id and self.area_ref else self.area_location or "").strip()
        city_val = (self.city_ref.name if self.city_ref_id and self.city_ref else self.city or "").strip()
        dist_val = (self.district_ref.name if self.district_ref_id and self.district_ref else self.district or "").strip()
        state_val = (self.state_ref.name if self.state_ref_id and self.state_ref else self.state or "").strip()
        country_val = (self.country_ref.name if self.country_ref_id and self.country_ref else self.country or "India").strip()

        for val in (area_val, city_val, dist_val, state_val, country_val):
            if val and val.lower() not in {p.lower() for p in parts}:
                parts.append(val)
        return ", ".join(parts)

    def __str__(self):
        return f"{self.title} - {self.organisation.name}"
