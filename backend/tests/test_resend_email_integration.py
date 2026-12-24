from unittest.mock import patch

import pytest
from django.core import signing
from django.test import override_settings
from rest_framework.test import APIClient

from apps.accounts.models import User, UserSession
from apps.accounts.tokens import (
    EMAIL_VERIFY_SALT,
    generate_email_verification_token,
    generate_password_reset_uid_and_token,
)
from apps.audit.models import AuditLog
from apps.notifications.models import NotificationDeliveryLog
from apps.notifications.services.email_service import (
    send_candidate_welcome_email,
    send_email,
    send_recruiter_welcome_email,
)
from apps.notifications.services.resend_service import (
    ResendConfigurationError,
    ResendDeliveryError,
)


@pytest.fixture
def candidate_user(db):
    return User.objects.create_user(
        email="cand_resend@shikshaelite.test",
        password="OldPassword123!",
        full_name="Aarav Sharma",
        role=User.Role.CANDIDATE,
        is_email_verified=False,
    )


@pytest.mark.django_db
@override_settings(
    EMAIL_PROVIDER="resend",
    EMAIL_ENABLED=True,
    RESEND_API_KEY="",
    RESEND_FROM_EMAIL="ShikshaElite <noreply@shikshaelite.test>",
)
def test_missing_resend_api_key_raises_config_error_and_logs_failure():
    with pytest.raises(ResendConfigurationError):
        send_email(
            to_email="test@example.com",
            subject="Test Subject",
            template_name="verify_email.html",
            context={"first_name": "Test", "verification_url": "http://localhost:5173/verify", "expiry_hours": 24},
            event_key="TEST_EVENT",
        )
    log = NotificationDeliveryLog.objects.latest("created_at")
    assert log.status == NotificationDeliveryLog.Status.FAILED
    assert log.provider == "resend"
    assert "RESEND_API_KEY" in log.error_message


@pytest.mark.django_db
@override_settings(
    EMAIL_PROVIDER="resend",
    EMAIL_ENABLED=True,
    RESEND_API_KEY="re_test_secret_key",
    RESEND_FROM_EMAIL="ShikshaElite <noreply@shikshaelite.test>",
    FRONTEND_URL="http://localhost:5173",
)
def test_resend_send_success_templates_and_api_error():
    with patch("apps.notifications.services.resend_service.resend.Emails.send") as mock_send:
        mock_send.return_value = {"id": "msg_abc_123"}

        # Candidate welcome email
        res = send_candidate_welcome_email(
            user_email="aarav@example.com",
            full_name="Aarav Sharma",
            verification_url="http://localhost:5173/verify-email?token=tok",
            idempotency_key="cand-1",
        )
        assert res["sent"] is True
        assert res["message_id"] == "msg_abc_123"
        params, options = mock_send.call_args.args
        assert params["to"] == ["aarav@example.com"]
        assert params["subject"] == "Welcome to ShikshaElite – Complete Your Registration"
        assert "Aarav" in params["html"]
        assert "Verify My Email" in params["html"]
        assert "text" in params and len(params["text"]) > 0
        assert options["idempotency_key"] == "cand-1"

        log = NotificationDeliveryLog.objects.get(id=res["log_id"])
        assert log.status == NotificationDeliveryLog.Status.SENT
        assert log.provider_message_id == "msg_abc_123"
        assert log.sent_at is not None
        assert "re_test_secret_key" not in log.error_message

        # Recruiter welcome email
        res2 = send_recruiter_welcome_email(
            user_email="hr@school.com",
            full_name="Priya Nair",
            institution_name="Sunrise Public School",
            verification_url="http://localhost:5173/verify-email?token=tok2",
        )
        assert res2["sent"] is True
        rec_params = mock_send.call_args.args[0]
        assert "Sunrise Public School" in rec_params["html"]
        assert "separate from ShikshaElite administrator approval" in rec_params["html"]

        # API error handled cleanly
        mock_send.side_effect = RuntimeError("Provider 500 error")
        with pytest.raises(ResendDeliveryError):
            send_candidate_welcome_email(
                user_email="fail@example.com",
                full_name="Fail User",
                verification_url="http://localhost:5173/verify-email?token=tok3",
            )
        fail_log = NotificationDeliveryLog.objects.filter(recipient_address="fail@example.com").latest("created_at")
        assert fail_log.status == NotificationDeliveryLog.Status.FAILED


