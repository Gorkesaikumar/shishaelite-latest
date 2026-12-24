from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    AdminApplicationViewSet,
    CandidateApplicationViewSet,
    EmployerApplicationViewSet,
    SavedJobViewSet,
)

router = DefaultRouter()
router.register("my", CandidateApplicationViewSet, basename="candidate-applications")
router.register("saved", SavedJobViewSet, basename="saved-jobs")
router.register("employer", EmployerApplicationViewSet, basename="employer-applications")
router.register("admin-list", AdminApplicationViewSet, basename="admin-applications")

urlpatterns = [path("", include(router.urls))]
