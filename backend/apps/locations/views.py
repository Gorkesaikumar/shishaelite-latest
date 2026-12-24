import csv
import io
from django.db import transaction
from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.services import log_audit_event
from common.permissions import IsPlatformAdmin, has_admin_permission
from .models import AreaLocality, CityOrTown, Country, District, LocationSuggestion, StateOrUT
from .serializers import (
    AreaLocalitySerializer,
    CityOrTownSerializer,
    CountrySerializer,
    DistrictSerializer,
    LocationSuggestionReviewSerializer,
    LocationSuggestionSerializer,
    StateOrUTSerializer,
    normalize_name,
)


class LocationPagination(PageNumberPagination):
    page_size = 100
    page_size_query_param = "page_size"
    max_page_size = 500


# ---------------------------------------------------------------------------
# PUBLIC READ-ONLY DROPDOWN APIs (fast, searchable, server-filtered)
# ---------------------------------------------------------------------------

class CountryListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        search = (request.query_params.get("search") or "").strip()
        qs = Country.objects.filter(is_active=True)
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(iso_code__icontains=search))
        return Response(CountrySerializer(qs, many=True).data)


class StateOrUTListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        country_id = (request.query_params.get("country_id") or "").strip()
        search = (request.query_params.get("search") or "").strip()
        loc_type = (request.query_params.get("type") or "").strip().upper()

        qs = StateOrUT.objects.filter(is_active=True).select_related("country").annotate(
            districts_count=Count("districts", filter=Q(districts__is_active=True))
        )
        if country_id:
            qs = qs.filter(country_id=country_id)
        if loc_type in ("STATE", "UNION_TERRITORY"):
            qs = qs.filter(location_type=loc_type)
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(lgd_code__icontains=search))
        qs = qs.order_by("name")
        return Response(StateOrUTSerializer(qs, many=True).data)


class StateDistrictListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, state_id):
        search = (request.query_params.get("search") or "").strip()
        qs = (
            District.objects.filter(state_id=state_id, is_active=True)
            .select_related("state")
            .annotate(cities_count=Count("cities", filter=Q(cities__is_active=True)))
            .order_by("name")
        )
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(lgd_code__icontains=search))
        return Response(DistrictSerializer(qs, many=True).data)


class DistrictCityListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, district_id):
        search = (request.query_params.get("search") or "").strip()
        qs = (
            CityOrTown.objects.filter(district_id=district_id, is_active=True)
            .select_related("district", "district__state")
            .annotate(areas_count=Count("areas", filter=Q(areas__is_active=True)))
            .order_by("name")
        )
        if search:
            # Support alternative names / spelling variations (works on SQLite & Postgres)
            term = search.lower()
            qs_name = qs.filter(Q(name__icontains=search) | Q(default_pin_code__icontains=search))
            matched_ids = set(qs_name.values_list("id", flat=True))
            # Check alternative_names for remaining records in the district
            for city in (
                CityOrTown.objects.filter(district_id=district_id, is_active=True)
                .exclude(id__in=matched_ids)
                .only("id", "alternative_names")
            ):
                alts = city.alternative_names or []
                if any(term in str(alt).lower() for alt in alts):
                    matched_ids.add(city.id)
            qs = qs.filter(id__in=matched_ids)

        paginator = LocationPagination()
        page = paginator.paginate_queryset(qs, request)
        if page is not None and request.query_params.get("paginated") == "true":
            return paginator.get_paginated_response(CityOrTownSerializer(page, many=True).data)
        return Response(CityOrTownSerializer(qs[:300], many=True).data)


class CityAreaListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, city_id):
        search = (request.query_params.get("search") or "").strip()
        qs = (
            AreaLocality.objects.filter(city_id=city_id, is_active=True)
            .select_related("city", "city__district", "city__district__state")
            .order_by("name")
        )
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(pin_code__icontains=search))
        return Response(AreaLocalitySerializer(qs[:300], many=True).data)


