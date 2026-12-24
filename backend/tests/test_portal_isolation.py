import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.candidates.models import CandidateProfile
from apps.employers.models import EmployerOrganisation, EmployerUser


@pytest.mark.django_db
def test_multi_portal_authentication_and_role_isolation():
    api_client = APIClient()
    # Create users across all portal roles
    super_admin = User.objects.create_user(
        email="superadmin_iso@shikshaelite.com",
        password="Password123!",
        full_name="Super Admin",
        role=User.Role.SUPER_ADMIN,
        is_staff=True,
        is_superuser=True,
    )
    normal_admin = User.objects.create_user(
        email="admin_iso@shikshaelite.com",
        password="Password123!",
        full_name="Normal Admin",
        role=User.Role.ADMIN,
        is_staff=True,
    )
    candidate = User.objects.create_user(
        email="candidate_iso@example.com",
        password="Password123!",
        full_name="Candidate User",
        role=User.Role.CANDIDATE,
    )
    CandidateProfile.objects.create(user=candidate)

    org = EmployerOrganisation.objects.create(
        name="Verified Academy",
        organisation_type="K-12 School",
        address="10 Main St",
        city="Bengaluru",
        state="Karnataka",
        verification_status="VERIFIED",
    )
    recruiter = User.objects.create_user(
        email="recruiter_iso@academy.edu.in",
        password="Password123!",
        full_name="Recruiter User",
        role=User.Role.EMPLOYER_RECRUITER,
    )
    EmployerUser.objects.create(
        organisation=org,
        user=recruiter,
        member_role=EmployerUser.MemberRole.RECRUITER,
    )

    # 1. Super Admin: denied on candidate & employer, allowed on admin
    for url in ("/api/v1/candidate/auth/login/", "/api/v1/auth/login/"):
        resp = api_client.post(
            url, {"email": super_admin.email, "password": "Password123!"}, format="json"
        )
        assert resp.status_code == 401
        assert "access" not in resp.data
        assert "refresh_token" not in resp.cookies

    for url in ("/api/v1/employer/auth/login/", "/api/v1/auth/employer/login/"):
        resp = api_client.post(
            url, {"email": super_admin.email, "password": "Password123!"}, format="json"
        )
        assert resp.status_code == 401
        assert "access" not in resp.data

    admin_login = api_client.post(
        "/api/v1/admin/auth/login/",
        {"email": super_admin.email, "password": "Password123!"},
        format="json",
    )
    assert admin_login.status_code == 200
    assert admin_login.data["portal"] == "admin"
    super_admin_token = admin_login.data["access"]

    # 2. Normal Admin: denied on candidate & employer, allowed on admin
    assert (
        api_client.post(
            "/api/v1/candidate/auth/login/",
            {"email": normal_admin.email, "password": "Password123!"},
            format="json",
        ).status_code
        == 401
    )
    assert (
        api_client.post(
            "/api/v1/employer/auth/login/",
            {"email": normal_admin.email, "password": "Password123!"},
            format="json",
        ).status_code
        == 401
    )
    normal_admin_login = api_client.post(
        "/api/v1/admin/auth/login/",
        {"email": normal_admin.email, "password": "Password123!"},
        format="json",
    )
    assert normal_admin_login.status_code == 200
    assert normal_admin_login.data["portal"] == "admin"

    # 3. Candidate: allowed on candidate, denied on employer & admin
    cand_login = api_client.post(
        "/api/v1/candidate/auth/login/",
        {"email": candidate.email, "password": "Password123!"},
        format="json",
    )
    assert cand_login.status_code == 200
    assert cand_login.data["portal"] == "candidate"
    cand_token = cand_login.data["access"]

    assert (
        api_client.post(
            "/api/v1/employer/auth/login/",
            {"email": candidate.email, "password": "Password123!"},
            format="json",
        ).status_code
        == 401
    )
    assert (
        api_client.post(
            "/api/v1/admin/auth/login/",
            {"email": candidate.email, "password": "Password123!"},
            format="json",
        ).status_code
        == 401
    )

    # 4. Recruiter: allowed on employer, denied on candidate & admin
    rec_login = api_client.post(
        "/api/v1/employer/auth/login/",
        {"email": recruiter.email, "password": "Password123!"},
        format="json",
    )
    assert rec_login.status_code == 200
    assert rec_login.data["portal"] == "employer"
    rec_token = rec_login.data["access"]

    assert (
        api_client.post(
            "/api/v1/candidate/auth/login/",
            {"email": recruiter.email, "password": "Password123!"},
            format="json",
        ).status_code
        == 401
    )
    assert (
        api_client.post(
            "/api/v1/admin/auth/login/",
            {"email": recruiter.email, "password": "Password123!"},
            format="json",
        ).status_code
        == 401
    )

    # 5. Anti-enumeration: wrong password vs wrong portal produce identical generic 401
    wrong_pwd = api_client.post(
        "/api/v1/candidate/auth/login/",
        {"email": candidate.email, "password": "WrongPassword!"},
        format="json",
    )
    wrong_portal = api_client.post(
        "/api/v1/candidate/auth/login/",
        {"email": super_admin.email, "password": "Password123!"},
        format="json",
    )
    assert wrong_pwd.status_code == wrong_portal.status_code == 401
    assert wrong_pwd.data == wrong_portal.data

    # 6. Cross-portal JWT token abuse against protected endpoints
    # Super Admin token rejected on Candidate & Employer APIs
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {super_admin_token}")
    assert api_client.get("/api/v1/candidates/profile/").status_code == 403
    assert api_client.get("/api/v1/employers/organisation/").status_code == 403
    assert api_client.get("/api/v1/admin/overview/").status_code == 200

    # Candidate token rejected on Employer & Admin APIs
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {cand_token}")
    assert api_client.get("/api/v1/employers/organisation/").status_code == 403
    assert api_client.get("/api/v1/admin/overview/").status_code == 403
    assert api_client.get("/api/v1/candidates/profile/").status_code == 200

    # Employer token rejected on Candidate & Admin APIs
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {rec_token}")
    assert api_client.get("/api/v1/candidates/profile/").status_code == 403
    assert api_client.get("/api/v1/admin/overview/").status_code == 403
    assert api_client.get("/api/v1/employers/organisation/").status_code == 200


