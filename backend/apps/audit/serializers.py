from rest_framework import serializers
from .models import AuditLog, PlatformSetting, ReportedEmployer, ReportedJob


class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditLog
        fields = "__all__"


class ReportedJobSerializer(serializers.ModelSerializer):
    job_title = serializers.CharField(source="job.title", read_only=True)

    class Meta:
        model = ReportedJob
        fields = "__all__"
        read_only_fields = ["reporter", "status", "resolution_notes", "resolved_at"]


class ReportedEmployerSerializer(serializers.ModelSerializer):
    organisation_name = serializers.CharField(source="organisation.name", read_only=True)

    class Meta:
        model = ReportedEmployer
        fields = "__all__"
        read_only_fields = ["reporter", "status", "resolution_notes", "resolved_at"]


class PlatformSettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = PlatformSetting
        fields = "__all__"
