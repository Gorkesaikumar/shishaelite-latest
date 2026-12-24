import pytest
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.employers.models import EmployerOrganisation
from apps.jobs.models import Job
from apps.locations.models import AreaLocality, CityOrTown, Country, District, LocationSuggestion, StateOrUT


@pytest.fixture
def seeded_locations(db):
    call_command("seed_india_locations")
    return Country.objects.get(iso_code="IN")


@pytest.fixture
def super_admin_client(db):
    user = User.objects.create_superuser(
        email="superadmin_loc@shikshaelite.com",
        password="TestPassword123!",
        full_name="Super Admin Loc",
        role="SUPER_ADMIN",
    )
    client = APIClient()
    client.force_authenticate(user=user)
    client.user = user
    return client


@pytest.fixture
def candidate_client(db):
    user = User.objects.create_user(
        email="candidate_loc@shikshaelite.com",
        password="TestPassword123!",
        full_name="Candidate Loc",
        role="CANDIDATE",
    )
    client = APIClient()
    client.force_authenticate(user=user)
    client.user = user
    return client


@pytest.mark.django_db
def test_all_28_states_and_8_uts_available(seeded_locations):
    client = APIClient()
    res = client.get("/api/v1/locations/states/")
    assert res.status_code == 200
    data = res.json()
    states = [item for item in data if item["location_type"] == "STATE"]
    uts = [item for item in data if item["location_type"] == "UNION_TERRITORY"]
    assert len(states) == 28
    assert len(uts) == 8


@pytest.mark.django_db
def test_telangana_districts_and_hyderabad_cities_and_search(seeded_locations):
    client = APIClient()
    telangana = StateOrUT.objects.get(name="Telangana")
    res = client.get(f"/api/v1/locations/states/{telangana.id}/districts/")
    assert res.status_code == 200
    districts = res.json()
    assert len(districts) == 33
    assert all(d["state"] == str(telangana.id) for d in districts)

    # District search
    res_search = client.get(f"/api/v1/locations/states/{telangana.id}/districts/?search=Nizam")
    assert [d["name"] for d in res_search.json()] == ["Nizamabad"]

    # Hyderabad cities
    hyd_dist = District.objects.get(state=telangana, name="Hyderabad")
    res_cities = client.get(f"/api/v1/locations/districts/{hyd_dist.id}/cities/")
    city_names = [c["name"] for c in res_cities.json()]
    assert "Hyderabad" in city_names
    assert "Secunderabad" in city_names

    # Alternative name search (Bangalore -> Bengaluru)
    ka = StateOrUT.objects.get(name="Karnataka")
    blr_dist = District.objects.get(state=ka, name="Bengaluru Urban")
    res_alt = client.get(f"/api/v1/locations/districts/{blr_dist.id}/cities/?search=Bangalore")
    assert any(c["name"] == "Bengaluru" for c in res_alt.json())


@pytest.mark.django_db
def test_add_district_city_area_and_duplicate_prevention(seeded_locations, super_admin_client):
    telangana = StateOrUT.objects.get(name="Telangana")

    # Add District
    r1 = super_admin_client.post(
        "/api/v1/admin/locations/districts/",
        {"state": str(telangana.id), "name": "  Test  District  ", "lgd_code": "9999"},
        format="json",
    )
    assert r1.status_code == 201
    assert r1.json()["name"] == "Test District"
    dist_id = r1.json()["id"]

    # Duplicate district rejected (case-insensitive)
    r_dup = super_admin_client.post(
        "/api/v1/admin/locations/districts/",
        {"state": str(telangana.id), "name": "test district"},
        format="json",
    )
    assert r_dup.status_code == 400

    # Duplicate LGD code rejected
    r_code = super_admin_client.post(
        "/api/v1/admin/locations/districts/",
        {"state": str(telangana.id), "name": "Another District", "lgd_code": "9999"},
        format="json",
    )
    assert r_code.status_code == 400

    # Add City
    rc1 = super_admin_client.post(
        "/api/v1/admin/locations/cities/",
        {
            "state": str(telangana.id),
            "district": dist_id,
            "name": "Sample Town",
            "location_type": "TOWN",
            "default_pin_code": "500123",
        },
        format="json",
    )
    assert rc1.status_code == 201
    city_id = rc1.json()["id"]

    # Duplicate city in same district rejected
    rc_dup = super_admin_client.post(
        "/api/v1/admin/locations/cities/",
        {
            "district": dist_id,
            "name": "sample town",
            "location_type": "TOWN",
        },
        format="json",
    )
    assert rc_dup.status_code == 400

    # Same-named city in DIFFERENT district is allowed!
    other_dist = District.objects.get(state=telangana, name="Warangal")
    rc_other = super_admin_client.post(
        "/api/v1/admin/locations/cities/",
        {
            "state": str(telangana.id),
            "district": str(other_dist.id),
            "name": "Sample Town",
            "location_type": "TOWN",
        },
        format="json",
    )
    assert rc_other.status_code == 201

    # Add Area
    ra1 = super_admin_client.post(
        "/api/v1/admin/locations/areas/",
        {"city": city_id, "name": "Central Square", "pin_code": "500123"},
        format="json",
    )
    assert ra1.status_code == 201

    # Duplicate area in same city rejected
    ra_dup = super_admin_client.post(
        "/api/v1/admin/locations/areas/",
        {"city": city_id, "name": "central square"},
        format="json",
    )
    assert ra_dup.status_code == 400


