from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from apps.accounts.views import AdminLoginView, EmployerLoginView, LoginView
from apps.applications.views import AdminApplicationViewSet
from apps.audit.signature_views import (
    AuthorizedSignatureDetailView,
    AuthorizedSignaturePreviewView,
    AuthorizedSignatureStatusView,
    AuthorizedSignatureUpdateView,
    AuthorizedSignatureUploadView,
)
from apps.employers.views import AdminEmployerViewSet
from apps.jobs.views import AdminJobModerationViewSet
from rest_framework.routers import DefaultRouter

admin_app_router = DefaultRouter()
admin_app_router.register("applications", AdminApplicationViewSet, basename="admin-applications-alias")


def health_check(_request):
    return JsonResponse({"status": "ok", "service": "shikshaelite-backend"})


urlpatterns = [
    path("health/", health_check, name="health-check"),
    path("django-admin/", admin.site.urls),
    path("admin/", admin.site.urls),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/v1/auth/", include("apps.accounts.urls")),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/v1/candidate/auth/login/", LoginView.as_view(), name="candidate-portal-login"),
    path("api/v1/employer/auth/login/", EmployerLoginView.as_view(), name="employer-portal-login"),
    path("api/v1/admin/auth/login/", AdminLoginView.as_view(), name="admin-portal-login"),
    path("api/v1/taxonomy/", include("apps.taxonomy.urls")),
    path("api/v1/locations/", include("apps.locations.urls")),
    path("api/locations/", include("apps.locations.urls")),
    path("api/v1/admin/locations/", include("apps.locations.admin_urls")),
    path("api/admin/locations/", include("apps.locations.admin_urls")),
    path("api/v1/candidates/", include("apps.candidates.urls")),
    path("api/candidates/", include("apps.candidates.urls")),
    path("api/v1/employers/", include("apps.employers.urls")),
    path("api/v1/institutions/", include("apps.institutions.urls")),
    path("api/v1/jobs/", include("apps.jobs.urls")),
    path("api/jobs/", include("apps.jobs.urls")),
    path("api/v1/applications/", include("apps.applications.urls")),
    path("api/v1/interviews/", include("apps.interviews.urls")),
    path("api/v1/documents/", include("apps.documents.urls")),
    path("api/v1/notifications/", include("apps.notifications.urls")),
    path("api/v1/talent-passport/", include("apps.talent_passport.urls")),
    path("api/v1/content/", include("apps.content.urls")),
    path("api/v1/billing/", include("apps.billing.urls")),
    path("api/v1/agreements/", include("apps.agreements.urls")),
    path("api/v1/admin/talent-network/", include("apps.candidates.talent_analytics_urls")),
    path("api/admin/talent-network/", include("apps.candidates.talent_analytics_urls")),
    path("api/v1/admin/", include("apps.analytics.urls")),
    path(
        "api/admin/jobs/bulk-approve/",
        AdminJobModerationViewSet.as_view({"post": "bulk_approve"}),
        name="admin-jobs-bulk-approve-alias",
    ),
    path(
        "api/admin/jobs/bulk-approve-preview/",
        AdminJobModerationViewSet.as_view({"get": "bulk_approve_preview"}),
        name="admin-jobs-bulk-approve-preview-alias",
    ),
    path(
        "api/admin/employers/bulk-approve/",
        AdminEmployerViewSet.as_view({"post": "bulk_approve"}),
        name="admin-employers-bulk-approve-alias",
    ),
    path(
        "api/admin/employers/bulk-approve-preview/",
        AdminEmployerViewSet.as_view({"get": "bulk_approve_preview"}),
        name="admin-employers-bulk-approve-preview-alias",
    ),
    path("api/admin/settings/signature/", AuthorizedSignatureDetailView.as_view(), name="admin-signature-detail"),
    path("api/admin/settings/signature/upload/", AuthorizedSignatureUploadView.as_view(), name="admin-signature-upload"),
    path("api/admin/settings/signature/update/", AuthorizedSignatureUpdateView.as_view(), name="admin-signature-update"),
    path("api/admin/settings/signature/preview/", AuthorizedSignaturePreviewView.as_view(), name="admin-signature-preview"),
    path("api/admin/settings/signature/status/", AuthorizedSignatureStatusView.as_view(), name="admin-signature-status"),
    path("api/v1/admin/settings/signature/", AuthorizedSignatureDetailView.as_view(), name="v1-admin-signature-detail"),
    path("api/v1/admin/settings/signature/upload/", AuthorizedSignatureUploadView.as_view(), name="v1-admin-signature-upload"),
    path("api/v1/admin/settings/signature/update/", AuthorizedSignatureUpdateView.as_view(), name="v1-admin-signature-update"),
    path("api/v1/admin/settings/signature/preview/", AuthorizedSignaturePreviewView.as_view(), name="v1-admin-signature-preview"),
    path("api/v1/admin/settings/signature/status/", AuthorizedSignatureStatusView.as_view(), name="v1-admin-signature-status"),
    path("api/admin/", include(admin_app_router.urls)),
    path("api/v1/audit/", include("apps.audit.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