class PublicLocationSuggestionCreateView(APIView):
    """Allows any authenticated non-admin user to propose a missing district/city/area."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = LocationSuggestionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        suggestion = serializer.save(
            submitted_by=request.user,
            status=LocationSuggestion.Status.PENDING,
        )
        return Response(LocationSuggestionSerializer(suggestion).data, status=status.HTTP_201_CREATED)


# ---------------------------------------------------------------------------
# ADMIN LOCATION MANAGEMENT APIs (requires taxonomy.manage)
# ---------------------------------------------------------------------------

class AdminStateOrUTViewSet(viewsets.ModelViewSet):
    serializer_class = StateOrUTSerializer
    permission_classes = [has_admin_permission("taxonomy.manage")]
    pagination_class = LocationPagination

    def get_queryset(self):
        qs = StateOrUT.objects.select_related("country").annotate(
            districts_count=Count("districts")
        )
        search = (self.request.query_params.get("search") or "").strip()
        loc_type = (self.request.query_params.get("type") or "").strip().upper()
        is_active = self.request.query_params.get("is_active")
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(lgd_code__icontains=search))
        if loc_type in ("STATE", "UNION_TERRITORY"):
            qs = qs.filter(location_type=loc_type)
        if is_active in ("true", "false"):
            qs = qs.filter(is_active=(is_active == "true"))
        return qs.order_by("name")

    def perform_create(self, serializer):
        obj = serializer.save()
        log_audit_event(
            actor=self.request.user,
            action="LOCATION_STATE_CREATED",
            target_type="StateOrUT",
            target_id=str(obj.id),
            metadata={"name": obj.name, "location_type": obj.location_type},
        )

    def perform_update(self, serializer):
        obj = serializer.save()
        log_audit_event(
            actor=self.request.user,
            action="LOCATION_STATE_UPDATED",
            target_type="StateOrUT",
            target_id=str(obj.id),
            metadata={"name": obj.name, "is_active": obj.is_active},
        )


class AdminDistrictViewSet(viewsets.ModelViewSet):
    serializer_class = DistrictSerializer
    permission_classes = [has_admin_permission("taxonomy.manage")]
    pagination_class = LocationPagination

    def get_queryset(self):
        qs = District.objects.select_related("state").annotate(cities_count=Count("cities"))
        state_id = (self.request.query_params.get("state_id") or "").strip()
        search = (self.request.query_params.get("search") or "").strip()
        is_active = self.request.query_params.get("is_active")
        if state_id:
            qs = qs.filter(state_id=state_id)
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(lgd_code__icontains=search)
                | Q(state__name__icontains=search)
            )
        if is_active in ("true", "false"):
            qs = qs.filter(is_active=(is_active == "true"))
        return qs.order_by("state__name", "name")

    def perform_create(self, serializer):
        obj = serializer.save(
            created_by=self.request.user,
            last_verified_date=serializer.validated_data.get("last_verified_date") or timezone.localdate(),
        )
        log_audit_event(
            actor=self.request.user,
            action="LOCATION_DISTRICT_CREATED",
            target_type="District",
            target_id=str(obj.id),
            metadata={"name": obj.name, "state": obj.state.name, "lgd_code": obj.lgd_code},
        )

    def perform_update(self, serializer):
        obj = serializer.save()
        log_audit_event(
            actor=self.request.user,
            action="LOCATION_DISTRICT_UPDATED",
            target_type="District",
            target_id=str(obj.id),
            metadata={"name": obj.name, "state": obj.state.name, "is_active": obj.is_active},
        )


class AdminCityOrTownViewSet(viewsets.ModelViewSet):
    serializer_class = CityOrTownSerializer
    permission_classes = [has_admin_permission("taxonomy.manage")]
    pagination_class = LocationPagination

    def get_queryset(self):
        qs = (
            CityOrTown.objects.select_related("district", "district__state")
            .annotate(areas_count=Count("areas"))
        )
        state_id = (self.request.query_params.get("state_id") or "").strip()
        district_id = (self.request.query_params.get("district_id") or "").strip()
        loc_type = (self.request.query_params.get("location_type") or "").strip().upper()
        search = (self.request.query_params.get("search") or "").strip()
        is_active = self.request.query_params.get("is_active")
        if state_id:
            qs = qs.filter(district__state_id=state_id)
        if district_id:
            qs = qs.filter(district_id=district_id)
        if loc_type:
            qs = qs.filter(location_type=loc_type)
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(district__name__icontains=search)
                | Q(district__state__name__icontains=search)
                | Q(default_pin_code__icontains=search)
                | Q(lgd_code__icontains=search)
            )
        if is_active in ("true", "false"):
            qs = qs.filter(is_active=(is_active == "true"))
        return qs.order_by("district__state__name", "district__name", "name")

    def perform_create(self, serializer):
        obj = serializer.save(
            created_by=self.request.user,
            last_verified_date=serializer.validated_data.get("last_verified_date") or timezone.localdate(),
        )
        log_audit_event(
            actor=self.request.user,
            action="LOCATION_CITY_CREATED",
            target_type="CityOrTown",
            target_id=str(obj.id),
            metadata={
                "name": obj.name,
                "district": obj.district.name,
                "state": obj.district.state.name,
                "location_type": obj.location_type,
            },
        )

    def perform_update(self, serializer):
        obj = serializer.save()
        log_audit_event(
            actor=self.request.user,
            action="LOCATION_CITY_UPDATED",
            target_type="CityOrTown",
            target_id=str(obj.id),
            metadata={"name": obj.name, "district": obj.district.name, "is_active": obj.is_active},
        )


class AdminAreaLocalityViewSet(viewsets.ModelViewSet):
    serializer_class = AreaLocalitySerializer
    permission_classes = [has_admin_permission("taxonomy.manage")]
    pagination_class = LocationPagination

    def get_queryset(self):
        qs = AreaLocality.objects.select_related(
            "city", "city__district", "city__district__state"
        )
        state_id = (self.request.query_params.get("state_id") or "").strip()
        district_id = (self.request.query_params.get("district_id") or "").strip()
        city_id = (self.request.query_params.get("city_id") or "").strip()
        search = (self.request.query_params.get("search") or "").strip()
        is_active = self.request.query_params.get("is_active")
        if state_id:
            qs = qs.filter(city__district__state_id=state_id)
        if district_id:
            qs = qs.filter(city__district_id=district_id)
        if city_id:
            qs = qs.filter(city_id=city_id)
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(city__name__icontains=search)
                | Q(pin_code__icontains=search)
            )
        if is_active in ("true", "false"):
            qs = qs.filter(is_active=(is_active == "true"))
        return qs.order_by("city__name", "name")

    def perform_create(self, serializer):
        obj = serializer.save(
            created_by=self.request.user,
            last_verified_date=serializer.validated_data.get("last_verified_date") or timezone.localdate(),
        )
        log_audit_event(
            actor=self.request.user,
            action="LOCATION_AREA_CREATED",
            target_type="AreaLocality",
            target_id=str(obj.id),
            metadata={"name": obj.name, "city": obj.city.name, "pin_code": obj.pin_code},
        )

    def perform_update(self, serializer):
        obj = serializer.save()
        log_audit_event(
            actor=self.request.user,
            action="LOCATION_AREA_UPDATED",
            target_type="AreaLocality",
            target_id=str(obj.id),
            metadata={"name": obj.name, "city": obj.city.name, "is_active": obj.is_active},
        )


class AdminLocationSuggestionViewSet(viewsets.ModelViewSet):
    serializer_class = LocationSuggestionSerializer
    permission_classes = [has_admin_permission("taxonomy.manage")]
    pagination_class = LocationPagination
    http_method_names = ["get", "patch", "head", "options"]

    def get_queryset(self):
        qs = LocationSuggestion.objects.select_related(
            "state", "district", "city", "submitted_by", "reviewed_by"
        )
        st = (self.request.query_params.get("status") or "").strip().upper()
        et = (self.request.query_params.get("entity_type") or "").strip().upper()
        if st in ("PENDING", "APPROVED", "REJECTED"):
            qs = qs.filter(status=st)
        if et in ("DISTRICT", "CITY", "AREA"):
            qs = qs.filter(entity_type=et)
        return qs.order_by("-created_at")

    @transaction.atomic
    def partial_update(self, request, *args, **kwargs):
        suggestion = self.get_object()
        if suggestion.status != LocationSuggestion.Status.PENDING:
            return Response(
                {"detail": f"Suggestion has already been {suggestion.status.lower()}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        review = LocationSuggestionReviewSerializer(data=request.data)
        review.is_valid(raise_exception=True)
        action_val = review.validated_data["action"]
        review_notes = review.validated_data.get("review_notes", "")

        created_entity_id = None
        if action_val == "APPROVE":
            today = timezone.localdate()
            name = normalize_name(suggestion.requested_name)
            if suggestion.entity_type == LocationSuggestion.EntityType.DISTRICT:
                if not suggestion.state:
                    return Response({"detail": "Missing parent State/UT."}, status=status.HTTP_400_BAD_REQUEST)
                obj, _ = District.objects.get_or_create(
                    state=suggestion.state,
                    name__iexact=name,
                    defaults={
                        "name": name,
                        "source": suggestion.reference_source or "Approved User Suggestion",
                        "last_verified_date": today,
                        "created_by": request.user,
                        "is_active": True,
                    },
                )
                created_entity_id = str(obj.id)
            elif suggestion.entity_type == LocationSuggestion.EntityType.CITY:
                if not suggestion.district:
                    return Response({"detail": "Missing parent District."}, status=status.HTTP_400_BAD_REQUEST)
                obj, _ = CityOrTown.objects.get_or_create(
                    district=suggestion.district,
                    name__iexact=name,
                    defaults={
                        "name": name,
                        "location_type": suggestion.location_type or CityOrTown.LocationType.TOWN,
                        "default_pin_code": suggestion.pin_code,
                        "source": suggestion.reference_source or "Approved User Suggestion",
                        "last_verified_date": today,
                        "created_by": request.user,
                        "is_active": True,
                    },
                )
                created_entity_id = str(obj.id)
            elif suggestion.entity_type == LocationSuggestion.EntityType.AREA:
                if not suggestion.city:
                    return Response({"detail": "Missing parent City/Town."}, status=status.HTTP_400_BAD_REQUEST)
                obj, _ = AreaLocality.objects.get_or_create(
                    city=suggestion.city,
                    name__iexact=name,
                    defaults={
                        "name": name,
                        "pin_code": suggestion.pin_code,
                        "source": suggestion.reference_source or "Approved User Suggestion",
                        "last_verified_date": today,
                        "created_by": request.user,
                        "is_active": True,
                    },
                )
                created_entity_id = str(obj.id)
            suggestion.status = LocationSuggestion.Status.APPROVED
        else:
            suggestion.status = LocationSuggestion.Status.REJECTED

        suggestion.reviewed_by = request.user
        suggestion.reviewed_at = timezone.now()
        suggestion.review_notes = review_notes
        suggestion.save(update_fields=["status", "reviewed_by", "reviewed_at", "review_notes", "updated_at"])

        log_audit_event(
            actor=request.user,
            action=f"LOCATION_SUGGESTION_{suggestion.status}",
            target_type="LocationSuggestion",
            target_id=str(suggestion.id),
            metadata={
                "entity_type": suggestion.entity_type,
                "requested_name": suggestion.requested_name,
                "created_entity_id": created_entity_id,
                "review_notes": review_notes,
            },
        )

        data = LocationSuggestionSerializer(suggestion).data
        data["created_entity_id"] = created_entity_id
        return Response(data)


class AdminLocationStatsView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        return Response(
            {
                "countries": Country.objects.filter(is_active=True).count(),
                "states": StateOrUT.objects.filter(
                    is_active=True, location_type=StateOrUT.LocationType.STATE
                ).count(),
                "union_territories": StateOrUT.objects.filter(
                    is_active=True, location_type=StateOrUT.LocationType.UNION_TERRITORY
                ).count(),
                "districts": District.objects.filter(is_active=True).count(),
                "cities": CityOrTown.objects.filter(is_active=True).count(),
                "areas": AreaLocality.objects.filter(is_active=True).count(),
                "pending_suggestions": LocationSuggestion.objects.filter(
                    status=LocationSuggestion.Status.PENDING
                ).count(),
            }
        )


class AdminLocationExportView(APIView):
    permission_classes = [has_admin_permission("taxonomy.manage")]

    def get(self, request):
        fmt = (request.query_params.get("format") or "csv").strip().lower()
        state_id = (request.query_params.get("state_id") or "").strip()

        cities = (
            CityOrTown.objects.select_related("district", "district__state", "district__state__country")
            .order_by("district__state__name", "district__name", "name")
        )
        if state_id:
            cities = cities.filter(district__state_id=state_id)

        if fmt == "json":
            rows = [
                {
                    "country": c.district.state.country.name,
                    "state": c.district.state.name,
                    "state_type": c.district.state.location_type,
                    "district": c.district.name,
                    "district_lgd_code": c.district.lgd_code,
                    "city": c.name,
                    "city_type": c.location_type,
                    "default_pin_code": c.default_pin_code,
                    "source": c.source,
                    "last_verified_date": str(c.last_verified_date) if c.last_verified_date else "",
                    "is_active": c.is_active,
                }
                for c in cities
            ]
            return Response({"count": len(rows), "records": rows})

        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow([
            "Country", "State/UT", "Type", "District", "District LGD Code",
            "City/Town", "City Type", "Default PIN Code", "Source", "Last Verified", "Active",
        ])
        for c in cities:
            writer.writerow([
                c.district.state.country.name,
                c.district.state.name,
                c.district.state.location_type,
                c.district.name,
                c.district.lgd_code,
                c.name,
                c.location_type,
                c.default_pin_code,
                c.source,
                str(c.last_verified_date) if c.last_verified_date else "",
                "Yes" if c.is_active else "No",
            ])
        resp = HttpResponse(buffer.getvalue(), content_type="text/csv; charset=utf-8")
        resp["Content-Disposition"] = 'attachment; filename="india_locations_master.csv"'
        return resp


class AdminLocationImportView(APIView):
    """Idempotent JSON import for expanding verified districts/cities/areas without code changes."""

    permission_classes = [has_admin_permission("taxonomy.manage")]

    @transaction.atomic
    def post(self, request):
        records = request.data.get("records")
        if not isinstance(records, list) or not records:
            return Response(
                {"detail": "Provide a non-empty 'records' list."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        source_default = (request.data.get("source") or "Admin Verified Import").strip()
        today = timezone.localdate()

        india, _ = Country.objects.get_or_create(iso_code="IN", defaults={"name": "India"})
        created_districts = 0
        created_cities = 0
        created_areas = 0
        skipped = 0

        for row in records:
            if not isinstance(row, dict):
                skipped += 1
                continue
            state_name = normalize_name(row.get("state") or "")
            district_name = normalize_name(row.get("district") or "")
            city_name = normalize_name(row.get("city") or "")
            area_name = normalize_name(row.get("area") or "")
            if not state_name:
                skipped += 1
                continue

            state = StateOrUT.objects.filter(country=india, name__iexact=state_name).first()
            if not state:
                skipped += 1
                continue

            district = None
            if district_name:
                district = District.objects.filter(state=state, name__iexact=district_name).first()
                if not district:
                    district = District.objects.create(
                        state=state,
                        name=district_name,
                        lgd_code=(row.get("district_lgd_code") or "").strip(),
                        source=(row.get("source") or source_default),
                        last_verified_date=today,
                        created_by=request.user,
                    )
                    created_districts += 1

            city = None
            if district and city_name:
                city = CityOrTown.objects.filter(district=district, name__iexact=city_name).first()
                if not city:
                    city = CityOrTown.objects.create(
                        district=district,
                        name=city_name,
                        location_type=(row.get("city_type") or CityOrTown.LocationType.TOWN).upper(),
                        default_pin_code=(row.get("pin_code") or "").strip()[:6],
                        source=(row.get("source") or source_default),
                        last_verified_date=today,
                        created_by=request.user,
                    )
                    created_cities += 1

            if city and area_name:
                if not AreaLocality.objects.filter(city=city, name__iexact=area_name).exists():
                    AreaLocality.objects.create(
                        city=city,
                        name=area_name,
                        pin_code=(row.get("pin_code") or "").strip()[:6],
                        source=(row.get("source") or source_default),
                        last_verified_date=today,
                        created_by=request.user,
                    )
                    created_areas += 1

        log_audit_event(
            actor=request.user,
            action="LOCATION_MASTER_IMPORTED",
            target_type="LocationMaster",
            target_id="bulk",
            metadata={
                "created_districts": created_districts,
                "created_cities": created_cities,
                "created_areas": created_areas,
                "skipped": skipped,
            },
        )
        return Response(
            {
                "created_districts": created_districts,
                "created_cities": created_cities,
                "created_areas": created_areas,
                "skipped": skipped,
            }
        )
