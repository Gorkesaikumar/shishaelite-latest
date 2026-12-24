from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .teacher_registration_views import (
    AdminAreaViewSet,
    AdminCandidateCommunicationLogView,
    AdminCandidateExportView,
    AdminCandidateNotesView,
    AdminCandidateStatusView,
    AdminCityViewSet,
    CheckDuplicateView,
    CityAreasView,
    CityListView,
    MyTalentProfileView,
    RegistrationOptionsView,
    TeacherRegisterView,
    WithdrawConsentView,
)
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
router.register("admin/cities", AdminCityViewSet, basename="admin-cities")
router.register("admin/areas", AdminAreaViewSet, basename="admin-areas")

urlpatterns = [
    # Public Teacher Talent Network registration endpoints
    path("register/", TeacherRegisterView.as_view(), name="teacher-register"),
    path("registration-options/", RegistrationOptionsView.as_view(), name="registration-options"),
    path("cities/", CityListView.as_view(), name="candidate-cities"),
    path("cities/<uuid:city_id>/areas/", CityAreasView.as_view(), name="candidate-city-areas"),
    path("check-duplicate/", CheckDuplicateView.as_view(), name="candidate-check-duplicate"),
    # Candidate self-service
    path("profile/", MyCandidateProfileView.as_view(), name="candidate-profile"),
    path("me/", MyCandidateProfileView.as_view(), name="candidate-me"),
    path("me/profile/", MyCandidateProfileView.as_view(), name="candidate-me-profile"),
    path("me/talent-profile/", MyTalentProfileView.as_view(), name="candidate-me-talent-profile"),
    path("me/consents/withdraw/", WithdrawConsentView.as_view(), name="candidate-withdraw-consent"),
    path("me/completion/", CandidateCompletionView.as_view(), name="candidate-completion"),
    path("me/dashboard/", CandidateDashboardView.as_view(), name="candidate-dashboard"),
    # Admin / Recruiter candidate management
    path("admin-list/export/", AdminCandidateExportView.as_view(), name="admin-candidates-export"),
    path("admin-list/<uuid:pk>/status/", AdminCandidateStatusView.as_view(), name="admin-candidate-status"),
    path("admin-list/<uuid:pk>/notes/", AdminCandidateNotesView.as_view(), name="admin-candidate-notes"),
    path(
        "admin-list/<uuid:pk>/log-communication/",
        AdminCandidateCommunicationLogView.as_view(),
        name="admin-candidate-log-communication",
    ),
    path("", include(router.urls)),
]
