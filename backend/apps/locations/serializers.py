import re
from rest_framework import serializers
from .models import AreaLocality, CityOrTown, Country, District, LocationSuggestion, StateOrUT

PIN_REGEX = re.compile(r"^\d{6}$")


def normalize_name(value: str) -> str:
    return " ".join((value or "").split())


class CountrySerializer(serializers.ModelSerializer):
    class Meta:
        model = Country
        fields = ["id", "name", "iso_code", "is_active"]


class StateOrUTSerializer(serializers.ModelSerializer):
    country_name = serializers.CharField(source="country.name", read_only=True)
    districts_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = StateOrUT
        fields = [
            "id",
            "country",
            "country_name",
            "name",
            "location_type",
            "lgd_code",
            "source",
            "last_verified_date",
            "is_active",
            "districts_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at", "districts_count"]

    def validate_name(self, value):
        cleaned = normalize_name(value)
        if not cleaned:
            raise serializers.ValidationError("State/UT name is required.")
        return cleaned

    def validate(self, attrs):
        country = attrs.get("country") or getattr(self.instance, "country", None)
        name = attrs.get("name") or getattr(self.instance, "name", "")
        lgd_code = (attrs.get("lgd_code") if "lgd_code" in attrs else getattr(self.instance, "lgd_code", "")) or ""
        lgd_code = lgd_code.strip()
        if country and name:
            qs = StateOrUT.objects.filter(country=country, name__iexact=name)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError({"name": f"'{name}' already exists in {country.name}."})
        if lgd_code:
            qs = StateOrUT.objects.filter(lgd_code__iexact=lgd_code)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError({"lgd_code": f"Administrative code '{lgd_code}' is already in use."})
        return attrs


class DistrictSerializer(serializers.ModelSerializer):
    state_name = serializers.CharField(source="state.name", read_only=True)
    state_type = serializers.CharField(source="state.location_type", read_only=True)
    cities_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = District
        fields = [
            "id",
            "state",
            "state_name",
            "state_type",
            "name",
            "lgd_code",
            "source",
            "last_verified_date",
            "is_active",
            "cities_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at", "cities_count"]

    def validate_name(self, value):
        cleaned = normalize_name(value)
        if not cleaned:
            raise serializers.ValidationError("District name is required.")
        return cleaned

    def validate_lgd_code(self, value):
        return (value or "").strip()

    def validate(self, attrs):
        state = attrs.get("state") or getattr(self.instance, "state", None)
        name = attrs.get("name") or getattr(self.instance, "name", "")
        lgd_code = (attrs.get("lgd_code") if "lgd_code" in attrs else getattr(self.instance, "lgd_code", "")) or ""
        lgd_code = lgd_code.strip()

        if not state:
            raise serializers.ValidationError({"state": "State / Union Territory is required."})
        if not state.is_active and not self.instance:
            raise serializers.ValidationError({"state": "Selected State / Union Territory is inactive."})

        qs = District.objects.filter(state=state, name__iexact=name)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                {"name": f"District '{name}' already exists in {state.name}."}
            )

        if lgd_code:
            code_qs = District.objects.filter(lgd_code__iexact=lgd_code)
            if self.instance:
                code_qs = code_qs.exclude(pk=self.instance.pk)
            if code_qs.exists():
                raise serializers.ValidationError(
                    {"lgd_code": f"Administrative code '{lgd_code}' is already assigned to another district."}
                )
        return attrs


class CityOrTownSerializer(serializers.ModelSerializer):
    district_name = serializers.CharField(source="district.name", read_only=True)
    state_id = serializers.UUIDField(source="district.state.id", read_only=True)
    state_name = serializers.CharField(source="district.state.name", read_only=True)
    areas_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = CityOrTown
        fields = [
            "id",
            "district",
            "district_name",
            "state_id",
            "state_name",
            "name",
            "location_type",
            "alternative_names",
            "default_pin_code",
            "lgd_code",
            "source",
            "last_verified_date",
            "is_active",
            "areas_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at", "areas_count"]

    def validate_name(self, value):
        cleaned = normalize_name(value)
        if not cleaned:
            raise serializers.ValidationError("City / Town name is required.")
        return cleaned

    def validate_default_pin_code(self, value):
        cleaned = (value or "").strip()
        if cleaned and not PIN_REGEX.match(cleaned):
            raise serializers.ValidationError("PIN code must be a valid 6-digit Indian postal code.")
        return cleaned

    def validate_lgd_code(self, value):
        return (value or "").strip()

    def validate(self, attrs):
        district = attrs.get("district") or getattr(self.instance, "district", None)
        name = attrs.get("name") or getattr(self.instance, "name", "")
        lgd_code = (attrs.get("lgd_code") if "lgd_code" in attrs else getattr(self.instance, "lgd_code", "")) or ""
        lgd_code = lgd_code.strip()

        if not district:
            raise serializers.ValidationError({"district": "District is required."})

        # Optional cross-check if caller also sent state_id / state
        raw_state = self.initial_data.get("state") or self.initial_data.get("state_id")
        if raw_state and str(district.state_id) != str(raw_state):
            raise serializers.ValidationError(
                {"district": "Selected district does not belong to the selected State / Union Territory."}
            )

        qs = CityOrTown.objects.filter(district=district, name__iexact=name)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                {"name": f"'{name}' already exists in {district.name} district."}
            )

        if lgd_code:
            code_qs = CityOrTown.objects.filter(lgd_code__iexact=lgd_code)
            if self.instance:
                code_qs = code_qs.exclude(pk=self.instance.pk)
            if code_qs.exists():
                raise serializers.ValidationError(
                    {"lgd_code": f"Administrative code '{lgd_code}' is already assigned to another city/town."}
                )
        return attrs