@pytest.mark.django_db
def test_employer_verification_status_and_membership_enforcement():
    api_client = APIClient()
    for idx, (status, expected_code) in enumerate(
        [
            ("PENDING", 200),
            ("UNDER_REVIEW", 200),
            ("SUSPENDED", 401),
            ("REJECTED", 401),
        ]
    ):
        user = User.objects.create_user(
            email=f"emp_{status.lower()}_{idx}@school.edu.in",
            password="Password123!",
            full_name=f"Owner {status}",
            role=User.Role.EMPLOYER_OWNER,
        )
        org = EmployerOrganisation.objects.create(
            name=f"School {status}",
            organisation_type="K-12 School",
            address="1 Road",
            city="Hyderabad",
            state="Telangana",
            verification_status=status,
        )
        EmployerUser.objects.create(
            organisation=org, user=user, member_role=EmployerUser.MemberRole.OWNER
        )
        resp = api_client.post(
            "/api/v1/employer/auth/login/",
            {"email": user.email, "password": "Password123!"},
            format="json",
        )
        assert resp.status_code == expected_code

    # Employer user without active EmployerUser membership is rejected
    orphan_emp = User.objects.create_user(
        email="orphan_emp@school.edu.in",
        password="Password123!",
        full_name="Orphan Employer",
        role=User.Role.EMPLOYER_OWNER,
    )
    assert (
        api_client.post(
            "/api/v1/employer/auth/login/",
            {"email": orphan_emp.email, "password": "Password123!"},
            format="json",
        ).status_code
        == 401
    )
