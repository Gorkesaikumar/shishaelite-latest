from datetime import timedelta
import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.employers.models import EmployerOrganisation
from apps.jobs.models import Job


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def seeded_jobs():
    user = User.objects.create_user(
        email="hr@eliteacademy.edu.in",
        password="Password123!",
        full_name="HR Lead",
        role=User.Role.EMPLOYER_OWNER,
    )
    verified_org = EmployerOrganisation.objects.create(
        name="Elite Public Academy",
        organisation_type="K-12 School",
        address="100 Main Road",
        city="Hyderabad",
        state="Telangana",
        verification_status="VERIFIED",
    )
    pending_org = EmployerOrganisation.objects.create(
        name="Pending School",
        organisation_type="K-12 School",
        address="10 Side Road",
        city="Pune",
        state="Maharashtra",
        verification_status="PENDING",
    )

    now = timezone.now()
    today = timezone.localdate()

    active_math = Job.objects.create(
        organisation=verified_org,
        posted_by=user,
        title="PGT Mathematics Teacher",
        track=Job.Track.TEACHING,
        category_name="Senior Secondary (PGT)",
        subject_or_department="Mathematics",
        city="Hyderabad",
        state="Telangana",
        employment_type=Job.EmploymentType.FULL_TIME,
        work_mode=Job.WorkMode.ON_SITE,
        description="Teach Grade 11 and 12 Mathematics.",
        status=Job.Status.ACTIVE,
        published_at=now,
        closing_date=today + timedelta(days=15),
    )

    active_principal = Job.objects.create(
        organisation=verified_org,
        posted_by=user,
        title="School Principal",
        track=Job.Track.LEADERSHIP,
        category_name="School Management & Principal",
        subject_or_department="Academic Leadership",
        city="Bengaluru",
        state="Karnataka",
        employment_type=Job.EmploymentType.CONTRACT,
        work_mode=Job.WorkMode.ON_SITE,
        description="Lead K-12 campus operations.",
        status=Job.Status.ACTIVE,
        published_at=now,
    )

    active_remote_admin = Job.objects.create(
        organisation=verified_org,
        posted_by=user,
        title="HR & Admissions Coordinator",
        track=Job.Track.NON_TEACHING,
        category_name="Administrative & HR",
        subject_or_department="Administration",
        city="Remote",
        state="Delhi",
        employment_type=Job.EmploymentType.PART_TIME,
        work_mode=Job.WorkMode.REMOTE,
        description="Coordinate remote admissions.",
        status=Job.Status.ACTIVE,
        published_at=now,
    )

    # Excluded records:
    Job.objects.create(
        organisation=verified_org,
        posted_by=user,
        title="Draft Physics Teacher",
        track=Job.Track.TEACHING,
        category_name="Senior Secondary (PGT)",
        subject_or_department="Physics",
        city="Hyderabad",
        state="Telangana",
        description="Draft only.",
        status=Job.Status.DRAFT,
    )
    Job.objects.create(
        organisation=verified_org,
        posted_by=user,
        title="Expired Chemistry Teacher",
        track=Job.Track.TEACHING,
        category_name="Senior Secondary (PGT)",
        subject_or_department="Chemistry",
        city="Hyderabad",
        state="Telangana",
        description="Expired.",
        status=Job.Status.ACTIVE,
        closing_date=today - timedelta(days=2),
    )
    Job.objects.create(
        organisation=pending_org,
        posted_by=user,
        title="Unverified Biology Teacher",
        track=Job.Track.TEACHING,
        category_name="Senior Secondary (PGT)",
        subject_or_department="Biology",
        city="Pune",
        state="Maharashtra",
        description="Unverified org.",
        status=Job.Status.ACTIVE,
    )

    return {
        "active_math": active_math,
        "active_principal": active_principal,
        "active_remote_admin": active_remote_admin,
    }


@pytest.mark.django_db
def test_public_job_search_filters_and_exclusions(api_client, seeded_jobs):
    # 1. Empty search returns only active, verified, non-expired jobs
    resp = api_client.get("/api/v1/jobs/")
    assert resp.status_code == 200
    assert resp.data["count"] == 3
    titles = {item["title"] for item in resp.data["results"]}
    assert titles == {"PGT Mathematics Teacher", "School Principal", "HR & Admissions Coordinator"}

    # 2. Keyword q + category + location + employment_type combined
    resp = api_client.get(
        "/api/v1/jobs/?q=Mathematics&category=teaching&location=Hyderabad&employment_type=FULL_TIME"
    )
    assert resp.status_code == 200
    assert resp.data["count"] == 1
    assert resp.data["results"][0]["title"] == "PGT Mathematics Teacher"

    # 3. Remote location filter
    resp = api_client.get("/api/v1/jobs/?location=remote")
    assert resp.status_code == 200
    assert resp.data["count"] == 1
    assert resp.data["results"][0]["title"] == "HR & Admissions Coordinator"

    # 4. Administrative category filter
    resp = api_client.get("/api/v1/jobs/?category=administrative")
    assert resp.status_code == 200
    assert resp.data["count"] == 1
    assert resp.data["results"][0]["title"] == "HR & Admissions Coordinator"

    # 5. Leadership category filter
    resp = api_client.get("/api/v1/jobs/?category=leadership")
    assert resp.status_code == 200
    assert resp.data["count"] == 1
    assert resp.data["results"][0]["title"] == "School Principal"

    # 6. Empty results for non-matching query
    resp = api_client.get("/api/v1/jobs/?q=NonExistentRoleXYZ")
    assert resp.status_code == 200
    assert resp.data["count"] == 0
    assert resp.data["results"] == []

    # 7. /api/jobs/ alias works identically
    resp = api_client.get("/api/jobs/?q=Principal")
    assert resp.status_code == 200
    assert resp.data["count"] == 1


@pytest.mark.django_db
def test_public_job_suggestions_excludes_unpublished(api_client, seeded_jobs):
    resp = api_client.get("/api/v1/jobs/suggestions/?q=Math")
    assert resp.status_code == 200
    assert "PGT Mathematics Teacher" in resp.data["suggestions"]

    # Draft/expired/unverified must not appear
    resp = api_client.get("/api/v1/jobs/suggestions/?q=Draft")
    assert resp.status_code == 200
    assert resp.data["suggestions"] == []

    resp = api_client.get("/api/v1/jobs/suggestions/?q=Expired")
    assert resp.status_code == 200
    assert resp.data["suggestions"] == []