class AreaLocalitySerializer(serializers.ModelSerializer):
    city_name = serializers.CharField(source="city.name", read_only=True)
    district_id = serializers.UUIDField(source="city.district.id", read_only=True)
    district_name = serializers.CharField(source="city.district.name", read_only=True)
    state_id = serializers.UUIDField(source="city.district.state.id", read_only=True)
    state_name = serializers.CharField(source="city.district.state.name", read_only=True)

    class Meta:
        model = AreaLocality
        fields = [
            "id",
            "city",
            "city_name",
            "district_id",
            "district_name",
            "state_id",
            "state_name",
            "name",
            "pin_code",
            "source",
            "last_verified_date",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def validate_name(self, value):
        cleaned = normalize_name(value)
        if not cleaned:
            raise serializers.ValidationError("Area / Locality name is required.")
        return cleaned

    def validate_pin_code(self, value):
        cleaned = (value or "").strip()
        if cleaned and not PIN_REGEX.match(cleaned):
            raise serializers.ValidationError("PIN code must be a valid 6-digit Indian postal code.")
        return cleaned

    def validate(self, attrs):
        city = attrs.get("city") or getattr(self.instance, "city", None)
        name = attrs.get("name") or getattr(self.instance, "name", "")
        if not city:
            raise serializers.ValidationError({"city": "City / Town is required."})

        raw_district = self.initial_data.get("district") or self.initial_data.get("district_id")
        if raw_district and str(city.district_id) != str(raw_district):
            raise serializers.ValidationError(
                {"city": "Selected city/town does not belong to the selected district."}
            )
        raw_state = self.initial_data.get("state") or self.initial_data.get("state_id")
        if raw_state and str(city.district.state_id) != str(raw_state):
            raise serializers.ValidationError(
                {"city": "Selected city/town does not belong to the selected State / Union Territory."}
            )

        qs = AreaLocality.objects.filter(city=city, name__iexact=name)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                {"name": f"Area '{name}' already exists in {city.name}."}
            )
        return attrs


class LocationSuggestionSerializer(serializers.ModelSerializer):
    state_name = serializers.CharField(source="state.name", read_only=True, default="")
    district_name = serializers.CharField(source="district.name", read_only=True, default="")
    city_name = serializers.CharField(source="city.name", read_only=True, default="")
    submitted_by_name = serializers.CharField(source="submitted_by.full_name", read_only=True, default="")
    submitted_by_email = serializers.CharField(source="submitted_by.email", read_only=True, default="")
    reviewed_by_name = serializers.CharField(source="reviewed_by.full_name", read_only=True, default="")

    class Meta:
        model = LocationSuggestion
        fields = [
            "id",
            "entity_type",
            "requested_name",
            "location_type",
            "pin_code",
            "state",
            "state_name",
            "district",
            "district_name",
            "city",
            "city_name",
            "reference_source",
            "notes",
            "submitted_by",
            "submitted_by_name",
            "submitted_by_email",
            "status",
            "reviewed_by",
            "reviewed_by_name",
            "reviewed_at",
            "review_notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "submitted_by",
            "status",
            "reviewed_by",
            "reviewed_at",
            "review_notes",
            "created_at",
            "updated_at",
        ]

    def validate_requested_name(self, value):
        cleaned = normalize_name(value)
        if not cleaned:
            raise serializers.ValidationError("Requested location name is required.")
        return cleaned

    def validate_pin_code(self, value):
        cleaned = (value or "").strip()
        if cleaned and not PIN_REGEX.match(cleaned):
            raise serializers.ValidationError("PIN code must be a valid 6-digit Indian postal code.")
        return cleaned

    def validate(self, attrs):
        entity_type = attrs.get("entity_type")
        state = attrs.get("state")
        district = attrs.get("district")
        city = attrs.get("city")

        if entity_type == LocationSuggestion.EntityType.DISTRICT and not state:
            raise serializers.ValidationError({"state": "State / UT is required when suggesting a district."})
        if entity_type == LocationSuggestion.EntityType.CITY:
            if not district:
                raise serializers.ValidationError({"district": "District is required when suggesting a city/town."})
            if state and district.state_id != state.id:
                raise serializers.ValidationError({"district": "District does not belong to selected State / UT."})
            if not state:
                attrs["state"] = district.state
        if entity_type == LocationSuggestion.EntityType.AREA:
            if not city:
                raise serializers.ValidationError({"city": "City / Town is required when suggesting an area."})
            if district and city.district_id != district.id:
                raise serializers.ValidationError({"city": "City does not belong to selected district."})
            if not district:
                attrs["district"] = city.district
            if not state:
                attrs["state"] = city.district.state
        return attrs


class LocationSuggestionReviewSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=["APPROVE", "REJECT"])
    review_notes = serializers.CharField(required=False, allow_blank=True, default="")
