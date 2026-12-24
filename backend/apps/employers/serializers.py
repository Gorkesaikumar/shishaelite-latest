import re
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import URLValidator
from rest_framework import serializers
from apps.accounts.models import User
from .models import EmployerOrganisation, EmployerUser, InstitutionBranch


class InstitutionBranchSerializer(serializers.ModelSerializer):
    class Meta:
        model = InstitutionBranch
        fields = "__all__"
        read_only_fields = ["organisation"]


class EmployerUserSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = EmployerUser
        fields = [
            "id",
            "user",
            "full_name",
            "email",
            "member_role",
            "designation",
            "can_post_jobs",
            "can_manage_applicants",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["user", "created_at"]


class EmployerOrganisationSerializer(serializers.ModelSerializer):
    branches = InstitutionBranchSerializer(many=True, read_only=True)

    class Meta:
        model = EmployerOrganisation
        fields = "__all__"
        read_only_fields = [
            "slug",
            "verification_status",
            "verification_notes",
            "verified_at",
            "verified_by",
            "is_featured",
        ]


class EmployerRegisterSerializer(serializers.Serializer):
    # User fields
    full_name = serializers.CharField(
        max_length=150,
        error_messages={"blank": "Contact person name is required.", "required": "Contact person name is required."},
    )
    email = serializers.EmailField(
        error_messages={
            "blank": "Official email is required.",
            "required": "Official email is required.",
            "invalid": "Please enter a valid email address.",
        }
    )
    mobile_number = serializers.CharField(
        max_length=20,
        error_messages={"blank": "Mobile number is required.", "required": "Mobile number is required."},
    )
    password = serializers.CharField(
        write_only=True,
        min_length=8,
        error_messages={
            "blank": "Password is required.",
            "required": "Password is required.",
            "min_length": "Password must be at least 8 characters.",
        },
    )
    designation = serializers.CharField(max_length=120, required=False, default="Principal / HR")
    # Organisation fields
    institution_name = serializers.CharField(
        max_length=200,
        error_messages={"blank": "Institution name is required.", "required": "Institution name is required."},
    )
    organisation_type = serializers.CharField(
        max_length=80,
        error_messages={"blank": "Organisation type is required.", "required": "Organisation type is required."},
    )
    website = serializers.CharField(required=False, allow_blank=True, max_length=200)
    address = serializers.CharField(
        error_messages={"blank": "Campus address is required.", "required": "Campus address is required."}
    )
    city = serializers.CharField(
        max_length=100,
        error_messages={"blank": "City is required.", "required": "City is required."},
    )
    state = serializers.CharField(
        max_length=100,
        error_messages={"blank": "State is required.", "required": "State is required."},
    )
    pin_code = serializers.CharField(max_length=12, required=False, allow_blank=True)
    curriculum_boards = serializers.ListField(child=serializers.CharField(), required=False, default=list)
    registration_number = serializers.CharField(max_length=120, required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True)
    consent_accepted = serializers.BooleanField()

    def validate_email(self, value):
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate_mobile_number(self, value):
        cleaned = re.sub(r"[\s\-()]", "", value.strip())
        if not re.match(r"^\+?[0-9]{10,15}$", cleaned):
            raise serializers.ValidationError("Please enter a valid mobile number.")
        return cleaned

    def validate_institution_name(self, value):
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Institution name is required.")
        return cleaned

    def validate_website(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            return ""
        if not re.match(r"^https?://", cleaned, re.IGNORECASE):
            cleaned = f"https://{cleaned}"
        validator = URLValidator(schemes=["http", "https"])
        try:
            validator(cleaned)
        except DjangoValidationError:
            raise serializers.ValidationError("Please enter a valid website URL.")
        return cleaned

    def validate_consent_accepted(self, value):
        if not value:
            raise serializers.ValidationError("You must accept the employer terms and privacy policy.")
        return value

    def validate_password(self, value):
        validate_password(value)
        return value

    def validate(self, attrs):
        institution_name = attrs.get("institution_name", "").strip()
        city = attrs.get("city", "").strip()
        reg_no = (attrs.get("registration_number") or "").strip()

        active_statuses = [
            EmployerOrganisation.VerificationStatus.PENDING,
            EmployerOrganisation.VerificationStatus.VERIFIED,
            EmployerOrganisation.VerificationStatus.NEEDS_INFO,
        ]
        if EmployerOrganisation.objects.filter(
            name__iexact=institution_name,
            city__iexact=city,
            verification_status__in=active_statuses,
        ).exists():
            raise serializers.ValidationError(
                {"institution_name": "An institution with this name and city is already registered."}
            )
        if reg_no and EmployerOrganisation.objects.filter(
            registration_number__iexact=reg_no,
            verification_status__in=active_statuses,
        ).exists():
            raise serializers.ValidationError(
                {"registration_number": "An institution with this registration number is already registered."}
            )
        return attrs


class BulkApproveEmployersSerializer(serializers.Serializer):
    """Validates bulk institution approval requests."""

    scope = serializers.ChoiceField(
        choices=[
            ("all_pending", "All Pending"),
            ("filtered_pending", "Filtered Pending"),
            ("selected", "Selected Institutions"),
        ],
        default="all_pending",
    )
    employer_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        default=list,
    )
    search = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    verification_notes = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if attrs.get("scope") == "selected" and not attrs.get("employer_ids"):
            raise serializers.ValidationError({"employer_ids": "Provide at least one institution ID for selected scope."})
        return attrs
