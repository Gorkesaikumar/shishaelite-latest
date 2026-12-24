from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import AuditLogViewSet, PlatformSettingViewSet, ReportedEmployerViewSet, ReportedJobViewSet

router = DefaultRouter()
router.register("logs", AuditLogViewSet, basename="audit-logs")
router.register("reported-jobs", ReportedJobViewSet, basename="reported-jobs")
router.register("reported-employers", ReportedEmployerViewSet, basename="reported-employers")
router.register("settings", PlatformSettingViewSet, basename="platform-settings")

urlpatterns = [path("", include(router.urls))]
