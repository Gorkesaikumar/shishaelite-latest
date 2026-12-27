import uuid
from django.conf import settings
from django.db import models, transaction
from django.utils import timezone
from common.storage import PrivateFileSystemStorage
from common.validators import validate_document_file, validate_image_file


private_storage = PrivateFileSystemStorage()


class CandidateSequence(models.Model):
    """Concurrency-safe yearly counter for non-editable Candidate IDs (SE-YYYY-00001)."""

    year = models.PositiveSmallIntegerField(primary_key=True)
    last_number = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def next_candidate_code(cls, year: int | None = None) -> str:
        target_year = year or max(timezone.now().year, 2027)
        with transaction.atomic():
            seq, _ = cls.objects.select_for_update().get_or_create(
                year=target_year, defaults={"last_number": 0}
            )
            seq.last_number += 1
            seq.save(update_fields=["last_number", "updated_at"])
            return f"SE-{target_year}-{seq.last_number:05d}"

    def __str__(self):
        return f"SE-{self.year} -> {self.last_number:05d}"


class City(models.Model):
    """Admin-managed Indian city master for teacher location preferences."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=120, unique=True, db_index=True)
    state = models.CharField(max_length=100, blank=True, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    is_featured = models.BooleanField(default=False)
    display_order = models.PositiveIntegerField(default=100)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_order", "name"]
        verbose_name_plural = "Cities"

    def __str__(self):
        return f"{self.name} ({self.state})" if self.state else self.name


class Area(models.Model):
    """Admin-managed locality/area mapped to a City."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    city = models.ForeignKey(City, on_delete=models.CASCADE, related_name="areas")
    name = models.CharField(max_length=120, db_index=True)
    zone = models.CharField(max_length=60, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    display_order = models.PositiveIntegerField(default=100)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_order", "name"]
        unique_together = ("city", "name")

    def __str__(self):
        return f"{self.name}, {self.city.name}"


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

    class CandidateCategory(models.TextChoices):
        FRESHER = "FRESHER", "Fresher"
        EXPERIENCED = "EXPERIENCED", "Experienced"

    class Gender(models.TextChoices):
        MALE = "MALE", "Male"
        FEMALE = "FEMALE", "Female"
        OTHER = "OTHER", "Other"
        PREFER_NOT_TO_SAY = "PREFER_NOT_TO_SAY", "Prefer not to say"

    class WorkflowStatus(models.TextChoices):
        REGISTERED = "REGISTERED", "Registered"
        VERIFICATION_PENDING = "VERIFICATION_PENDING", "Verification Pending"
        VERIFIED = "VERIFIED", "Verified"
        SHORTLISTED = "SHORTLISTED", "Shortlisted"
        INTERVIEW_SCHEDULED = "INTERVIEW_SCHEDULED", "Interview Scheduled"
        SELECTED = "SELECTED", "Selected"
        PLACED = "PLACED", "Placed"
        ON_HOLD = "ON_HOLD", "On Hold"
        REJECTED = "REJECTED", "Rejected"
        NOT_INTERESTED = "NOT_INTERESTED", "Not Interested"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate_code = models.CharField(max_length=24, unique=True, null=True, blank=True, db_index=True)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="candidate_profile")
    primary_category = models.CharField(max_length=24, choices=Track.choices, default=Track.TEACHING)
    candidate_category = models.CharField(
        max_length=16, choices=CandidateCategory.choices, blank=True, db_index=True
    )
    date_of_birth = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=24, choices=Gender.choices, blank=True)
    whatsapp_number = models.CharField(max_length=20, blank=True, db_index=True)
    linkedin_url = models.URLField(max_length=300, blank=True)
    status = models.CharField(
        max_length=28,
        choices=WorkflowStatus.choices,
        default=WorkflowStatus.REGISTERED,
        db_index=True,
    )
    assigned_recruiter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_candidates",
    )

    # Experienced summary fields (conditional on candidate_category == EXPERIENCED)
    total_experience_range = models.CharField(max_length=32, blank=True, db_index=True)
    previous_institution = models.CharField(max_length=180, blank=True)
    previous_designation = models.CharField(max_length=120, blank=True)
    classes_previously_taught = models.JSONField(default=list, blank=True)
    subjects_previously_taught = models.JSONField(default=list, blank=True)
    last_drawn_salary = models.PositiveIntegerField(null=True, blank=True)
    reason_for_leaving = models.TextField(blank=True)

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
    class MarksScale(models.TextChoices):
        PERCENTAGE = "PERCENTAGE", "Percentage"
        CGPA = "CGPA", "CGPA"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(CandidateProfile, on_delete=models.CASCADE, related_name="educations")
    highest_qualification = models.CharField(max_length=80, blank=True)
    qualification = models.CharField(max_length=120)
    institution = models.CharField(max_length=180)
    completion_year = models.PositiveSmallIntegerField(null=True, blank=True)
    subject_specialisation = models.CharField(max_length=150, blank=True)
    marks_value = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    marks_scale = models.CharField(max_length=16, choices=MarksScale.choices, blank=True)
    pg_degree = models.CharField(max_length=120, blank=True)
    pg_specialization = models.CharField(max_length=150, blank=True)
    pg_institution = models.CharField(max_length=180, blank=True)
    pg_year = models.PositiveSmallIntegerField(null=True, blank=True)
    additional_certifications = models.TextField(blank=True)
    is_teacher_training = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-completion_year", "-created_at"]


