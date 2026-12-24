import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.employers.models import EmployerOrganisation
from apps.jobs.models import Job


@pytest.fixture
def api_client():
    return APIClient()


@pytest.mark.django_db
def test_end_to_end_recruitment_workflow(api_client, settings, tmp_path):
    settings.CELERY_TASK_ALWAYS_EAGER = True
    settings.PRIVATE_MEDIA_ROOT = tmp_path

    # 1. Admin user
    admin_user = User.objects.create_superuser(
        email="admin@shikshaelite.com",
        password="AdminPassword123!",
        full_name="Shiksha Admin",
    )

    # 2. Employer registers
    emp_resp = api_client.post(
        "/api/v1/employers/register/",
        {
            "full_name": "Dr. Ananya Rao",
            "email": "principal@greenwood.edu.in",
            "mobile_number": "9876543210",
            "password": "EmployerPass123!",
            "institution_name": "Greenwood International School",
            "organisation_type": "K-12 School",
            "address": "12 Sarjapur Road",
            "city": "Bengaluru",
            "state": "Karnataka",
            "curriculum_boards": ["CBSE"],
            "consent_accepted": True,
        },
        format="json",
    )
    assert emp_resp.status_code == 201
    org_id = emp_resp.data["organisation"]["id"]
    assert emp_resp.data["organisation"]["verification_status"] == "PENDING"

    # 3. Unverified employer cannot publish/create job
    emp_client = APIClient()
    emp_client.credentials(HTTP_AUTHORIZATION=f"Bearer {emp_resp.data['access']}")
    blocked_job = emp_client.post(
        "/api/v1/jobs/employer/",
        {
            "title": "PGT Physics Teacher",
            "track": "TEACHING",
            "category_name": "Senior Secondary (PGT)",
            "subject_or_department": "Physics",
            "city": "Bengaluru",
            "state": "Karnataka",
            "description": "Teach grades 11 and 12 CBSE Physics.",
        },
        format="json",
    )
    assert blocked_job.status_code == 403

    # 4. Admin verifies employer
    admin_client = APIClient()
    admin_login = admin_client.post(
        "/api/v1/admin/auth/login/",
        {"email": "admin@shikshaelite.com", "password": "AdminPassword123!"},
        format="json",
    )
    assert admin_login.status_code == 200
    admin_client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_login.data['access']}")

    verify_resp = admin_client.post(
        f"/api/v1/employers/admin-list/{org_id}/moderate/",
        {"verification_status": "VERIFIED", "verification_notes": "Registration verified."},
        format="json",
    )
    assert verify_resp.status_code == 200
    assert verify_resp.data["verification_status"] == "VERIFIED"

    # 5. Verified employer creates and submits job for moderation
    job_resp = emp_client.post(
        "/api/v1/jobs/employer/",
        {
            "title": "PGT Physics Teacher",
            "track": "TEACHING",
            "category_name": "Senior Secondary (PGT)",
            "subject_or_department": "Physics",
            "city": "Bengaluru",
            "state": "Karnataka",
            "salary_min": 50000,
            "salary_max": 70000,
            "salary_period": "MONTHLY",
            "min_experience_years": 3,
            "qualification_required": "M.Sc Physics, B.Ed",
            "description": "Teach grades 11 and 12 CBSE Physics.",
            "status": "PENDING_REVIEW",
            "confirm_accurate_no_fee": True,
        },
        format="json",
    )
    assert job_resp.status_code == 201
    job_id = job_resp.data["id"]
    job_slug = job_resp.data["slug"]
    assert job_resp.data["status"] == "PENDING_REVIEW"

    # Public search does NOT show unapproved job
    pub_before = api_client.get("/api/v1/jobs/")
    assert pub_before.status_code == 200
    assert pub_before.data["count"] == 0

    # 6. Admin approves job
    mod_resp = admin_client.post(
        f"/api/v1/jobs/admin-moderation/{job_id}/moderate/",
        {"status": "ACTIVE", "moderation_notes": "Approved for publication."},
        format="json",
    )
    assert mod_resp.status_code == 200
    assert mod_resp.data["status"] == "ACTIVE"

    # Public search now shows the job
    pub_after = api_client.get("/api/v1/jobs/?track=TEACHING&city=Bengaluru")
    assert pub_after.status_code == 200
    assert pub_after.data["count"] == 1
    assert pub_after.data["results"][0]["slug"] == job_slug

    # 7. Candidate registers, uploads resume, and applies
    cand_resp = api_client.post(
        "/api/v1/auth/register/candidate/",
        {
            "full_name": "Rohan Sharma",
            "email": "rohan.sharma@example.com",
            "mobile_number": "9988776655",
            "password": "CandidatePass123!",
            "consent_accepted": True,
            "preferred_category": "TEACHING",
        },
        format="json",
    )
    assert cand_resp.status_code == 201
    cand_client = APIClient()
    cand_client.credentials(HTTP_AUTHORIZATION=f"Bearer {cand_resp.data['access']}")

    pdf_file = SimpleUploadedFile("rohan_cv.pdf", b"%PDF-1.4 test resume", content_type="application/pdf")
    doc_resp = cand_client.post(
        "/api/v1/candidates/documents/",
        {"file": pdf_file, "doc_type": "RESUME", "title": "Rohan Resume"},
        format="multipart",
    )
    assert doc_resp.status_code == 201

    apply_resp = cand_client.post(
        "/api/v1/applications/my/",
        {"job": job_id, "cover_note": "5 years CBSE PGT Physics experience."},
        format="json",
    )
    assert apply_resp.status_code == 201
    app_id = apply_resp.data["id"]
    assert apply_resp.data["status"] == "SUBMITTED"

    # 8. Candidate cannot access employer admin or moderation routes
    assert cand_client.get("/api/v1/admin/overview/").status_code == 403
    assert cand_client.get("/api/v1/applications/employer/").status_code == 403

    # 9. Employer opens application -> status becomes VIEWED, then shortlists
    detail_resp = emp_client.get(f"/api/v1/applications/employer/{app_id}/")
    assert detail_resp.status_code == 200
    assert detail_resp.data["status"] == "VIEWED"

    shortlist_resp = emp_client.post(
        f"/api/v1/applications/employer/{app_id}/update_stage/",
        {"status": "SHORTLISTED", "notes": "Strong CBSE experience."},
        format="json",
    )
    assert shortlist_resp.status_code == 200
    assert shortlist_resp.data["status"] == "SHORTLISTED"

    # 10. Admin overview reflects real database counts
    overview = admin_client.get("/api/v1/admin/overview/")
    assert overview.status_code == 200
    assert overview.data["total_candidates"] == 1
    assert overview.data["total_employers"] == 1
    assert overview.data["active_vacancies"] == 1
    assert overview.data["total_applications"] == 1
