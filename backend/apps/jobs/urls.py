from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import AdminJobModerationViewSet, EmployerJobViewSet, PublicJobViewSet

router = DefaultRouter()
router.register("employer", EmployerJobViewSet, basename="employer-jobs")
router.register("admin-moderation", AdminJobModerationViewSet, basename="admin-jobs")
router.register("", PublicJobViewSet, basename="public-jobs")

urlpatterns = [path("", include(router.urls))]
