import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.audit.models import AuditLog


@pytest.fixture
def api_client():
    return APIClient()


@pytest.mark.django_db
def test_admin_login_and_rbac_enforcement(api_client):
    candidate = User.objects.create_user(
        email="cand@example.com",
        password="Password123!",
        full_name="Cand User",
        role=User.Role.CANDIDATE,
    )
    moderator = User.objects.create_user(
        email="mod@shikshaelite.com",
        password="ModPassword123!",
        full_name="Mod User",
        role=User.Role.MODERATOR,
        is_staff=True,
    )
    inactive_admin = User.objects.create_user(
        email="inactive@shikshaelite.com",
        password="AdminPassword123!",
        full_name="Inactive Admin",
        role=User.Role.ADMIN,
        is_staff=True,
        is_active=False,
    )
    super_admin = User.objects.create_superuser(
        email="super@shikshaelite.com",
        password="SuperPassword123!",
        full_name="Super Admin",
    )

    # 1. Candidate denied admin login
    resp = api_client.post(
        "/api/v1/auth/admin/login/",
        {"email": "cand@example.com", "password": "Password123!"},
        format="json",
    )
    assert resp.status_code in (401, 403)

    # 2. Inactive admin denied
    resp = api_client.post(
        "/api/v1/auth/admin/login/",
        {"email": "inactive@shikshaelite.com", "password": "AdminPassword123!"},
        format="json",
    )
    assert resp.status_code in (401, 403)

    # 3. Moderator logs in via /api/v1/auth/admin/login/
    mod_login = api_client.post(
        "/api/v1/auth/admin/login/",
        {"email": "mod@shikshaelite.com", "password": "ModPassword123!"},
        format="json",
    )
    assert mod_login.status_code == 200
    assert "jobs.approve" in mod_login.data["permissions"]
    assert "admins.manage" not in mod_login.data["permissions"]
    assert AuditLog.objects.filter(action="ADMIN_LOGIN_SUCCESS", actor=moderator).exists()

    # 4. Candidate cannot access admin endpoints
    api_client.force_authenticate(user=candidate)
    assert api_client.get("/api/v1/admin/overview/").status_code == 403
    assert api_client.get("/api/v1/applications/admin-list/").status_code == 403
    assert api_client.get("/api/v1/auth/admin-users/").status_code == 403

    # 5. Moderator cannot manage admin users, Super Admin can
    api_client.force_authenticate(user=moderator)
    assert api_client.get("/api/v1/auth/admin-users/").status_code == 403

    api_client.force_authenticate(user=super_admin)
    create_staff = api_client.post(
        "/api/v1/auth/admin-users/",
        {
            "full_name": "Ops Recruiter",
            "email": "ops@shikshaelite.com",
            "role": "RECRUITER",
            "password": "OpsPassword123!",
        },
        format="json",
    )
    assert create_staff.status_code == 201
    assert AuditLog.objects.filter(action="ADMIN_USER_CREATED").exists()
