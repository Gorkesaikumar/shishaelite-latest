import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.audit.models import AuditLog
from apps.employers.models import EmployerOrganisation, EmployerUser
from apps.jobs.models import Job


@pytest.fixture
def admin_user(db):
    return User.objects.create_user(
        email="job_superadmin@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Platform Super Admin",
        role="SUPER_ADMIN",
    )


@pytest.fixture
def moderator_user(db):
    return User.objects.create_user(
        email="job_mod@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Job Moderator",
        role="MODERATOR",
    )


@pytest.fixture
def candidate_user(db):
    return User.objects.create_user(
        email="job_cand@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Job Candidate",
        role="CANDIDATE",
    )


@pytest.fixture
def verified_recruiter(db):
    org = EmployerOrganisation.objects.create(
        name="Nextora Institutions",
        organisation_type="K-12 School",
        official_email="hr@nextora.test",
        contact_person="Principal Nextora",
        contact_mobile="9876543210",
        address="Hyderabad",
        city="Hyderabad",
        state="Telangana",
        verification_status=EmployerOrganisation.VerificationStatus.VERIFIED,
    )
    user = User.objects.create_user(
        email="recruiter@nextora.test",
        password="StrongPassword123!",
        full_name="Nextora Recruiter",
        role="EMPLOYER_OWNER",
    )
    EmployerUser.objects.create(organisation=org, user=user, member_role="OWNER", is_active=True)
    return org, user


@pytest.fixture
def suspended_org(db):
    return EmployerOrganisation.objects.create(
        name="Suspended Academy",
        organisation_type="School",
        official_email="bad@suspended.test",
        contact_person="Bad Actor",
        contact_mobile="9000000000",
        address="Nowhere",
        city="Pune",
        state="Maharashtra",
        verification_status=EmployerOrganisation.VerificationStatus.SUSPENDED,
    )


@pytest.mark.django_db
def test_strict_approval_and_publish_state_machine(admin_user, moderator_user, verified_recruiter):
    org, rec_user = verified_recruiter
    job = Job.objects.create(
        organisation=org,
        posted_by=rec_user,
        title="TGT Physics",
        track="TEACHING",
        category_name="TGT",
        city="Hyderabad",
        state="Telangana",
        description="Teach Physics to Grades 8-10.",
        status=Job.Status.PENDING_REVIEW,
    )

    client = APIClient()
    client.force_authenticate(user=admin_user)

    # 1. Approve pending job -> transitions to APPROVED (NOT ACTIVE/published!)
    r1 = client.post(f"/api/v1/jobs/admin-moderation/{job.id}/approve/", {}, format="json")
    assert r1.status_code == 200
    assert r1.data["status"] == Job.Status.APPROVED
    assert "APPROVE" not in r1.data["allowed_actions"]
    assert "PUBLISH" in r1.data["allowed_actions"]
    assert r1.data["approved_by_name"] == "Platform Super Admin"

    # 2. Repeated approval attempt is REJECTED by backend
    r2 = client.post(f"/api/v1/jobs/admin-moderation/{job.id}/approve/", {}, format="json")
    assert r2.status_code == 400
    assert "already been approved" in str(r2.data).lower()

    # 3. Not yet visible on public jobs API
    pub = APIClient()
    assert pub.get(f"/api/v1/jobs/{job.slug}/").status_code == 404

    # 4. Moderator CANNOT directly publish
    mod_client = APIClient()
    mod_client.force_authenticate(user=moderator_user)
    assert mod_client.post(f"/api/v1/jobs/admin-moderation/{job.id}/publish/", {}, format="json").status_code == 403

    # 5. Admin publishes approved job -> ACTIVE (Published)
    r3 = client.post(f"/api/v1/jobs/admin-moderation/{job.id}/publish/", {}, format="json")
    assert r3.status_code == 200
    assert r3.data["status"] == Job.Status.ACTIVE
    assert "APPROVE" not in r3.data["allowed_actions"]
    assert "PUBLISH" not in r3.data["allowed_actions"]
    assert "UNPUBLISH" in r3.data["allowed_actions"]

    # 6. Approving a published/ACTIVE job is REJECTED by backend (including legacy /moderate/)
    assert client.post(f"/api/v1/jobs/admin-moderation/{job.id}/approve/", {}, format="json").status_code == 400
    assert (
        client.post(
            f"/api/v1/jobs/admin-moderation/{job.id}/moderate/",
            {"status": "ACTIVE"},
            format="json",
        ).status_code
        == 400
    )

    # 7. Visible publicly, without leaking internal admin identities
    pub_detail = pub.get(f"/api/v1/jobs/{job.slug}/")
    assert pub_detail.status_code == 200
    assert "approved_by" not in pub_detail.data
    assert "published_by" not in pub_detail.data

    # 8. Unpublish hides from public
    unpub = client.post(f"/api/v1/jobs/admin-moderation/{job.id}/unpublish/", {}, format="json")
    assert unpub.status_code == 200
    assert unpub.data["status"] == Job.Status.PAUSED
    assert pub.get(f"/api/v1/jobs/{job.slug}/").status_code == 404

    assert AuditLog.objects.filter(target_type="Job", target_id=str(job.id)).count() >= 3


