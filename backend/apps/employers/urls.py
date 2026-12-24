from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    AdminEmployerViewSet,
    EmployerRecruiterViewSet,
    EmployerRegisterView,
    EmployerVerificationStatusView,
    FeaturedInstitutionsView,
    InstitutionBranchViewSet,
    MyEmployerOrganisationView,
)

router = DefaultRouter()
router.register("branches", InstitutionBranchViewSet, basename="employer-branches")
router.register("recruiters", EmployerRecruiterViewSet, basename="employer-recruiters")
router.register("admin-list", AdminEmployerViewSet, basename="admin-employers")

urlpatterns = [
    path("register/", EmployerRegisterView.as_view(), name="employer-register"),
    path("organisation/", MyEmployerOrganisationView.as_view(), name="employer-organisation"),
    path("verification-status/", EmployerVerificationStatusView.as_view(), name="employer-verification-status"),
    path("featured/", FeaturedInstitutionsView.as_view(), name="featured-institutions"),
    path("", include(router.urls)),
]
