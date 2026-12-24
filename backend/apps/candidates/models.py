import uuid
from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.db import models
from common.validators import validate_document_file, validate_image_file


private_storage = FileSystemStorage(location=settings.PRIVATE_MEDIA_ROOT)


class CandidateProfile(models.Model):
    class Track(models.TextChoices):
        TEACHING = "TEACHING", "Teaching"
        NON_TEACHING = "NON_TEACHING", "Non-Teaching"
        LEADERSHIP = "LEADERSHIP", "Leadership"

    class Visibility(models.TextChoices):
        PRIVATE = "PRIVATE", "Private (Only me)"
        APPLIED_ONLY = "APPLIED_ONLY", "Employers I apply to"
        VERIFIED_EMPLOYERS = "VERIFIED_EMPLOYERS", "Verified ShikshaElite employers"

    class SalaryPeriod(models.TextChoices):
        MONTHLY = "MONTHLY", "Per Month"
        ANNUAL = "ANNUAL", "Per Annum (LPA)"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="candidate_profile")
    primary_category = models.CharField(max_length=24, choices=Track.choices, default=Track.TEACHING)
    current_designation = models.CharField(max_length=150, blank=True)
    total_experience_years = models.DecimalField(max_digits=4, decimal_places=1, default=0)
    current_employer = models.CharField(max_length=180, blank=True)
    preferred_role = models.CharField(max_length=150, blank=True)
    bio = models.TextField(blank=True)
    city = models.CharField(max_length=100, blank=True)
    state = models.CharField(max_length=100, blank=True)

    # Teaching profile
    teaching_subjects = models.JSONField(default=list, blank=True)
    grade_levels = models.JSONField(default=list, blank=True)
    curriculum_boards = models.JSONField(default=list, blank=True)
    languages_known = models.JSONField(default=list, blank=True)
    class_size_experience = models.CharField(max_length=80, blank=True)
    teaching_methodology = models.TextField(blank=True)

    # Non-teaching profile
    non_teaching_department = models.CharField(max_length=120, blank=True)
    job_skills = models.JSONField(default=list, blank=True)
    tools_systems = models.JSONField(default=list, blank=True)
    functional_experience = models.TextField(blank=True)

    # Preferences
    preferred_locations = models.JSONField(default=list, blank=True)
    willing_to_relocate = models.BooleanField(default=False)
    expected_salary_amount = models.PositiveIntegerField(null=True, blank=True)
    expected_salary_period = models.CharField(
        max_length=12, choices=SalaryPeriod.choices, default=SalaryPeriod.MONTHLY
    )
    notice_period_days = models.PositiveIntegerField(default=30)
    availability_status = models.CharField(max_length=60, default="Available")
    job_type_preference = models.CharField(max_length=40, default="FULL_TIME")

    # Privacy & compliance
    profile_visibility = models.CharField(
        max_length=24, choices=Visibility.choices, default=Visibility.APPLIED_ONLY
    )
    consent_employer_access = models.BooleanField(default=True)
    data_export_requested_at = models.DateTimeField(null=True, blank=True)
    deletion_requested_at = models.DateTimeField(null=True, blank=True)

    completeness_score = models.PositiveSmallIntegerField(default=15)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"CandidateProfile({self.user.email})"


class CandidateEducation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(CandidateProfile, on_delete=models.CASCADE, related_name="educations")
    qualification = models.CharField(max_length=120)
    institution = models.CharField(max_length=180)
    completion_year = models.PositiveSmallIntegerField(null=True, blank=True)
    subject_specialisation = models.CharField(max_length=150, blank=True)
    is_teacher_training = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-completion_year", "-created_at"]


class CandidateExperience(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(CandidateProfile, on_delete=models.CASCADE, related_name="experiences")
    employer_name = models.CharField(max_length=180)
    role_title = models.CharField(max_length=150)
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    is_current = models.BooleanField(default=False)
    employment_type = models.CharField(max_length=40, default="FULL_TIME")
    responsibilities = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_current", "-start_date"]


class CandidateDocument(models.Model):
    class DocType(models.TextChoices):
        RESUME = "RESUME", "Resume / CV"
        PHOTO = "PHOTO", "Candidate Photograph"
        CERTIFICATE = "CERTIFICATE", "Qualification Certificate"
        PORTFOLIO = "PORTFOLIO", "Portfolio / Work Sample"
        OTHER = "OTHER", "Other Document"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(CandidateProfile, on_delete=models.CASCADE, related_name="documents")
    doc_type = models.CharField(max_length=20, choices=DocType.choices, default=DocType.RESUME)
    title = models.CharField(max_length=150)
    file = models.FileField(
        upload_to="candidate_docs/%Y/%m/",
        storage=private_storage,
    )
    original_filename = models.CharField(max_length=255)
    file_size = models.PositiveIntegerField(default=0)
    is_primary_resume = models.BooleanField(default=False)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    def clean(self):
        super().clean()
        if self.file:
            if self.doc_type == self.DocType.PHOTO:
                validate_image_file(self.file)
            else:
                validate_document_file(self.file)

    class Meta:
        ordering = ["-is_primary_resume", "-uploaded_at"]


class JobAlert(models.Model):
    class Frequency(models.TextChoices):
        DAILY = "DAILY", "Daily"
        WEEKLY = "WEEKLY", "Weekly"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(CandidateProfile, on_delete=models.CASCADE, related_name="job_alerts")
    title = models.CharField(max_length=120)
    category = models.CharField(max_length=24, blank=True)
    subject = models.CharField(max_length=120, blank=True)
    location = models.CharField(max_length=120, blank=True)
    frequency = models.CharField(max_length=12, choices=Frequency.choices, default=Frequency.WEEKLY)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)


class CandidateSkill(models.Model):
    class Proficiency(models.TextChoices):
        BEGINNER = "BEGINNER", "Beginner"
        INTERMEDIATE = "INTERMEDIATE", "Intermediate"
        ADVANCED = "ADVANCED", "Advanced"
        EXPERT = "EXPERT", "Expert"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(CandidateProfile, on_delete=models.CASCADE, related_name="skills")
    skill = models.CharField(max_length=100)
    proficiency = models.CharField(
        max_length=20, choices=Proficiency.choices, default=Proficiency.INTERMEDIATE
    )
    years_of_experience = models.PositiveSmallIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("candidate", "skill")
        ordering = ["-years_of_experience", "skill"]

    def __str__(self):
        return f"{self.skill} ({self.proficiency})"
