from django.urls import path
from .views import (
    CityAreaListView,
    CountryListView,
    DistrictCityListView,
    PublicLocationSuggestionCreateView,
    StateDistrictListView,
    StateOrUTListView,
)

urlpatterns = [
    path("countries/", CountryListView.as_view(), name="locations-countries"),
    path("states/", StateOrUTListView.as_view(), name="locations-states"),
    path("states/<uuid:state_id>/districts/", StateDistrictListView.as_view(), name="locations-state-districts"),
    path("districts/<uuid:district_id>/cities/", DistrictCityListView.as_view(), name="locations-district-cities"),
    path("cities/<uuid:city_id>/areas/", CityAreaListView.as_view(), name="locations-city-areas"),
    path("suggestions/", PublicLocationSuggestionCreateView.as_view(), name="locations-suggestions-create"),
]