@pytest.mark.django_db
def test_email_verification_token_flow_expiry_and_reuse(candidate_user):
    client = APIClient()
    token = generate_email_verification_token(candidate_user)

    # Invalid token rejected
    bad = client.post("/api/auth/verify-email/", {"token": "tampered-token"}, format="json")
    assert bad.status_code == 400

    # Expired token rejected
    with override_settings(EMAIL_VERIFICATION_TIMEOUT=-1):
        expired = client.post("/api/auth/verify-email/", {"token": token}, format="json")
        assert expired.status_code == 400
        assert "expired" in str(expired.data).lower()

    # Valid token verifies email
    ok = client.post("/api/auth/verify-email/", {"token": token}, format="json")
    assert ok.status_code == 200
    assert ok.data["verified"] is True
    candidate_user.refresh_from_db()
    assert candidate_user.is_email_verified is True
    assert AuditLog.objects.filter(action="EMAIL_VERIFIED", target_id=str(candidate_user.id)).exists()

    # Reused token rejected
    reused = client.post("/api/auth/verify-email/", {"token": token}, format="json")
    assert reused.status_code == 400
    assert "already been used" in str(reused.data).lower()


@pytest.mark.django_db
def test_forgot_and_reset_password_link_flow(candidate_user):
    client = APIClient()

    # Existing vs unknown email return identical generic message (anti-enumeration)
    with patch("apps.notifications.tasks.send_password_reset_email_task.delay") as mock_reset_task, patch(
        "apps.accounts.views.send_otp_notification.delay"
    ):
        r_known = client.post(
            "/api/auth/password-reset/request/",
            {"email": candidate_user.email},
            format="json",
        )
        r_unknown = client.post(
            "/api/auth/password-reset/request/",
            {"email": "nonexistent@shikshaelite.test"},
            format="json",
        )

    assert r_known.status_code == 200
    assert r_unknown.status_code == 200
    assert r_known.data["message"] == r_unknown.data["message"]
    assert mock_reset_task.call_count == 1
    assert "/reset-password/" in mock_reset_task.call_args.args[2]

    # Reset confirm flow
    uid, token = generate_password_reset_uid_and_token(candidate_user)

    # Mismatched passwords rejected
    mismatch = client.post(
        "/api/auth/password-reset/confirm/",
        {
            "uid": uid,
            "token": token,
            "new_password": "NewStrongPassword123!",
            "confirm_password": "DifferentPassword123!",
        },
        format="json",
    )
    assert mismatch.status_code == 400

    # Valid reset succeeds, revokes sessions, sends success email
    with patch("apps.notifications.tasks.send_password_reset_success_email_task.delay") as mock_ok_task:
        ok = client.post(
            "/api/auth/password-reset/confirm/",
            {
                "uid": uid,
                "token": token,
                "new_password": "NewStrongPassword123!",
                "confirm_password": "NewStrongPassword123!",
            },
            format="json",
        )
    assert ok.status_code == 200
    assert mock_ok_task.call_count == 1

    candidate_user.refresh_from_db()
    assert not candidate_user.check_password("OldPassword123!")
    assert candidate_user.check_password("NewStrongPassword123!")
    assert AuditLog.objects.filter(action="USER_PASSWORD_RESET", target_id=str(candidate_user.id)).exists()

    # Reused reset token rejected
    reused = client.post(
        "/api/auth/password-reset/confirm/",
        {
            "uid": uid,
            "token": token,
            "new_password": "AnotherPassword123!",
            "confirm_password": "AnotherPassword123!",
        },
        format="json",
    )
    assert reused.status_code == 400
