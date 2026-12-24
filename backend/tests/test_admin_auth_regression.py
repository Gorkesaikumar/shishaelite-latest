import pytest
from django.core.management import call_command
from io import StringIO
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.audit.models import AuditLog


@pytest.mark.django_db
def test_case_insensitive_email_admin_login():
    """PostgreSQL case-sensitive email lookup must not block login when stored email has uppercase chars."""
    user = User.objects.create_user(
        email="OfficeAdminTest@gmail.com",
        password="StrongPassword123!",
        full_name="Office Admin",
        role=User.Role.SUPER_ADMIN,
        is_staff=True,
        is_superuser=True,
        is_active=True,
    )
    client = APIClient()

    # Login with lowercase email
    r_lower = client.post(
        "/api/v1/admin/auth/login/",
        {"email": "officeadmintest@gmail.com", "password": "StrongPassword123!"},
        format="json",
    )
    assert r_lower.status_code == 200
    assert r_lower.data["portal"] == "admin"
    assert r_lower.data["user"]["id"] == str(user.id)
    assert r_lower.data["user"]["is_superuser"] is True
    assert r_lower.data["user"]["is_staff"] is True
    assert "se_access" in r_lower.cookies
    assert "se_refresh" in r_lower.cookies

    # Login with uppercase + surrounding whitespace
    r_upper = client.post(
        "/api/v1/admin/auth/login/",
        {"email": "  OFFICEADMINTEST@GMAIL.COM  ", "password": "StrongPassword123!"},
        format="json",
    )
    assert r_upper.status_code == 200


@pytest.mark.django_db
def test_django_superuser_with_non_admin_role_can_access_admin_only():
    """
    Backend authorizes is_superuser=True for the Admin Portal even if role='CANDIDATE'.
    UserSerializer must expose is_superuser so AdminLoginPage & ProtectedRoute stay in sync.
    """
    su = User.objects.create_user(
        email="su_default_role@shikshaelite.com",
        password="SuperPassword123!",
        full_name="Legacy Superuser",
        role=User.Role.CANDIDATE,
        is_staff=True,
        is_superuser=True,
        is_active=True,
    )
    client = APIClient()

    r_admin = client.post(
        "/api/v1/admin/auth/login/",
        {"email": su.email, "password": "SuperPassword123!"},
        format="json",
    )
    assert r_admin.status_code == 200
    assert r_admin.data["portal"] == "admin"
    assert r_admin.data["user"]["is_superuser"] is True
    assert "admins.manage" in r_admin.data["permissions"]

    # Superuser remains strictly blocked from Candidate & Employer portals
    assert (
        client.post(
            "/api/v1/candidate/auth/login/",
            {"email": su.email, "password": "SuperPassword123!"},
            format="json",
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/v1/employer/auth/login/",
            {"email": su.email, "password": "SuperPassword123!"},
            format="json",
        ).status_code
        == 401
    )


@pytest.mark.django_db
def test_anti_enumeration_and_audit_reason_logging():
    User.objects.create_user(
        email="real_admin@shikshaelite.com",
        password="RealPassword123!",
        full_name="Real Admin",
        role=User.Role.ADMIN,
        is_staff=True,
        is_active=True,
    )
    client = APIClient()

    r_unknown = client.post(
        "/api/v1/admin/auth/login/",
        {"email": "nobody@shikshaelite.com", "password": "WrongPassword123!"},
        format="json",
    )
    r_wrong_pw = client.post(
        "/api/v1/admin/auth/login/",
        {"email": "real_admin@shikshaelite.com", "password": "WrongPassword123!"},
        format="json",
    )
    assert r_unknown.status_code == r_wrong_pw.status_code == 401
    assert r_unknown.data == r_wrong_pw.data

    unknown_log = AuditLog.objects.filter(
        action="PORTAL_LOGIN_FAILED_ADMIN", target_id="nobody@shikshaelite.com"
    ).latest("created_at")
    wrong_pw_log = AuditLog.objects.filter(
        action="PORTAL_LOGIN_FAILED_ADMIN", target_id="real_admin@shikshaelite.com"
    ).latest("created_at")
    assert unknown_log.metadata["reason"] == "user_not_found"
    assert wrong_pw_log.metadata["reason"] == "invalid_password"
    assert unknown_log.metadata.get("correlation_id")
    assert wrong_pw_log.metadata.get("correlation_id")


@pytest.mark.django_db
def test_diagnose_admin_account_command_is_safe():
    User.objects.create_user(
        email="DiagAdmin@gmail.com",
        password="VerySecretPassword999!",
        full_name="Diag Admin",
        role=User.Role.CANDIDATE,
        is_staff=True,
        is_superuser=True,
    )
    out = StringIO()
    call_command("diagnose_admin_account", "diagadmin@gmail.com", stdout=out)
    text = out.getvalue()
    assert "Stored email:        DiagAdmin@gmail.com" in text
    assert "Email has uppercase: True" in text
    assert "is_superuser:        True" in text
    assert "Admin portal access: True" in text
    assert "VerySecretPassword999!" not in text
