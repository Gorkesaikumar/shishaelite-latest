import uuid
from django.conf import settings
from django.core.validators import RegexValidator
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower

pin_code_validator = RegexValidator(
    regex=r"^\d{6}$",
    message="PIN code must be a valid 6-digit Indian postal code.",
)


class Country(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=100, unique=True, db_index=True)
    iso_code = models.CharField(max_length=3, unique=True, default="IN")
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "Countries"

    def save(self, *args, **kwargs):
        self.name = " ".join((self.name or "").split())
        self.iso_code = (self.iso_code or "").strip().upper()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class StateOrUT(models.Model):
    class LocationType(models.TextChoices):
        STATE = "STATE", "State"
        UNION_TERRITORY = "UNION_TERRITORY", "Union Territory"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    country = models.ForeignKey(Country, on_delete=models.PROTECT, related_name="states")
    name = models.CharField(max_length=120, db_index=True)
    location_type = models.CharField(
        max_length=20,
        choices=LocationType.choices,
        default=LocationType.STATE,
        db_index=True,
    )
    lgd_code = models.CharField(max_length=20, blank=True, default="", db_index=True)
    source = models.CharField(max_length=200, blank=True, default="LGD (Government of India)")
    last_verified_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "State or Union Territory"
        verbose_name_plural = "States and Union Territories"
        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                "country",
                name="uniq_state_or_ut_name_per_country_ci",
            ),
            models.UniqueConstraint(
                fields=["lgd_code"],
                condition=~Q(lgd_code=""),
                name="uniq_state_lgd_code_nonempty",
            ),
        ]

    def save(self, *args, **kwargs):
        self.name = " ".join((self.name or "").split())
        self.lgd_code = (self.lgd_code or "").strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.get_location_type_display()})"


class District(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    state = models.ForeignKey(StateOrUT, on_delete=models.PROTECT, related_name="districts")
    name = models.CharField(max_length=120, db_index=True)
    lgd_code = models.CharField(max_length=20, blank=True, default="", db_index=True)
    source = models.CharField(max_length=200, blank=True, default="LGD (Government of India)")
    last_verified_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_districts",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["state", "is_active", "name"]),
        ]
        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                "state",
                name="uniq_district_name_per_state_ci",
            ),
            models.UniqueConstraint(
                fields=["lgd_code"],
                condition=~Q(lgd_code=""),
                name="uniq_district_lgd_code_nonempty",
            ),
        ]

    def save(self, *args, **kwargs):
        self.name = " ".join((self.name or "").split())
        self.lgd_code = (self.lgd_code or "").strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name}, {self.state.name}"


class CityOrTown(models.Model):
    class LocationType(models.TextChoices):
        MUNICIPAL_CORPORATION = "MUNICIPAL_CORPORATION", "Municipal Corporation"
        MUNICIPALITY = "MUNICIPALITY", "Municipality"
        TOWN = "TOWN", "Town"
        CENSUS_TOWN = "CENSUS_TOWN", "Census Town"
        OTHER = "OTHER", "Other"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    district = models.ForeignKey(District, on_delete=models.PROTECT, related_name="cities")
    name = models.CharField(max_length=140, db_index=True)
    location_type = models.CharField(
        max_length=32,
        choices=LocationType.choices,
        default=LocationType.TOWN,
        db_index=True,
    )
    alternative_names = models.JSONField(default=list, blank=True)
    default_pin_code = models.CharField(
        max_length=6,
        blank=True,
        default="",
        validators=[pin_code_validator],
    )
    lgd_code = models.CharField(max_length=20, blank=True, default="", db_index=True)
    source = models.CharField(max_length=200, blank=True, default="LGD / Official Directory")
    last_verified_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_cities",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "City or Town"
        verbose_name_plural = "Cities and Towns"
        indexes = [
            models.Index(fields=["district", "is_active", "name"]),
        ]
        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                "district",
                name="uniq_city_name_per_district_ci",
            ),
            models.UniqueConstraint(
                fields=["lgd_code"],
                condition=~Q(lgd_code=""),
                name="uniq_city_lgd_code_nonempty",
            ),
        ]

    def save(self, *args, **kwargs):
        self.name = " ".join((self.name or "").split())
        self.lgd_code = (self.lgd_code or "").strip()
        self.default_pin_code = (self.default_pin_code or "").strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name}, {self.district.name}"


class AreaLocality(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    city = models.ForeignKey(CityOrTown, on_delete=models.PROTECT, related_name="areas")
    name = models.CharField(max_length=150, db_index=True)
    pin_code = models.CharField(
        max_length=6,
        blank=True,
        default="",
        validators=[pin_code_validator],
    )
    source = models.CharField(max_length=200, blank=True, default="ShikshaElite Admin")
    last_verified_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_areas",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "Area / Locality"
        verbose_name_plural = "Areas / Localities"
        indexes = [
            models.Index(fields=["city", "is_active", "name"]),
        ]
        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                "city",
                name="uniq_area_name_per_city_ci",
            ),
        ]

    def save(self, *args, **kwargs):
        self.name = " ".join((self.name or "").split())
        self.pin_code = (self.pin_code or "").strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name}, {self.city.name}"


class LocationSuggestion(models.Model):
    class EntityType(models.TextChoices):
        DISTRICT = "DISTRICT", "District"
        CITY = "CITY", "City / Town"
        AREA = "AREA", "Area / Locality"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    entity_type = models.CharField(max_length=16, choices=EntityType.choices, db_index=True)
    requested_name = models.CharField(max_length=150)
    location_type = models.CharField(
        max_length=32,
        choices=CityOrTown.LocationType.choices,
        blank=True,
        default="",
    )
    pin_code = models.CharField(max_length=6, blank=True, default="")
    state = models.ForeignKey(
        StateOrUT, on_delete=models.CASCADE, null=True, blank=True, related_name="location_suggestions"
    )
    district = models.ForeignKey(
        District, on_delete=models.CASCADE, null=True, blank=True, related_name="location_suggestions"
    )
    city = models.ForeignKey(
        CityOrTown, on_delete=models.CASCADE, null=True, blank=True, related_name="location_suggestions"
    )
    reference_source = models.CharField(max_length=255, blank=True, default="")
    notes = models.TextField(blank=True, default="")
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="submitted_location_suggestions",
    )
    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.PENDING, db_index=True
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_location_suggestions",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    review_notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status", "entity_type", "created_at"]),
        ]

    def save(self, *args, **kwargs):
        self.requested_name = " ".join((self.requested_name or "").split())
        self.pin_code = (self.pin_code or "").strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.entity_type}: {self.requested_name} ({self.status})"