class TeachingQualification(models.Model):
    """Single consolidated teaching qualification (B.Ed / D.El.Ed) record per candidate."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.OneToOneField(
        CandidateProfile, on_delete=models.CASCADE, related_name="teaching_qualification"
    )
    qualification_status = models.CharField(max_length=60, db_index=True)
    qualification_name = models.CharField(max_length=150, blank=True)
    institution = models.CharField(max_length=180, blank=True)
    completion_year = models.PositiveSmallIntegerField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.candidate.user.email} - {self.qualification_status}"


class EligibilityCertificate(models.Model):
    """Normalized CTET / KSET / UGC NET / JRF / State TET certificates."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(
        CandidateProfile, on_delete=models.CASCADE, related_name="eligibility_certificates"
    )
    certificate_type = models.CharField(max_length=40, db_index=True)
    subject = models.CharField(max_length=120, blank=True)
    year = models.PositiveSmallIntegerField(null=True, blank=True)
    score_or_validity = models.CharField(max_length=120, blank=True)
    other_details = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-year", "certificate_type"]


class CareerPreference(models.Model):
    """Shared career and job preferences captured once for Freshers and Experienced."""

    class Relocation(models.TextChoices):
        YES = "YES", "Yes"
        NO = "NO", "No"
        DEPENDS = "DEPENDS", "Depends on location and salary"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.OneToOneField(
        CandidateProfile, on_delete=models.CASCADE, related_name="career_preference"
    )
    opportunities_interested_in = models.JSONField(default=list, blank=True)
    preferred_subjects = models.JSONField(default=list, blank=True)
    preferred_curricula = models.JSONField(default=list, blank=True)
    willing_to_relocate = models.CharField(
        max_length=16, choices=Relocation.choices, default=Relocation.YES
    )
    expected_monthly_salary = models.PositiveIntegerField(null=True, blank=True, db_index=True)
    joining_availability = models.CharField(max_length=40, blank=True, db_index=True)
    languages_known = models.JSONField(default=list, blank=True)
    additional_info = models.TextField(blank=True)
    updated_at = models.DateTimeField(auto_now=True)


class CandidateLocationPreference(models.Model):
    """Structured city + area preference record (max 5 cities, max 5 areas per city)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(
        CandidateProfile, on_delete=models.CASCADE, related_name="location_preferences"
    )
    city = models.ForeignKey(
        City, on_delete=models.SET_NULL, null=True, blank=True, related_name="candidate_preferences"
    )
    other_city_name = models.CharField(max_length=120, blank=True)
    areas = models.ManyToManyField(Area, blank=True, related_name="candidate_preferences")
    any_area = models.BooleanField(default=False)
    other_area_text = models.CharField(max_length=180, blank=True)
    priority_order = models.PositiveSmallIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["priority_order", "created_at"]


class CandidateConsent(models.Model):
    """Immutable-history consent record with exact text, version, timestamp & withdrawal."""

    class ConsentType(models.TextChoices):
        DECLARATION = "DECLARATION", "Candidate Declaration"
        RECRUITMENT_PROCESSING = "RECRUITMENT_PROCESSING", "Recruitment Communication Consent"
        CONTACT_PERMISSION = "CONTACT_PERMISSION", "Contact Permission"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(CandidateProfile, on_delete=models.CASCADE, related_name="consents")
    consent_type = models.CharField(max_length=32, choices=ConsentType.choices, db_index=True)
    consent_text = models.TextField()
    consent_version = models.CharField(max_length=32)
    accepted = models.BooleanField(default=True)
    accepted_at = models.DateTimeField(default=timezone.now)
    withdrawn_at = models.DateTimeField(null=True, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)

    class Meta:
        ordering = ["-accepted_at"]


class CandidateStatusHistory(models.Model):
    """Audit trail of every candidate status transition."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(
        CandidateProfile, on_delete=models.CASCADE, related_name="status_history"
    )
    previous_status = models.CharField(max_length=28, blank=True)
    new_status = models.CharField(max_length=28, db_index=True)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    reason = models.TextField(blank=True)
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-changed_at"]


class RecruiterNote(models.Model):
    """Private internal recruiter notes and follow-ups on a candidate."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(
        CandidateProfile, on_delete=models.CASCADE, related_name="recruiter_notes"
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="authored_notes"
    )
    assigned_recruiter = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="note_followups"
    )
    note = models.TextField()
    follow_up_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class CandidateActivityLog(models.Model):
    """Chronological activity history (registration, edits, communications, exports)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(
        CandidateProfile, on_delete=models.CASCADE, related_name="activity_logs"
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    action = models.CharField(max_length=60, db_index=True)
    summary = models.CharField(max_length=255)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class CandidateExperience(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(CandidateProfile, on_delete=models.CASCADE, related_name="experiences")
    employer_name = models.CharField(max_length=180)
    role_title = models.CharField(max_length=150)
    location = models.CharField(max_length=150, blank=True, default="")
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    is_current = models.BooleanField(default=False)
    employment_type = models.CharField(max_length=40, default="FULL_TIME")
    responsibilities = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_current", models.F("start_date").desc(nulls_last=True), "-created_at"]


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
    content_type = models.CharField(max_length=100, blank=True)
    version = models.PositiveSmallIntegerField(default=1)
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