@pytest.mark.django_db
def test_admin_create_and_publish_platform_and_on_behalf(admin_user, candidate_user, verified_recruiter, suspended_org):
    org, rec_user = verified_recruiter
    client = APIClient()
    client.force_authenticate(user=admin_user)

    # 1. Recruiter options excludes suspended and platform orgs
    opts = client.get("/api/v1/jobs/admin-moderation/recruiter-options/")
    assert opts.status_code == 200
    opt_names = [o["name"] for o in opts.data["results"]]
    assert "Nextora Institutions" in opt_names
    assert "Suspended Academy" not in opt_names

    # 2. Cannot create/publish for a suspended org
    bad_res = client.post(
        "/api/v1/jobs/admin-moderation/admin-create/",
        {
            "publishing_mode": "ON_BEHALF_OF_RECRUITER",
            "organisation_id": str(suspended_org.id),
            "publish_action": "PUBLISH_NOW",
            "title": "Should Fail",
            "description": "Desc",
            "track": "TEACHING",
            "category_name": "TGT",
            "state": "Maharashtra",
            "city": "Pune",
        },
        format="json",
    )
    assert bad_res.status_code == 400

    # 3. Publish as ShikshaElite Admin (platform org created explicitly, no fake recruiter user)
    adm_res = client.post(
        "/api/v1/jobs/admin-moderation/admin-create/",
        {
            "publishing_mode": "ADMIN",
            "publish_action": "PUBLISH_NOW",
            "title": "Academic Coordinator",
            "description": "Lead academic operations across partner schools.",
            "track": "LEADERSHIP",
            "category_name": "Academic Coordinator",
            "state": "Karnataka",
            "city": "Bengaluru",
            "hide_salary": True,
            "salary_min": 40000,
            "salary_max": 60000,
        },
        format="json",
    )
    assert adm_res.status_code == 201, adm_res.data
    assert adm_res.data["status"] == Job.Status.ACTIVE
    assert adm_res.data["organisation_name"] == "ShikshaElite"
    assert adm_res.data["is_platform_org"] is True
    assert adm_res.data["publishing_mode"] == "ADMIN"
    assert EmployerUser.objects.filter(organisation__is_platform=True).count() == 0

    # Public sees salary hidden
    pub = APIClient()
    pub_res = pub.get(f"/api/v1/jobs/{adm_res.data['slug']}/")
    assert pub_res.status_code == 200
    assert pub_res.data["salary_min"] is None
    assert pub_res.data["salary_max"] is None

    # 4. Publish ON_BEHALF_OF_RECRUITER -> recruiter sees it in their dashboard!
    ob_res = client.post(
        "/api/v1/jobs/admin-moderation/admin-create/",
        {
            "publishing_mode": "ON_BEHALF_OF_RECRUITER",
            "organisation_id": str(org.id),
            "publish_action": "PUBLISH_NOW",
            "title": "PGT Mathematics",
            "description": "Senior secondary mathematics faculty.",
            "track": "TEACHING",
            "category_name": "PGT",
            "state": "Telangana",
            "city": "Hyderabad",
        },
        format="json",
    )
    assert ob_res.status_code == 201, ob_res.data
    assert ob_res.data["organisation_name"] == "Nextora Institutions"
    assert ob_res.data["publishing_mode"] == "ON_BEHALF_OF_RECRUITER"

    rec_client = APIClient()
    rec_client.force_authenticate(user=rec_user)
    rec_jobs = rec_client.get("/api/v1/jobs/employer/")
    assert rec_jobs.status_code == 200
    rec_titles = [j["title"] for j in rec_jobs.data["results"]]
    assert "PGT Mathematics" in rec_titles
    assert "Academic Coordinator" not in rec_titles  # Platform job must NOT leak to recruiter

    # 5. Candidate cannot call admin-create
    cand_client = APIClient()
    cand_client.force_authenticate(user=candidate_user)
    assert cand_client.post("/api/v1/jobs/admin-moderation/admin-create/", {}, format="json").status_code == 403
