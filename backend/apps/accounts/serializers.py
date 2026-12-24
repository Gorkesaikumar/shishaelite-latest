import re
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from .models import User, UserSession


class UserSerializer(serializers.ModelSerializer):
    organisation_id = serializers.SerializerMethodField()
    organisation_status = serializers.SerializerMethodField()
    organisation_name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "full_name",
            "mobile_number",
            "role",
            "preferred_language",
            "is_email_verified",
            "is_mobile_verified",
            "is_staff",
            "is_superuser",
            "consent_accepted",
            "date_joined",
            "last_login",
            "organisation_id",
            "organisation_status",
            "organisation_name",
        ]
        read_only_fields = [
            "id",
            "role",
            "is_email_verified",
            "is_mobile_verified",
            "is_staff",
            "is_superuser",
            "date_joined",
            "last_login",
        ]

    def _get_membership(self, obj):
        if obj.role not in (User.Role.EMPLOYER_OWNER, User.Role.EMPLOYER_RECRUITER):
            return None
        return obj.employer_memberships.select_related("organisation").filter(is_active=True).first()

    def get_organisation_id(self, obj):
        m = self._get_membership(obj)
        return str(m.organisation_id) if m else None

    def get_organisation_status(self, obj):
        m = self._get_membership(obj)
        return m.organisation.verification_status if m else None

    def get_organisation_name(self, obj):
        m = self._get_membership(obj)
        return m.organisation.name if m else None


class CandidateRegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    mobile_number = serializers.CharField(max_length=20)
    password = serializers.CharField(write_only=True, min_length=8)
    consent_accepted = serializers.BooleanField()
    preferred_category = serializers.ChoiceField(
        choices=["TEACHING", "NON_TEACHING", "LEADERSHIP"],
        required=False,
        default="TEACHING",
    )

    def validate_email(self, value):
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate_mobile_number(self, value):
        digits = re.sub(r"\D", "", value or "")
        if len(digits) < 10 or len(digits) > 15:
            raise serializers.ValidationError("Enter a valid mobile number (10 to 15 digits).")
        return digits[-10:] if len(digits) == 12 and digits.startswith("91") else digits

    def validate_consent_accepted(self, value):
        if not value:
            raise serializers.ValidationError("You must accept the privacy policy and terms to register.")
        return value

    def validate_password(self, value):
        validate_password(value)
        return value


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)


class OTPRequestSerializer(serializers.Serializer):
    target = serializers.CharField(max_length=150)
    purpose = serializers.ChoiceField(
        choices=["REGISTRATION", "LOGIN", "MOBILE_VERIFY", "EMAIL_VERIFY", "PASSWORD_RESET"],
        default="MOBILE_VERIFY",
    )


class OTPVerifySerializer(serializers.Serializer):
    target = serializers.CharField(max_length=150)
    purpose = serializers.ChoiceField(
        choices=["REGISTRATION", "LOGIN", "MOBILE_VERIFY", "EMAIL_VERIFY", "PASSWORD_RESET"],
        default="MOBILE_VERIFY",
    )
    code = serializers.CharField(max_length=10)


class EmailVerifySerializer(serializers.Serializer):
    email = serializers.EmailField(required=False)
    code = serializers.CharField(max_length=10)


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    email = serializers.EmailField()
    code = serializers.CharField(max_length=10)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_new_password(self, value):
        validate_password(value)
        return value


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_new_password(self, value):
        validate_password(value)
        return value


class UserSessionSerializer(serializers.ModelSerializer):
    is_current = serializers.SerializerMethodField()

    class Meta:
        model = UserSession
        fields = [
            "id",
            "device_name",
            "device_type",
            "browser",
            "operating_system",
            "created_at",
            "last_activity_at",
            "expires_at",
            "is_active",
            "is_current",
        ]

    def get_is_current(self, obj):
        current_jti_hash = self.context.get("current_jti_hash")
        return bool(current_jti_hash and obj.refresh_token_jti_hash == current_jti_hash)


class AdminUserCreateSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    mobile_number = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    role = serializers.ChoiceField(choices=["SUPER_ADMIN", "ADMIN", "MODERATOR", "RECRUITER"])
    password = serializers.CharField(write_only=True, min_length=8)

    def validate_email(self, value):
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate_password(self, value):
        validate_password(value)
        return value

