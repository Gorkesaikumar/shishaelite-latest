from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    AdminAreaLocalityViewSet,
    AdminCityOrTownViewSet,
    AdminDistrictViewSet,
    AdminLocationExportView,
    AdminLocationImportView,
    AdminLocationStatsView,
    AdminLocationSuggestionViewSet,
    AdminStateOrUTViewSet,
)

router = DefaultRouter()
router.register("states", AdminStateOrUTViewSet, basename="admin-locations-states")
router.register("districts", AdminDistrictViewSet, basename="admin-locations-districts")
router.register("cities", AdminCityOrTownViewSet, basename="admin-locations-cities")
router.register("areas", AdminAreaLocalityViewSet, basename="admin-locations-areas")
router.register("suggestions", AdminLocationSuggestionViewSet, basename="admin-locations-suggestions")

urlpatterns = [
    path("stats/", AdminLocationStatsView.as_view(), name="admin-locations-stats"),
    path("export/", AdminLocationExportView.as_view(), name="admin-locations-export"),
    path("import/", AdminLocationImportView.as_view(), name="admin-locations-import"),
    path("", include(router.urls)),
]
