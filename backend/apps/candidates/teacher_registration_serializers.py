import re
from datetime import date
from django.conf import settings
from django.utils import timezone
from rest_framework import serializers

from apps.accounts.models import User
from .constants import (
    MAX_AREAS_PER_CITY,
    MAX_PREFERRED_CITIES,
    MAX_RESUME_SIZE_BYTES,
)
from .models import (
    Area,
    CandidateActivityLog,
    CandidateConsent,
    CandidateDocument,
    CandidateEducation,
    CandidateExperience,
    CandidateLocationPreference,
    CandidateProfile,
    CandidateStatusHistory,
    CareerPreference,
    City,
    EligibilityCertificate,
    RecruiterNote,
    TeachingQualification,
)

INDIAN_MOBILE_RE = re.compile(r"^(?:\+91[\-\s]?|0)?[6-9]\d{9}$")


def normalize_indian_mobile(value: str) -> str:
    cleaned = re.sub(r"[\s\-]", "", value or "")
    if cleaned.startswith("+91"):
        cleaned = cleaned[3:]
    elif cleaned.startswith("0") and len(cleaned) == 11:
        cleaned = cleaned[1:]
    return cleaned


def validate_indian_mobile(value: str) -> str:
    if not value or not INDIAN_MOBILE_RE.match(value.strip()):
        raise serializers.ValidationError(
            "Enter a valid 10-digit Indian mobile number (starting with 6–9)."
        )
    return normalize_indian_mobile(value)


def validate_pdf_resume(file_obj):
    if not file_obj:
        raise serializers.ValidationError("Please upload your updated resume in PDF format.")
    name = (file_obj.name or "").lower()
    if not name.endswith(".pdf"):
        raise serializers.ValidationError("Only PDF resumes are accepted.")
    content_type = (getattr(file_obj, "content_type", "") or "").lower()
    if content_type and content_type not in ("application/pdf", "application/x-pdf", "application/octet-stream"):
        raise serializers.ValidationError("Only PDF resumes are accepted.")
    max_bytes = getattr(settings, "MAX_RESUME_SIZE_BYTES", MAX_RESUME_SIZE_BYTES)
    if file_obj.size > max_bytes:
        raise serializers.ValidationError("Resume file size cannot exceed 2 MB.")
    # Verify actual PDF header magic bytes
    pos = file_obj.tell()
    header = file_obj.read(5)
    file_obj.seek(pos)
    if header != b"%PDF-":
        raise serializers.ValidationError("Uploaded file is not a valid PDF document.")
    return file_obj


class AreaSerializer(serializers.ModelSerializer):
    city_name = serializers.CharField(source="city.name", read_only=True)

    class Meta:
        model = Area
        fields = ["id", "city", "city_name", "name", "zone", "is_active", "display_order"]


class CitySerializer(serializers.ModelSerializer):
    areas_count = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = City
        fields = [
            "id",
            "name",
            "state",
            "is_active",
            "is_featured",
            "display_order",
            "areas_count",
        ]


class TeachingQualificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = TeachingQualification
        fields = [
            "id",
            "qualification_status",
            "qualification_name",
            "institution",
            "completion_year",
            "updated_at",
        ]


class EligibilityCertificateSerializer(serializers.ModelSerializer):
    class Meta:
        model = EligibilityCertificate
        fields = [
            "id",
            "certificate_type",
            "subject",
            "year",
            "score_or_validity",
            "other_details",
        ]


class CareerPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = CareerPreference
        fields = [
            "id",
            "opportunities_interested_in",
            "preferred_subjects",
            "preferred_curricula",
            "willing_to_relocate",
            "expected_monthly_salary",
            "joining_availability",
            "languages_known",
            "additional_info",
            "updated_at",
        ]


class CandidateLocationPreferenceReadSerializer(serializers.ModelSerializer):
    city_name = serializers.CharField(source="city.name", read_only=True)
    area_details = AreaSerializer(source="areas", many=True, read_only=True)

    class Meta:
        model = CandidateLocationPreference
        fields = [
            "id",
            "city",
            "city_name",
            "other_city_name",
            "areas",
            "area_details",
            "any_area",
            "other_area_text",
            "priority_order",
        ]


class CandidateConsentSerializer(serializers.ModelSerializer):
    class Meta:
        model = CandidateConsent
        fields = [
            "id",
            "consent_type",
            "consent_text",
            "consent_version",
            "accepted",
            "accepted_at",
            "withdrawn_at",
        ]


class CandidateStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(source="changed_by.full_name", read_only=True)

    class Meta:
        model = CandidateStatusHistory
        fields = [
            "id",
            "previous_status",
            "new_status",
            "changed_by",
            "changed_by_name",
            "reason",
            "changed_at",
        ]


class RecruiterNoteSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.full_name", read_only=True)
    assigned_recruiter_name = serializers.CharField(
        source="assigned_recruiter.full_name", read_only=True
    )

    class Meta:
        model = RecruiterNote
        fields = [
            "id",
            "candidate",
            "author",
            "author_name",
            "assigned_recruiter",
            "assigned_recruiter_name",
            "note",
            "follow_up_date",
            "created_at",
        ]
        read_only_fields = ["candidate", "author", "created_at"]


class CandidateActivityLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.full_name", read_only=True)

    class Meta:
        model = CandidateActivityLog
        fields = ["id", "action", "summary", "metadata", "actor_name", "created_at"]


class LocationPreferenceInputSerializer(serializers.Serializer):
    city_id = serializers.UUIDField(required=False, allow_null=True)
    other_city_name = serializers.CharField(required=False, allow_blank=True, default="")
    area_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, default=list
    )
    any_area = serializers.BooleanField(required=False, default=False)
    other_area_text = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if not attrs.get("city_id") and not (attrs.get("other_city_name") or "").strip():
            raise serializers.ValidationError("Select a city or enter an Other City name.")
        area_ids = attrs.get("area_ids") or []
        if not attrs.get("any_area") and len(area_ids) > MAX_AREAS_PER_CITY:
            raise serializers.ValidationError(
                f"You can select a maximum of {MAX_AREAS_PER_CITY} areas per city."
            )
        return attrs


