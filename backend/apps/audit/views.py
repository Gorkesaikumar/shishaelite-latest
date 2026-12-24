from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from common.permissions import IsPlatformAdmin
from .models import AuditLog, PlatformSetting, ReportedEmployer, ReportedJob
from .serializers import (
    AuditLogSerializer,
    PlatformSettingSerializer,
    ReportedEmployerSerializer,
    ReportedJobSerializer,
)
from .services import log_audit_event


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AuditLog.objects.select_related("actor").all()
    serializer_class = AuditLogSerializer
    permission_classes = [IsPlatformAdmin]
    filterset_fields = ["action", "target_type"]
    search_fields = ["actor_email", "action", "target_type", "target_id"]


class ReportedJobViewSet(viewsets.ModelViewSet):
    queryset = ReportedJob.objects.select_related("job", "reporter").all()
    serializer_class = ReportedJobSerializer

    def get_permissions(self):
        if self.action == "create":
            return [AllowAny()]
        return [IsPlatformAdmin()]

    def perform_create(self, serializer):
        reporter = self.request.user if self.request.user.is_authenticated else None
        report = serializer.save(reporter=reporter)
        log_audit_event(
            actor=reporter,
            action="JOB_REPORTED",
            target_type="Job",
            target_id=str(report.job_id),
            metadata={"reason": report.reason},
        )

    @action(detail=True, methods=["post"], permission_classes=[IsPlatformAdmin])
    def resolve(self, request, pk=None):
        report = self.get_object()
        report.status = request.data.get("status", ReportedJob.Status.RESOLVED)
        report.resolution_notes = request.data.get("resolution_notes", "")
        report.resolved_at = timezone.now()
        report.save(update_fields=["status", "resolution_notes", "resolved_at"])
        log_audit_event(
            actor=request.user,
            action="JOB_REPORT_RESOLVED",
            target_type="ReportedJob",
            target_id=str(report.id),
        )
        return Response(ReportedJobSerializer(report).data)


class ReportedEmployerViewSet(viewsets.ModelViewSet):
    queryset = ReportedEmployer.objects.select_related("organisation", "reporter").all()
    serializer_class = ReportedEmployerSerializer

    def get_permissions(self):
        if self.action == "create":
            return [AllowAny()]
        return [IsPlatformAdmin()]

    def perform_create(self, serializer):
        reporter = self.request.user if self.request.user.is_authenticated else None
        serializer.save(reporter=reporter)


class PlatformSettingViewSet(viewsets.ModelViewSet):
    queryset = PlatformSetting.objects.all()
    serializer_class = PlatformSettingSerializer
    permission_classes = [IsPlatformAdmin]
