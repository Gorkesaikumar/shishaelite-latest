import re
from rest_framework import serializers
from apps.locations.models import AreaLocality, CityOrTown, Country, District, StateOrUT
from .models import Job
from .services import get_allowed_actions

PIN_CODE_RE = re.compile(r"^\d{6}$")


def validate_and_resolve_location_hierarchy(attrs: dict, instance: Job | None = None) -> dict:
    """
    Revalidate dependent location hierarchy on the backend and sync readable location strings.
    Preserves backward compatibility for legacy string-only payloads.
    """
    country_ref = attrs.get("country_ref") if "country_ref" in attrs else getattr(instance, "country_ref", None)
    state_ref = attrs.get("state_ref") if "state_ref" in attrs else getattr(instance, "state_ref", None)
    district_ref = attrs.get("district_ref") if "district_ref" in attrs else getattr(instance, "district_ref", None)
    city_ref = attrs.get("city_ref") if "city_ref" in attrs else getattr(instance, "city_ref", None)
    area_ref = attrs.get("area_ref") if "area_ref" in attrs else getattr(instance, "area_ref", None)

    if state_ref and country_ref and state_ref.country_id != country_ref.id:
        raise serializers.ValidationError(
            {"state_ref": "Selected State / Union Territory does not belong to the selected Country."}
        )
    if district_ref and state_ref and district_ref.state_id != state_ref.id:
        raise serializers.ValidationError(
            {"district_ref": "Selected District does not belong to the selected State / Union Territory."}
        )
    if district_ref and not state_ref:
        state_ref = district_ref.state
        attrs["state_ref"] = state_ref
    if city_ref and district_ref and city_ref.district_id != district_ref.id:
        raise serializers.ValidationError(
            {"city_ref": "Selected City / Town does not belong to the selected District."}
        )
    if city_ref and not district_ref:
        district_ref = city_ref.district
        attrs["district_ref"] = district_ref
        if not state_ref:
            state_ref = district_ref.state
            attrs["state_ref"] = state_ref
    if area_ref and city_ref and area_ref.city_id != city_ref.id:
        raise serializers.ValidationError(
            {"area_ref": "Selected Area / Locality does not belong to the selected City / Town."}
        )
    if area_ref and not city_ref:
        city_ref = area_ref.city
        attrs["city_ref"] = city_ref
        if not district_ref:
            district_ref = city_ref.district
            attrs["district_ref"] = district_ref
        if not state_ref:
            state_ref = district_ref.state
            attrs["state_ref"] = state_ref
    if state_ref and not country_ref:
        country_ref = state_ref.country
        attrs["country_ref"] = country_ref

    # Sync readable location fields from authoritative FKs when provided
    if country_ref:
        attrs["country"] = country_ref.name
    if state_ref:
        attrs["state"] = state_ref.name
    if district_ref:
        attrs["district"] = district_ref.name
    if city_ref:
        attrs["city"] = city_ref.name
    if area_ref:
        attrs["area_location"] = area_ref.name

    # Validate Indian 6-digit PIN code when provided
    if "pin_code" in attrs:
        pin = (attrs.get("pin_code") or "").strip()
        if pin and not PIN_CODE_RE.match(pin):
            raise serializers.ValidationError(
                {"pin_code": "PIN code must be a valid 6-digit Indian postal code."}
            )
        attrs["pin_code"] = pin

    return attrs


