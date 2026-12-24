import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.employers.models import EmployerOrganisation, EmployerUser, InstitutionBranch
from apps.jobs.models import Job


@pytest.fixture
def api_client():
    return APIClient()


@pytest.mark.django_db
def test_employer_auth_isolation_and_permissions(api_client):
    # Candidate denied employer login
    cand = User.objects.create_user(
        email="cand_emp_test@example.com",
        password="Password123!",
        full_name="Cand",
        role=User.Role.CANDIDATE,
    )
    resp = api_client.post(
        "/api/v1/auth/employer/login/",
        {"email": "cand_emp_test@example.com", "password": "Password123!"},
        format="json",
    )
    assert resp.status_code in (401, 403)

    # Institution A (VERIFIED) + Owner + Recruiter
    owner_a = User.objects.create_user(
        email="owner_a@schoola.edu.in",
        password="Password123!",
        full_name="Owner A",
        role=User.Role.EMPLOYER_OWNER,
    )
    org_a = EmployerOrganisation.objects.create(
        name="School A",
        organisation_type="K-12 School",
        address="1 Road",
        city="Bengaluru",
        state="Karnataka",
        verification_status="VERIFIED",
    )
    EmployerUser.objects.create(organisation=org_a, user=owner_a, member_role="OWNER")

    rec_a = User.objects.create_user(
        email="rec_a@schoola.edu.in",
        password="Password123!",
        full_name="Recruiter A",
        role=User.Role.EMPLOYER_RECRUITER,
    )
    rec_a_member = EmployerUser.objects.create(organisation=org_a, user=rec_a, member_role="RECRUITER")

    # Institution B (PENDING) + Owner
    owner_b = User.objects.create_user(
        email="owner_b@schoolb.edu.in",
        password="Password123!",
        full_name="Owner B",
        role=User.Role.EMPLOYER_OWNER,
    )
    org_b = EmployerOrganisation.objects.create(
        name="School B",
        organisation_type="K-12 School",
        address="2 Road",
        city="Pune",
        state="Maharashtra",
        verification_status="PENDING",
    )
    EmployerUser.objects.create(organisation=org_b, user=owner_b, member_role="OWNER")
    branch_b = InstitutionBranch.objects.create(
        organisation=org_b, name="Branch B", address="2 Road", city="Pune", state="Maharashtra"
    )

    # Valid employer login succeeds
    login_a = api_client.post(
        "/api/v1/auth/employer/login/",
        {"email": "owner_a@schoola.edu.in", "password": "Password123!"},
        format="json",
    )
    assert login_a.status_code == 200

    # Pending institution B cannot post a job
    api_client.force_authenticate(user=owner_b)
    post_pending = api_client.post(
        "/api/v1/jobs/employer/",
        {
            "title": "TGT Science",
            "track": "TEACHING",
            "category_name": "TGT",
            "city": "Pune",
            "state": "Maharashtra",
            "description": "Teach science.",
        },
        format="json",
    )
    assert post_pending.status_code == 403

    # Institution A cannot access Institution B's branch
    api_client.force_authenticate(user=owner_a)
    assert api_client.get(f"/api/v1/employers/branches/{branch_b.id}/").status_code == 404

    # Verified Institution A can create a job and duplicate it as DRAFT
    job_resp = api_client.post(
        "/api/v1/jobs/employer/",
        {
            "title": "PGT Chemistry",
            "track": "TEACHING",
            "category_name": "PGT",
            "city": "Bengaluru",
            "state": "Karnataka",
            "description": "Teach chemistry.",
            "confirm_accurate_no_fee": True,
            "status": "PENDING_REVIEW",
        },
        format="json",
    )
    assert job_resp.status_code == 201
    dup_resp = api_client.post(f"/api/v1/jobs/employer/{job_resp.data['id']}/duplicate/")
    assert dup_resp.status_code == 201
    assert dup_resp.data["status"] == Job.Status.DRAFT

    # Recruiter cannot add other recruiters
    api_client.force_authenticate(user=rec_a)
    add_rec = api_client.post(
        "/api/v1/employers/recruiters/",
        {"full_name": "Other", "email": "other@schoola.edu.in"},
        format="json",
    )
    assert add_rec.status_code == 403

    # Owner can revoke recruiter access
    api_client.force_authenticate(user=owner_a)
    rev = api_client.post(f"/api/v1/employers/recruiters/{rec_a_member.id}/toggle-active/")
    assert rev.status_code == 200
    assert rev.data["is_active"] is False

    # Suspended org cannot log in
    org_a.verification_status = "SUSPENDED"
    org_a.save(update_fields=["verification_status"])
    api_client.force_authenticate(user=None)
    susp_login = api_client.post(
        "/api/v1/auth/employer/login/",
        {"email": "owner_a@schoola.edu.in", "password": "Password123!"},
        format="json",
    )
    assert susp_login.status_code in (401, 403)
