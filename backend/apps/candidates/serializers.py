import mimetypes
import os

from rest_framework import serializers
from .models import (
    CandidateDocument,
    CandidateEducation,
    CandidateExperience,
    CandidateProfile,
    CandidateSkill,
    JobAlert,
)
from .services import get_completion_details


class CandidateEducationSerializer(serializers.ModelSerializer):
    class Meta:
        model = CandidateEducation
        fields = "__all__"
        read_only_fields = ["candidate"]


class CandidateExperienceSerializer(serializers.ModelSerializer):
    class Meta:
        model = CandidateExperience
        fields = "__all__"
        read_only_fields = ["candidate", "created_at", "updated_at"]

    def validate_employer_name(self, value: str) -> str:
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("Company / institution name is required.")
        return cleaned

    def validate_role_title(self, value: str) -> str:
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("Job title / designation is required.")
        return cleaned

    def validate(self, attrs):
        instance = self.instance
        start_date = attrs.get("start_date", instance.start_date if instance else None)
        end_date = attrs.get("end_date", instance.end_date if instance else None)
        is_current = attrs.get("is_current", instance.is_current if instance else False)

        # Require start_date when creating a new experience record via the API
        if instance is None and start_date is None:
            raise serializers.ValidationError({"start_date": "Start date is required."})

        if is_current:
            attrs["end_date"] = None
            end_date = None
        elif start_date and end_date and end_date < start_date:
            raise serializers.ValidationError(
                {"end_date": "End date cannot be earlier than start date."}
            )

        return attrs


class CandidateDocumentSerializer(serializers.ModelSerializer):
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = CandidateDocument
        fields = [
            "id",
            "doc_type",
            "title",
            "original_filename",
            "file_size",
            "is_primary_resume",
            "uploaded_at",
            "download_url",
        ]
        read_only_fields = ["original_filename", "file_size", "uploaded_at", "download_url"]

    def get_download_url(self, obj):
        return f"/api/v1/documents/{obj.id}/download/"


class JobAlertSerializer(serializers.ModelSerializer):
    class Meta:
        model = JobAlert
        fields = "__all__"
        read_only_fields = ["candidate"]


class CandidateSkillSerializer(serializers.ModelSerializer):
    class Meta:
        model = CandidateSkill
        fields = "__all__"
        read_only_fields = ["candidate"]


class CandidateProfileSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    mobile_number = serializers.CharField(source="user.mobile_number", read_only=True)
    is_email_verified = serializers.BooleanField(source="user.is_email_verified", read_only=True)
    is_mobile_verified = serializers.BooleanField(source="user.is_mobile_verified", read_only=True)
    educations = CandidateEducationSerializer(many=True, read_only=True)
    experiences = CandidateExperienceSerializer(many=True, read_only=True)
    skills = CandidateSkillSerializer(many=True, read_only=True)
    documents = CandidateDocumentSerializer(many=True, read_only=True)
    job_alerts = JobAlertSerializer(many=True, read_only=True)

    class Meta:
        model = CandidateProfile
        fields = "__all__"
        read_only_fields = ["user", "completeness_score", "updated_at"]


class AdminCandidateDocumentSerializer(serializers.ModelSerializer):
    """Admin-only document metadata serializer with protected download/preview URLs."""

    content_type = serializers.SerializerMethodField()
    extension = serializers.SerializerMethodField()
    is_previewable = serializers.SerializerMethodField()
    download_url = serializers.SerializerMethodField()
    preview_url = serializers.SerializerMethodField()

    class Meta:
        model = CandidateDocument
        fields = [
            "id",
            "doc_type",
            "title",
            "original_filename",
            "file_size",
            "is_primary_resume",
            "uploaded_at",
            "content_type",
            "extension",
            "is_previewable",
            "download_url",
            "preview_url",
        ]
        read_only_fields = fields

    def get_extension(self, obj):
        _, ext = os.path.splitext(obj.original_filename or "")
        return ext.lstrip(".").upper() or "FILE"

    def get_content_type(self, obj):
        guessed, _ = mimetypes.guess_type(obj.original_filename or "")
        return guessed or "application/octet-stream"

    def get_is_previewable(self, obj):
        ext = self.get_extension(obj)
        return ext in ("PDF", "PNG", "JPG", "JPEG", "WEBP")

    def get_download_url(self, obj):
        return f"/api/v1/candidates/admin-list/{obj.candidate_id}/documents/{obj.id}/download/"

    def get_preview_url(self, obj):
        return f"/api/v1/candidates/admin-list/{obj.candidate_id}/documents/{obj.id}/download/?preview=true"