@pytest.mark.django_db
def test_unauthorized_modification_rejected_and_suggestion_workflow(
    seeded_locations, candidate_client, super_admin_client
):
    telangana = StateOrUT.objects.get(name="Telangana")
    rangareddy = District.objects.get(state=telangana, name="Rangareddy")

    # Candidate cannot directly add a city
    r_forbid = candidate_client.post(
        "/api/v1/admin/locations/cities/",
        {"district": str(rangareddy.id), "name": "Unauthorized City", "location_type": "TOWN"},
        format="json",
    )
    assert r_forbid.status_code == 403

    # Candidate can submit a location suggestion
    r_sugg = candidate_client.post(
        "/api/v1/locations/suggestions/",
        {
            "entity_type": "CITY",
            "requested_name": "Suggested Town",
            "state": str(telangana.id),
            "district": str(rangareddy.id),
            "pin_code": "501218",
        },
        format="json",
    )
    assert r_sugg.status_code == 201
    sugg_id = r_sugg.json()["id"]
    assert not CityOrTown.objects.filter(district=rangareddy, name="Suggested Town").exists()

    # Super Admin approves suggestion -> master city is created
    r_approve = super_admin_client.patch(
        f"/api/v1/admin/locations/suggestions/{sugg_id}/",
        {"action": "APPROVE", "review_notes": "Verified"},
        format="json",
    )
    assert r_approve.status_code == 200
    assert r_approve.json()["status"] == "APPROVED"
    assert CityOrTown.objects.filter(district=rangareddy, name="Suggested Town").exists()


@pytest.mark.django_db
def test_job_creation_location_validation_and_formatted_location(seeded_locations, super_admin_client):
    telangana = StateOrUT.objects.get(name="Telangana")
    rangareddy = District.objects.get(state=telangana, name="Rangareddy")
    gachibowli = CityOrTown.objects.get(district=rangareddy, name="Gachibowli")
    fin_dist = AreaLocality.objects.get(city=gachibowli, name="Financial District")
    karnataka = StateOrUT.objects.get(name="Karnataka")

    # Invalid parent-child combination rejected
    r_bad = super_admin_client.post(
        "/api/v1/jobs/admin-moderation/admin-create/",
        {
            "publishing_mode": "ADMIN",
            "publish_action": "SAVE_DRAFT",
            "title": "Physics Teacher",
            "description": "Teach Physics",
            "track": "TEACHING",
            "category_name": "Senior Secondary (PGT)",
            "state_ref": str(karnataka.id),
            "district_ref": str(rangareddy.id),
        },
        format="json",
    )
    assert r_bad.status_code == 400

    # Invalid PIN code rejected
    r_pin = super_admin_client.post(
        "/api/v1/jobs/admin-moderation/admin-create/",
        {
            "publishing_mode": "ADMIN",
            "publish_action": "SAVE_DRAFT",
            "title": "Physics Teacher",
            "description": "Teach Physics",
            "track": "TEACHING",
            "category_name": "Senior Secondary (PGT)",
            "country_ref": str(seeded_locations.id),
            "state_ref": str(telangana.id),
            "district_ref": str(rangareddy.id),
            "city_ref": str(gachibowli.id),
            "pin_code": "1234",
        },
        format="json",
    )
    assert r_pin.status_code == 400

    # Valid job creation & publish
    r_ok = super_admin_client.post(
        "/api/v1/jobs/admin-moderation/admin-create/",
        {
            "publishing_mode": "ADMIN",
            "publish_action": "PUBLISH_NOW",
            "title": "Senior Physics Educator",
            "description": "Full-time CBSE Physics educator.",
            "track": "TEACHING",
            "category_name": "Senior Secondary (PGT)",
            "country_ref": str(seeded_locations.id),
            "state_ref": str(telangana.id),
            "district_ref": str(rangareddy.id),
            "city_ref": str(gachibowli.id),
            "area_ref": str(fin_dist.id),
            "pin_code": "500032",
        },
        format="json",
    )
    assert r_ok.status_code == 201
    job_data = r_ok.json()
    assert job_data["state"] == "Telangana"
    assert job_data["district"] == "Rangareddy"
    assert job_data["city"] == "Gachibowli"
    assert job_data["area_location"] == "Financial District"
    assert job_data["formatted_location"] == "Financial District, Gachibowli, Rangareddy, Telangana, India"

    # Legacy job without FKs continues to display properly
    org = EmployerOrganisation.objects.first()
    legacy = Job.objects.create(
        organisation=org,
        title="Legacy Math Teacher",
        track="TEACHING",
        category_name="Primary (PRT)",
        city="Jaipur",
        state="Rajasthan",
        country="India",
        description="Legacy record",
        status=Job.Status.ACTIVE,
    )
    assert legacy.formatted_location == "Jaipur, Rajasthan, India"
