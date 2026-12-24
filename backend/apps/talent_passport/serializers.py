from rest_framework import serializers
from .models import TalentPassport, VerificationRecord


class VerificationRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = VerificationRecord
        fields = ["id", "check_type", "label", "notes", "checked_at"]


class TalentPassportSerializer(serializers.ModelSerializer):
    verifications = VerificationRecordSerializer(many=True, read_only=True)
    active_badges = serializers.SerializerMethodField()

    class Meta:
        model = TalentPassport
        fields = [
            "id",
            "headline",
            "demo_video_url",
            "portfolio_url",
            "reference_check_status",
            "reference_summary",
            "updated_at",
            "verifications",
            "active_badges",
        ]
        read_only_fields = ["reference_check_status", "reference_summary", "updated_at"]

    def get_active_badges(self, obj):
        """Returns only genuinely recorded verification labels—never fabricated."""
        badges = []
        user = obj.candidate.user
        if user.is_email_verified:
            badges.append("Email verified")
        if user.is_mobile_verified:
            badges.append("Mobile verified")
        if obj.demo_video_url:
            badges.append("Demo video added")
        for rec in obj.verifications.all():
            if rec.label not in badges:
                badges.append(rec.label)
        return badges
