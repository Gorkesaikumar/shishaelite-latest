import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import OTPVerification, User, UserSession
from apps.applications.models import JobApplication, SavedJob
from apps.candidates.models import CandidateProfile, CandidateSkill
from apps.employers.models import EmployerOrganisation
from apps.jobs.models import Job


@pytest.fixture
def api_client():
    return APIClient()


@pytest.mark.django_db
def test_auth_lifecycle_sessions_and_security(api_client, settings):
    settings.CELERY_TASK_ALWAYS_EAGER = True
    settings.DEBUG = True

    # 1. Invalid phone & duplicate email rejected
    bad_phone = api_client.post(
        "/api/v1/auth/register/candidate/",
        {
            "full_name": "Test Candidate",
            "email": "cand1@example.com",
            "mobile_number": "123",
            "password": "StrongPassword123!",
            "preferred_category": "TEACHING",
            "consent_accepted": True,
        },
        format="json",
    )
    assert bad_phone.status_code == 400

    # 2. Successful registration (mobile client receives refresh token too)
    reg = api_client.post(
        "/api/v1/auth/register/candidate/",
        {
            "full_name": "Candidate One",
            "email": "Cand1@Example.com",
            "mobile_number": "+91 98765 43210",
            "password": "StrongPassword123!",
            "preferred_category": "TEACHING",
            "consent_accepted": True,
        },
        HTTP_X_CLIENT_TYPE="mobile",
        format="json",
    )
    assert reg.status_code == 201
    assert reg.data["user"]["email"] == "cand1@example.com"
    assert reg.data["user"]["role"] == "CANDIDATE"
    assert "access" in reg.data
    assert "refresh" in reg.data
    dev_otp = reg.data.get("dev_otp")
    assert dev_otp

    # Duplicate email rejected
    dup = api_client.post(
        "/api/v1/auth/register/candidate/",
        {
            "full_name": "Candidate Dup",
            "email": "cand1@example.com",
            "mobile_number": "9876543211",
            "password": "StrongPassword123!",
            "consent_accepted": True,
        },
        format="json",
    )
    assert dup.status_code == 400

    # 3. Verify email
    verify = api_client.post(
        "/api/v1/auth/verify-email/",
        {"email": "cand1@example.com", "code": dev_otp},
        format="json",
    )
    assert verify.status_code == 200
    assert verify.data["verified"] is True

    # 4. Wrong password login fails cleanly
    bad_login = api_client.post(
        "/api/v1/auth/login/",
        {"email": "cand1@example.com", "password": "WrongPassword123!"},
        format="json",
    )
    assert bad_login.status_code == 401

    # 5. Valid login creates a new session
    login = api_client.post(
        "/api/v1/auth/login/",
        {"email": "cand1@example.com", "password": "StrongPassword123!"},
        HTTP_X_CLIENT_TYPE="mobile",
        format="json",
    )
    assert login.status_code == 200
    access = login.data["access"]
    refresh_1 = login.data["refresh"]

    # 6. Token refresh rotates refresh token and blacklists old one
    ref = api_client.post(
        "/api/v1/auth/refresh/",
        {"refresh": refresh_1},
        HTTP_X_CLIENT_TYPE="mobile",
        format="json",
    )
    assert ref.status_code == 200
    refresh_2 = ref.data["refresh"]
    assert refresh_2 != refresh_1

    # Old rotated refresh token must fail
    reuse_old = api_client.post(
        "/api/v1/auth/refresh/",
        {"refresh": refresh_1},
        format="json",
    )
    assert reuse_old.status_code == 401

    # 7. Session listing & logout-all revokes all sessions
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    sessions = api_client.get("/api/v1/auth/sessions/")
    assert sessions.status_code == 200
    assert len(sessions.data["sessions"]) >= 1

    logout_all = api_client.post("/api/v1/auth/logout-all/")
    assert logout_all.status_code == 200

    # Refresh after logout-all must be rejected
    api_client.credentials()
    ref_after_revoke = api_client.post(
        "/api/v1/auth/refresh/",
        {"refresh": refresh_2},
        format="json",
    )
    assert ref_after_revoke.status_code == 401

    # 8. Forgot password anti-enumeration
    fp_missing = api_client.post(
        "/api/v1/auth/forgot-password/",
        {"email": "nobody@example.com"},
        format="json",
    )
    assert fp_missing.status_code == 200

    fp_real = api_client.post(
        "/api/v1/auth/forgot-password/",
        {"email": "cand1@example.com"},
        format="json",
    )
    assert fp_real.status_code == 200
    reset_code = fp_real.data["dev_otp"]

    reset_resp = api_client.post(
        "/api/v1/auth/reset-password/",
        {
            "email": "cand1@example.com",
            "code": reset_code,
            "new_password": "NewStrongPassword123!",
        },
        format="json",
    )
    assert reset_resp.status_code == 200


@pytest.mark.django_db
def test_candidate_dashboard_and_cross_user_isolation(api_client):
    # Create Candidate A and Candidate B
    cand_a = User.objects.create_user(
        email="canda@example.com",
        password="Password123!",
        full_name="Candidate A",
        role=User.Role.CANDIDATE,
    )
    prof_a = CandidateProfile.objects.create(
        user=cand_a,
        primary_category="TEACHING",
        preferred_locations=["Bengaluru"],
        teaching_subjects=["Mathematics"],
    )
    skill_a = CandidateSkill.objects.create(candidate=prof_a, skill="Mathematics", proficiency="EXPERT")

    cand_b = User.objects.create_user(
        email="candb@example.com",
        password="Password123!",
        full_name="Candidate B",
        role=User.Role.CANDIDATE,
    )
    CandidateProfile.objects.create(user=cand_b, primary_category="NON_TEACHING")

    # Create a real verified employer & active job
    emp = User.objects.create_user(
        email="emp@school.edu.in",
        password="Password123!",
        full_name="Principal",
        role=User.Role.EMPLOYER_OWNER,
    )
    org = EmployerOrganisation.objects.create(
        name="National School",
        organisation_type="K-12 School",
        address="1 Road",
        city="Bengaluru",
        state="Karnataka",
        verification_status="VERIFIED",
    )
    job = Job.objects.create(
        organisation=org,
        posted_by=emp,
        title="PGT Mathematics",
        track=Job.Track.TEACHING,
        category_name="PGT",
        subject_or_department="Mathematics",
        city="Bengaluru",
        state="Karnataka",
        description="Teach math.",
        status=Job.Status.ACTIVE,
        published_at=timezone.now(),
    )
    JobApplication.objects.create(job=job, candidate=prof_a, status=JobApplication.Status.SHORTLISTED)
    SavedJob.objects.create(candidate=prof_a, job=job)

    # Unauthenticated request rejected
    assert api_client.get("/api/v1/candidates/me/dashboard/").status_code == 401

    # Candidate A sees real stats
    api_client.force_authenticate(user=cand_a)
    dash = api_client.get("/api/v1/candidates/me/dashboard/")
    assert dash.status_code == 200
    assert dash.data["application_stats"]["total"] == 1
    assert dash.data["application_stats"]["shortlisted"] == 1
    assert dash.data["saved_jobs_count"] == 1
    assert dash.data["completion"]["score"] >= 15

    # Candidate B cannot delete Candidate A's skill
    api_client.force_authenticate(user=cand_b)
    del_resp = api_client.delete(f"/api/v1/candidates/skills/{skill_a.id}/")
    assert del_resp.status_code in (403, 404)
