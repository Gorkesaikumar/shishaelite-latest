from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    AdminCandidateViewSet,
    CandidateCompletionView,
    CandidateDashboardView,
    CandidateDocumentViewSet,
    CandidateEducationViewSet,
    CandidateExperienceViewSet,
    CandidateSkillViewSet,
    JobAlertViewSet,
    MyCandidateProfileView,
)

router = DefaultRouter()
router.register("educations", CandidateEducationViewSet, basename="candidate-educations")
router.register("experiences", CandidateExperienceViewSet, basename="candidate-experiences")
router.register("skills", CandidateSkillViewSet, basename="candidate-skills")
router.register("documents", CandidateDocumentViewSet, basename="candidate-documents")
router.register("alerts", JobAlertViewSet, basename="candidate-alerts")
router.register("admin-list", AdminCandidateViewSet, basename="admin-candidates")

urlpatterns = [
    path("profile/", MyCandidateProfileView.as_view(), name="candidate-profile"),
    path("me/", MyCandidateProfileView.as_view(), name="candidate-me"),
    path("me/profile/", MyCandidateProfileView.as_view(), name="candidate-me-profile"),
    path("me/completion/", CandidateCompletionView.as_view(), name="candidate-completion"),
    path("me/dashboard/", CandidateDashboardView.as_view(), name="candidate-dashboard"),
    path("", include(router.urls)),
]