class JobSerializer(serializers.ModelSerializer):
    """Public / Recruiter-safe job serializer (never leaks internal admin identities)."""

    organisation_name = serializers.CharField(source="organisation.name", read_only=True)
    organisation_verified = serializers.SerializerMethodField()
    organisation_website = serializers.CharField(source="organisation.website", read_only=True)
    organisation_description = serializers.CharField(source="organisation.description", read_only=True)
    is_platform_org = serializers.BooleanField(source="organisation.is_platform", read_only=True)
    application_count = serializers.IntegerField(source="applications.count", read_only=True)
    is_expired = serializers.BooleanField(read_only=True)
    formatted_location = serializers.CharField(read_only=True)

    class Meta:
        model = Job
        exclude = ["approved_by", "published_by", "moderated_by"]
        read_only_fields = [
            "organisation",
            "posted_by",
            "slug",
            "moderation_notes",
            "moderated_at",
            "approved_at",
            "published_at",
            "publishing_mode",
            "created_by_role",
            "is_featured",
        ]

    def get_organisation_verified(self, obj):
        return obj.organisation.verification_status == "VERIFIED"

    def validate(self, attrs):
        salary_min = attrs.get("salary_min")
        salary_max = attrs.get("salary_max")
        if salary_min and salary_max and salary_min > salary_max:
            raise serializers.ValidationError("Minimum salary cannot exceed maximum salary.")
        return validate_and_resolve_location_hierarchy(attrs, instance=self.instance)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # Honor hide_salary on public/candidate reads
        if instance.hide_salary:
            request = self.context.get("request")
            user = getattr(request, "user", None)
            is_privileged = bool(
                user and user.is_authenticated and (user.is_superuser or user.role in ("SUPER_ADMIN", "ADMIN", "EMPLOYER_OWNER", "EMPLOYER_RECRUITER"))
            )
            if not is_privileged:
                data["salary_min"] = None
                data["salary_max"] = None
        return data