class AdminCandidateDetailSerializer(serializers.ModelSerializer):
    """Comprehensive admin serializer for /admin/candidates/:candidateId."""

    user_id = serializers.UUIDField(source="user.id", read_only=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    mobile_number = serializers.CharField(source="user.mobile_number", read_only=True)
    is_email_verified = serializers.BooleanField(source="user.is_email_verified", read_only=True)
    is_mobile_verified = serializers.BooleanField(source="user.is_mobile_verified", read_only=True)
    is_active = serializers.BooleanField(source="user.is_active", read_only=True)
    date_joined = serializers.DateTimeField(source="user.date_joined", read_only=True)
    last_login = serializers.DateTimeField(source="user.last_login", read_only=True)

    educations = CandidateEducationSerializer(many=True, read_only=True)
    experiences = CandidateExperienceSerializer(many=True, read_only=True)
    skills = CandidateSkillSerializer(many=True, read_only=True)
    documents = AdminCandidateDocumentSerializer(many=True, read_only=True)
    resume = serializers.SerializerMethodField()
    photo = serializers.SerializerMethodField()
    completion = serializers.SerializerMethodField()
    applications_count = serializers.SerializerMethodField()
    talent_profile = serializers.SerializerMethodField()

    class Meta:
        model = CandidateProfile
        fields = "__all__"
        read_only_fields = ["user", "completeness_score", "updated_at"]

    def get_talent_profile(self, obj):
        from .teacher_registration_serializers import (
            CandidateConsentSerializer,
            CandidateLocationPreferenceReadSerializer,
            CandidateStatusHistorySerializer,
            CareerPreferenceSerializer,
            EligibilityCertificateSerializer,
            RecruiterNoteSerializer,
            TeachingQualificationSerializer,
        )

        return {
            "candidate_code": obj.candidate_code,
            "candidate_category": obj.candidate_category,
            "status": obj.status,
            "teaching_qualification": TeachingQualificationSerializer(
                obj.teaching_qualification
            ).data
            if hasattr(obj, "teaching_qualification")
            else None,
            "eligibility_certificates": EligibilityCertificateSerializer(
                obj.eligibility_certificates.all(), many=True
            ).data,
            "career_preference": CareerPreferenceSerializer(obj.career_preference).data
            if hasattr(obj, "career_preference")
            else None,
            "location_preferences": CandidateLocationPreferenceReadSerializer(
                obj.location_preferences.prefetch_related("areas").select_related("city"),
                many=True,
            ).data,
            "consents": CandidateConsentSerializer(obj.consents.all(), many=True).data,
            "status_history": CandidateStatusHistorySerializer(
                obj.status_history.all(), many=True
            ).data,
            "recruiter_notes": RecruiterNoteSerializer(
                obj.recruiter_notes.all(), many=True
            ).data,
        }

    def _get_primary_resume(self, obj):
        resumes = [d for d in obj.documents.all() if d.doc_type == CandidateDocument.DocType.RESUME]
        if not resumes:
            return None
        primary = next((r for r in resumes if r.is_primary_resume), None)
        return primary or resumes[0]

    def get_resume(self, obj):
        doc = self._get_primary_resume(obj)
        return AdminCandidateDocumentSerializer(doc).data if doc else None

    def get_photo(self, obj):
        photo = next((d for d in obj.documents.all() if d.doc_type == CandidateDocument.DocType.PHOTO), None)
        return AdminCandidateDocumentSerializer(photo).data if photo else None

    def get_applications_count(self, obj):
        annotated = getattr(obj, "applications_count", None)
        if annotated is not None:
            return annotated
        return obj.applications.count()

    def get_completion(self, obj):
        return get_completion_details(obj)
