from django.contrib import admin
from .models import AreaLocality, CityOrTown, Country, District, LocationSuggestion, StateOrUT


@admin.register(Country)
class CountryAdmin(admin.ModelAdmin):
    list_display = ("name", "iso_code", "is_active")
    search_fields = ("name", "iso_code")


@admin.register(StateOrUT)
class StateOrUTAdmin(admin.ModelAdmin):
    list_display = ("name", "location_type", "country", "lgd_code", "is_active", "last_verified_date")
    list_filter = ("location_type", "is_active", "country")
    search_fields = ("name", "lgd_code")


@admin.register(District)
class DistrictAdmin(admin.ModelAdmin):
    list_display = ("name", "state", "lgd_code", "is_active", "last_verified_date")
    list_filter = ("is_active", "state")
    search_fields = ("name", "lgd_code", "state__name")


@admin.register(CityOrTown)
class CityOrTownAdmin(admin.ModelAdmin):
    list_display = ("name", "district", "location_type", "default_pin_code", "is_active")
    list_filter = ("location_type", "is_active", "district__state")
    search_fields = ("name", "district__name", "district__state__name", "default_pin_code")


@admin.register(AreaLocality)
class AreaLocalityAdmin(admin.ModelAdmin):
    list_display = ("name", "city", "pin_code", "is_active")
    list_filter = ("is_active",)
    search_fields = ("name", "city__name", "pin_code")


@admin.register(LocationSuggestion)
class LocationSuggestionAdmin(admin.ModelAdmin):
    list_display = ("entity_type", "requested_name", "status", "submitted_by", "created_at")
    list_filter = ("status", "entity_type")
    search_fields = ("requested_name", "reference_source")
