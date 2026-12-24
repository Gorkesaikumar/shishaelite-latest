import json
from datetime import date
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.locations.data.india_locations_data import (
    AREAS_DETAILED,
    CITIES_DETAILED,
    DATA_SOURCE,
    DISTRICTS_BY_STATE,
    LAST_VERIFIED_DATE,
    STATES_AND_UTS,
)
from apps.locations.models import AreaLocality, CityOrTown, Country, District, StateOrUT


class Command(BaseCommand):
    help = (
        "Idempotently seed India's 28 States, 8 Union Territories, official districts, "
        "cities/towns, and key areas/localities. Optionally pass --file <path.json> to import extra records."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--file",
            type=str,
            default="",
            help="Optional path to a JSON file containing extra verified location records.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        verified_date = date.fromisoformat(LAST_VERIFIED_DATE)
        india, _ = Country.objects.update_or_create(
            iso_code="IN",
            defaults={"name": "India", "is_active": True},
        )

        states_map: dict[str, StateOrUT] = {}
        states_created = 0
        uts_created = 0
        for name, loc_type, lgd_code in STATES_AND_UTS:
            obj, created = StateOrUT.objects.update_or_create(
                country=india,
                lgd_code=lgd_code,
                defaults={
                    "name": name,
                    "location_type": loc_type,
                    "source": DATA_SOURCE,
                    "last_verified_date": verified_date,
                    "is_active": True,
                },
            )
            states_map[name] = obj
            if created:
                if loc_type == StateOrUT.LocationType.STATE:
                    states_created += 1
                else:
                    uts_created += 1

        districts_map: dict[tuple[str, str], District] = {}
        districts_created = 0
        for state_name, district_names in DISTRICTS_BY_STATE.items():
            state_obj = states_map.get(state_name)
            if not state_obj:
                self.stderr.write(f"WARNING: Unknown state '{state_name}' in DISTRICTS_BY_STATE")
                continue
            for dist_name in district_names:
                existing = District.objects.filter(state=state_obj, name__iexact=dist_name).first()
                if existing:
                    dist_obj = existing
                else:
                    dist_obj = District.objects.create(
                        state=state_obj,
                        name=dist_name,
                        source=DATA_SOURCE,
                        last_verified_date=verified_date,
                        is_active=True,
                    )
                    districts_created += 1
                districts_map[(state_name, dist_name)] = dist_obj

        cities_map: dict[tuple[str, str, str], CityOrTown] = {}
        cities_created = 0

        # Seed detailed cities/towns first
        for (state_name, dist_name), entries in CITIES_DETAILED.items():
            dist_obj = districts_map.get((state_name, dist_name))
            if not dist_obj:
                self.stderr.write(f"WARNING: Unknown district '{dist_name}' in '{state_name}'")
                continue
            for city_name, city_type, pin, alts in entries:
                existing = CityOrTown.objects.filter(district=dist_obj, name__iexact=city_name).first()
                if existing:
                    if not existing.alternative_names and alts:
                        existing.alternative_names = alts
                        existing.save(update_fields=["alternative_names", "updated_at"])
                    city_obj = existing
                else:
                    city_obj = CityOrTown.objects.create(
                        district=dist_obj,
                        name=city_name,
                        location_type=city_type,
                        default_pin_code=pin or "",
                        alternative_names=alts or [],
                        source=DATA_SOURCE,
                        last_verified_date=verified_date,
                        is_active=True,
                    )
                    cities_created += 1
                cities_map[(state_name, dist_name, city_name)] = city_obj

        # Ensure every district has at least its district headquarters town record
        for (state_name, dist_name), dist_obj in districts_map.items():
            if not CityOrTown.objects.filter(district=dist_obj).exists():
                city_obj = CityOrTown.objects.create(
                    district=dist_obj,
                    name=dist_name,
                    location_type=CityOrTown.LocationType.TOWN,
                    source=f"{DATA_SOURCE} (District HQ)",
                    last_verified_date=verified_date,
                    is_active=True,
                )
                cities_map[(state_name, dist_name, dist_name)] = city_obj
                cities_created += 1

        # Seed key areas / localities
        areas_created = 0
        for (state_name, dist_name, city_name), area_entries in AREAS_DETAILED.items():
            city_obj = cities_map.get((state_name, dist_name, city_name))
            if not city_obj:
                dist_obj = districts_map.get((state_name, dist_name))
                if dist_obj:
                    city_obj = CityOrTown.objects.filter(district=dist_obj, name__iexact=city_name).first()
            if not city_obj:
                continue
            for area_name, pin in area_entries:
                if not AreaLocality.objects.filter(city=city_obj, name__iexact=area_name).exists():
                    AreaLocality.objects.create(
                        city=city_obj,
                        name=area_name,
                        pin_code=pin or "",
                        source="ShikshaElite Curated Education Hubs",
                        last_verified_date=verified_date,
                        is_active=True,
                    )
                    areas_created += 1

        # Optional external JSON import
        extra_file = (options.get("file") or "").strip()
        extra_cities = 0
        extra_areas = 0
        if extra_file:
            with open(extra_file, "r", encoding="utf-8") as fh:
                payload = json.load(fh)
            records = payload.get("records", payload) if isinstance(payload, dict) else payload
            for row in records:
                st = StateOrUT.objects.filter(country=india, name__iexact=str(row.get("state", "")).strip()).first()
                if not st:
                    continue
                d_name = " ".join(str(row.get("district", "")).split())
                if not d_name:
                    continue
                dist = District.objects.filter(state=st, name__iexact=d_name).first()
                if not dist:
                    dist = District.objects.create(
                        state=st,
                        name=d_name,
                        lgd_code=str(row.get("district_lgd_code", "")).strip(),
                        source=str(row.get("source", extra_file)),
                        last_verified_date=verified_date,
                    )
                    districts_created += 1
                c_name = " ".join(str(row.get("city", "")).split())
                if c_name:
                    city = CityOrTown.objects.filter(district=dist, name__iexact=c_name).first()
                    if not city:
                        city = CityOrTown.objects.create(
                            district=dist,
                            name=c_name,
                            location_type=str(row.get("city_type", "TOWN")).upper(),
                            default_pin_code=str(row.get("pin_code", "")).strip()[:6],
                            alternative_names=row.get("alternative_names") or [],
                            source=str(row.get("source", extra_file)),
                            last_verified_date=verified_date,
                        )
                        extra_cities += 1
                    a_name = " ".join(str(row.get("area", "")).split())
                    if a_name and not AreaLocality.objects.filter(city=city, name__iexact=a_name).exists():
                        AreaLocality.objects.create(
                            city=city,
                            name=a_name,
                            pin_code=str(row.get("pin_code", "")).strip()[:6],
                            source=str(row.get("source", extra_file)),
                            last_verified_date=verified_date,
                        )
                        extra_areas += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Seed complete | States: {StateOrUT.objects.filter(location_type='STATE').count()} (+{states_created}), "
                f"UTs: {StateOrUT.objects.filter(location_type='UNION_TERRITORY').count()} (+{uts_created}), "
                f"Districts: {District.objects.count()} (+{districts_created}), "
                f"Cities/Towns: {CityOrTown.objects.count()} (+{cities_created + extra_cities}), "
                f"Areas: {AreaLocality.objects.count()} (+{areas_created + extra_areas})"
            )
        )