class AdminJobSerializer(serializers.ModelSerializer):
    """Admin-only serializer exposing ownership, audit fields, and server-computed allowed actions."""

    organisation_name = serializers.CharField(source="organisation.name", read_only=True)
    organisation_verified = serializers.SerializerMethodField()
    organisation_website = serializers.CharField(source="organisation.website", read_only=True)
    organisation_description = serializers.CharField(source="organisation.description", read_only=True)
    is_platform_org = serializers.BooleanField(source="organisation.is_platform", read_only=True)
    application_count = serializers.IntegerField(source="applications.count", read_only=True)
    is_expired = serializers.BooleanField(read_only=True)
    formatted_location = serializers.CharField(read_only=True)
    posted_by_name = serializers.CharField(source="posted_by.full_name", read_only=True, default="")
    approved_by_name = serializers.CharField(source="approved_by.full_name", read_only=True, default="")
    published_by_name = serializers.CharField(source="published_by.full_name", read_only=True, default="")
    moderated_by_name = serializers.CharField(source="moderated_by.full_name", read_only=True, default="")
    allowed_actions = serializers.SerializerMethodField()

    class Meta:
        model = Job
        fields = "__all__"
        read_only_fields = [
            "id",
            "slug",
            "posted_by",
            "moderated_by",
            "moderated_at",
            "approved_by",
            "approved_at",
            "published_by",
            "published_at",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        attrs = validate_and_resolve_location_hierarchy(attrs, instance=self.instance)
        salary_min = attrs.get("salary_min", getattr(self.instance, "salary_min", None))
        salary_max = attrs.get("salary_max", getattr(self.instance, "salary_max", None))
        if salary_min is not None and salary_max is not None and salary_min > salary_max:
            raise serializers.ValidationError({"salary_max": "Maximum salary must be greater than or equal to minimum salary."})
        return attrs

    def get_organisation_verified(self, obj):
        return obj.organisation.verification_status == "VERIFIED"

    def get_allowed_actions(self, obj):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        is_publisher = bool(
            user and user.is_authenticated and (user.is_superuser or user.role in ("SUPER_ADMIN", "ADMIN"))
        )
        return get_allowed_actions(obj, is_admin_publisher=is_publisher)


class AdminCreateJobSerializer(serializers.Serializer):
    """Validates admin-initiated job creation (On Behalf of Recruiter OR ShikshaElite Admin)."""

    publishing_mode = serializers.ChoiceField(
        choices=[
            (Job.PublishingMode.ON_BEHALF_OF_RECRUITER, "On Behalf of Recruiter"),
            (Job.PublishingMode.ADMIN, "ShikshaElite Admin"),
        ]
    )
    organisation_id = serializers.UUIDField(required=False, allow_null=True)
    publish_action = serializers.ChoiceField(
        choices=[
            ("SAVE_DRAFT", "Save as Draft"),
            ("SUBMIT_FOR_APPROVAL", "Submit for Approval"),
            ("PUBLISH_NOW", "Publish Job"),
        ],
        default="SAVE_DRAFT",
    )

    title = serializers.CharField(max_length=200)
    description = serializers.CharField()
    track = serializers.ChoiceField(choices=Job.Track.choices)
    category_name = serializers.CharField(max_length=120)
    subject_or_department = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    reporting_designation = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    institution_type = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    board_curriculum = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    country_ref = serializers.PrimaryKeyRelatedField(
        queryset=Country.objects.all(), required=False, allow_null=True
    )
    state_ref = serializers.PrimaryKeyRelatedField(
        queryset=StateOrUT.objects.all(), required=False, allow_null=True
    )
    district_ref = serializers.PrimaryKeyRelatedField(
        queryset=District.objects.all(), required=False, allow_null=True
    )
    city_ref = serializers.PrimaryKeyRelatedField(
        queryset=CityOrTown.objects.all(), required=False, allow_null=True
    )
    area_ref = serializers.PrimaryKeyRelatedField(
        queryset=AreaLocality.objects.all(), required=False, allow_null=True
    )
    country = serializers.CharField(max_length=80, required=False, allow_blank=True, default="India")
    state = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    district = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    city = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    area_location = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    pin_code = serializers.CharField(max_length=12, required=False, allow_blank=True, default="")
    work_mode = serializers.ChoiceField(choices=Job.WorkMode.choices, default=Job.WorkMode.ON_SITE)
    employment_type = serializers.ChoiceField(choices=Job.EmploymentType.choices, default=Job.EmploymentType.FULL_TIME)
    number_of_openings = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    min_experience_years = serializers.IntegerField(required=False, default=0, min_value=0)
    max_experience_years = serializers.IntegerField(required=False, allow_null=True, min_value=0)
    qualification_required = serializers.CharField(max_length=180, required=False, allow_blank=True, default="")
    salary_min = serializers.IntegerField(required=False, allow_null=True, min_value=0)
    salary_max = serializers.IntegerField(required=False, allow_null=True, min_value=0)
    salary_period = serializers.ChoiceField(choices=Job.SalaryPeriod.choices, default=Job.SalaryPeriod.MONTHLY)
    is_salary_negotiable = serializers.BooleanField(required=False, default=False)
    hide_salary = serializers.BooleanField(required=False, default=False)
    is_immediate_joining = serializers.BooleanField(required=False, default=False)
    has_accommodation = serializers.BooleanField(required=False, default=False)
    has_food = serializers.BooleanField(required=False, default=False)
    interview_mode = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    closing_date = serializers.DateField(required=False, allow_null=True)
    contact_email = serializers.EmailField(required=False, allow_blank=True, default="")
    contact_phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    application_instructions = serializers.CharField(required=False, allow_blank=True, default="")
    responsibilities = serializers.ListField(child=serializers.CharField(), required=False, default=list)
    required_skills = serializers.ListField(child=serializers.CharField(), required=False, default=list)
    benefits = serializers.ListField(child=serializers.CharField(), required=False, default=list)
    application_questions = serializers.ListField(required=False, default=list)
    is_featured = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs):
        if attrs["publishing_mode"] == Job.PublishingMode.ON_BEHALF_OF_RECRUITER and not attrs.get("organisation_id"):
            raise serializers.ValidationError({"organisation_id": "Please select a recruiter/organisation."})
        smin = attrs.get("salary_min")
        smax = attrs.get("salary_max")
        if smin is not None and smax is not None and smin > smax:
            raise serializers.ValidationError({"salary_max": "Maximum salary must be greater than or equal to minimum salary."})
        attrs = validate_and_resolve_location_hierarchy(attrs)
        if not (attrs.get("state") or "").strip():
            raise serializers.ValidationError({"state": "State / Union Territory is required."})
        if not (attrs.get("city") or "").strip():
            raise serializers.ValidationError({"city": "City / Town is required."})
        return attrs


class BulkApproveJobsSerializer(serializers.Serializer):
    """Validates bulk job approval requests."""

    scope = serializers.ChoiceField(
        choices=[
            ("all_pending", "All Pending"),
            ("filtered_pending", "Filtered Pending"),
            ("selected", "Selected Jobs"),
        ],
        default="all_pending",
    )
    job_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        default=list,
    )
    search = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    moderation_notes = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")
    include_clarification = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs):
        if attrs.get("scope") == "selected" and not attrs.get("job_ids"):
            raise serializers.ValidationError({"job_ids": "Provide at least one job ID for selected scope."})
        return attrs