class TeacherRegistrationSerializer(serializers.Serializer):
    # Step 1: Personal Information (+ password for portal account)
    full_name = serializers.CharField(min_length=2, max_length=150)
    date_of_birth = serializers.DateField()
    gender = serializers.ChoiceField(choices=CandidateProfile.Gender.choices)
    email = serializers.EmailField()
    mobile_number = serializers.CharField(max_length=20)
    whatsapp_number = serializers.CharField(max_length=20)
    current_city = serializers.CharField(max_length=120)
    current_state = serializers.CharField(max_length=100)
    linkedin_url = serializers.URLField(required=False, allow_blank=True, default="")
    password = serializers.CharField(min_length=8, write_only=True)

    # Step 2: Candidate Category
    candidate_category = serializers.ChoiceField(
        choices=CandidateProfile.CandidateCategory.choices
    )

    # Step 3: Professional Experience (EXPERIENCED only)
    total_experience_range = serializers.CharField(required=False, allow_blank=True, default="")
    previous_institution = serializers.CharField(required=False, allow_blank=True, default="")
    previous_designation = serializers.CharField(required=False, allow_blank=True, default="")
    classes_previously_taught = serializers.ListField(
        child=serializers.CharField(), required=False, default=list
    )
    subjects_previously_taught = serializers.ListField(
        child=serializers.CharField(), required=False, default=list
    )
    last_drawn_salary = serializers.IntegerField(
        required=False, allow_null=True, min_value=0
    )
    reason_for_leaving = serializers.CharField(required=False, allow_blank=True, default="")

    # Step 4: Academic Qualifications & Eligibility (shared once)
    highest_qualification = serializers.CharField(max_length=80)
    university_name = serializers.CharField(max_length=180)
    degree_and_specialization = serializers.CharField(max_length=150)
    passing_year = serializers.IntegerField(min_value=1960, max_value=2035)
    marks_value = serializers.DecimalField(
        max_digits=5, decimal_places=2, min_value=0
    )
    marks_scale = serializers.ChoiceField(choices=CandidateEducation.MarksScale.choices)
    pg_degree = serializers.CharField(required=False, allow_blank=True, default="")
    pg_specialization = serializers.CharField(required=False, allow_blank=True, default="")
    pg_institution = serializers.CharField(required=False, allow_blank=True, default="")
    pg_year = serializers.IntegerField(
        required=False, allow_null=True, min_value=1960, max_value=2035
    )

    teaching_qualification_status = serializers.CharField(max_length=60)
    teaching_qualification_name = serializers.CharField(
        required=False, allow_blank=True, default=""
    )
    teaching_qualification_institution = serializers.CharField(
        required=False, allow_blank=True, default=""
    )
    teaching_qualification_year = serializers.IntegerField(
        required=False, allow_null=True, min_value=1960, max_value=2035
    )
    additional_certifications = serializers.CharField(
        required=False, allow_blank=True, default=""
    )
    eligibility_certificates = serializers.ListField(
        child=serializers.CharField(), min_length=1
    )
    eligibility_certificate_details = serializers.DictField(
        required=False, default=dict
    )

    # Step 5: Career & Job Preferences
    opportunities_interested_in = serializers.ListField(
        child=serializers.CharField(), min_length=1
    )
    preferred_subjects = serializers.ListField(
        child=serializers.CharField(), min_length=1
    )
    preferred_curricula = serializers.ListField(
        child=serializers.CharField(), min_length=1
    )
    location_preferences = serializers.ListField(
        child=LocationPreferenceInputSerializer(), min_length=1
    )
    willing_to_relocate = serializers.ChoiceField(
        choices=CareerPreference.Relocation.choices
    )
    expected_monthly_salary = serializers.IntegerField(min_value=0)
    joining_availability = serializers.CharField(max_length=40)
    languages_known = serializers.ListField(
        child=serializers.CharField(), min_length=1
    )
    additional_info = serializers.CharField(required=False, allow_blank=True, default="")

    # Step 6: Consents (resume validated separately from request.FILES)
    declaration_accepted = serializers.BooleanField()
    recruitment_consent_accepted = serializers.BooleanField()
    contact_permission_accepted = serializers.BooleanField()

    def validate_email(self, value: str) -> str:
        email = value.strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError(
                "An account with this email already exists. Please log in instead."
            )
        return email

    def validate_mobile_number(self, value: str) -> str:
        return validate_indian_mobile(value)

    def validate_whatsapp_number(self, value: str) -> str:
        return validate_indian_mobile(value)

    def validate_date_of_birth(self, value: date) -> date:
        today = timezone.localdate()
        if value >= today:
            raise serializers.ValidationError("Date of birth must be in the past.")
        age = today.year - value.year - ((today.month, today.day) < (value.month, value.day))
        if age < 18 or age > 80:
            raise serializers.ValidationError("Candidate age must be between 18 and 80 years.")
        return value

    def validate_location_preferences(self, value):
        if len(value) > MAX_PREFERRED_CITIES:
            raise serializers.ValidationError(
                f"You can select a maximum of {MAX_PREFERRED_CITIES} preferred cities."
            )
        return value

    def validate(self, attrs):
        # Validate marks scale bounds
        scale = attrs.get("marks_scale")
        marks = attrs.get("marks_value")
        if scale == "PERCENTAGE" and marks is not None and marks > 100:
            raise serializers.ValidationError({"marks_value": "Percentage cannot exceed 100."})
        if scale == "CGPA" and marks is not None and marks > 10:
            raise serializers.ValidationError({"marks_value": "CGPA cannot exceed 10."})

        # Certificate "None" exclusivity rule
        certs = attrs.get("eligibility_certificates") or []
        if "None" in certs and len(certs) > 1:
            attrs["eligibility_certificates"] = ["None"]

        # Conditional Experienced vs Fresher rules
        category = attrs.get("candidate_category")
        if category == CandidateProfile.CandidateCategory.EXPERIENCED:
            errors = {}
            if not (attrs.get("total_experience_range") or "").strip():
                errors["total_experience_range"] = "Total teaching experience is required."
            if not (attrs.get("previous_institution") or "").strip():
                errors["previous_institution"] = "Previous school / institution name is required."
            if not (attrs.get("previous_designation") or "").strip():
                errors["previous_designation"] = "Previous designation is required."
            if not (attrs.get("classes_previously_taught") or []):
                errors["classes_previously_taught"] = "Select at least one class level taught."
            if not (attrs.get("subjects_previously_taught") or []):
                errors["subjects_previously_taught"] = "Select at least one subject previously taught."
            if errors:
                raise serializers.ValidationError(errors)
        else:
            # Ensure experience-only values are NEVER saved for Freshers
            attrs["total_experience_range"] = ""
            attrs["previous_institution"] = ""
            attrs["previous_designation"] = ""
            attrs["classes_previously_taught"] = []
            attrs["subjects_previously_taught"] = []
            attrs["last_drawn_salary"] = None
            attrs["reason_for_leaving"] = ""

        # Required consents
        consent_errors = {}
        if not attrs.get("declaration_accepted"):
            consent_errors["declaration_accepted"] = "You must confirm the declaration."
        if not attrs.get("recruitment_consent_accepted"):
            consent_errors["recruitment_consent_accepted"] = "Recruitment processing consent is required."
        if not attrs.get("contact_permission_accepted"):
            consent_errors["contact_permission_accepted"] = "Contact permission is required."
        if consent_errors:
            raise serializers.ValidationError(consent_errors)

        return attrs
