"""
Centralized transactional email service for ShikshaElite.
All application emails must flow through this module.
"""

from __future__ import annotations

import logging
from typing import Any

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from django.utils import timezone
from django.utils.html import strip_tags

from apps.notifications.models import NotificationDeliveryLog
from .resend_service import ResendConfigurationError, ResendDeliveryError, send_via_resend

logger = logging.getLogger(__name__)


def _frontend_url(path: str = "") -> str:
    base = getattr(settings, "FRONTEND_URL", "http://localhost:5173").rstrip("/")
    if not path:
        return base
    return f"{base}/{path.lstrip('/')}"


def _render_email(template_name: str, context: dict[str, Any]) -> tuple[str, str]:
    merged_ctx = {
        "brand_name": getattr(settings, "EMAIL_FROM_NAME", "ShikshaElite"),
        "frontend_url": _frontend_url(),
        "support_email": getattr(settings, "SUPPORT_EMAIL", "support@shikshaelite.com"),
        "year": timezone.now().year,
        **context,
    }
    html_body = render_to_string(f"emails/{template_name}", merged_ctx)
    text_body = strip_tags(html_body)
    lines = [line.strip() for line in text_body.splitlines()]
    clean_text = "\n".join(line for line in lines if line)
    return html_body, clean_text


def send_email(
    *,
    to_email: str,
    subject: str,
    template_name: str,
    context: dict[str, Any],
    event_key: str,
    idempotency_key: str | None = None,
    attempt: int = 1,
) -> dict[str, Any]:
    """
    Send a branded HTML + plain-text transactional email via the configured provider.
    Logs every attempt to `NotificationDeliveryLog` without storing secrets or raw tokens.
    """
    recipient = (to_email or "").strip().lower()
    provider = getattr(settings, "EMAIL_PROVIDER", "resend").strip().lower()
    enabled = bool(getattr(settings, "EMAIL_ENABLED", True))

    html_body, text_body = _render_email(template_name, context)

    log = NotificationDeliveryLog.objects.create(
        recipient_address=recipient,
        channel="EMAIL",
        event_key=event_key,
        subject=subject[:255],
        provider=provider if enabled else "disabled",
        status=NotificationDeliveryLog.Status.QUEUED,
        attempts=attempt,
    )

    if not enabled:
        logger.info("Email sending disabled (EMAIL_ENABLED=False); skipped event=%s", event_key)
        log.status = NotificationDeliveryLog.Status.FAILED
        log.error_message = "EMAIL_ENABLED is False."
        log.save(update_fields=["status", "error_message"])
        return {"sent": False, "provider": "disabled", "message_id": "", "log_id": str(log.id)}

    try:
        if provider == "resend":
            result = send_via_resend(
                to=recipient,
                subject=subject,
                html=html_body,
                text=text_body,
                idempotency_key=idempotency_key,
            )
            message_id = result["message_id"]
        else:
            from_email = (
                getattr(settings, "DEFAULT_FROM_EMAIL", "").strip()
                or "ShikshaElite <noreply@shikshaelite.com>"
            )
            msg = EmailMultiAlternatives(
                subject=subject,
                body=text_body,
                from_email=from_email,
                to=[recipient],
            )
            msg.attach_alternative(html_body, "text/html")
            msg.send(fail_silently=False)
            message_id = ""

        log.status = NotificationDeliveryLog.Status.SENT
        log.provider_message_id = message_id[:120]
        log.sent_at = timezone.now()
        log.error_message = ""
        log.save(update_fields=["status", "provider_message_id", "sent_at", "error_message"])
        return {"sent": True, "provider": provider, "message_id": message_id, "log_id": str(log.id)}
    except (ResendConfigurationError, ResendDeliveryError, Exception) as exc:
        log.status = NotificationDeliveryLog.Status.FAILED
        log.error_message = str(exc)[:1000]
        log.save(update_fields=["status", "error_message"])
        logger.error("Email delivery failed event=%s provider=%s: %s", event_key, provider, exc)
        raise


def send_candidate_welcome_email(
    *,
    user_email: str,
    full_name: str,
    verification_url: str,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    first_name = (full_name or "Educator").strip().split()[0]
    return send_email(
        to_email=user_email,
        subject="Welcome to ShikshaElite – Complete Your Registration",
        template_name="candidate_welcome.html",
        context={
            "first_name": first_name,
            "full_name": full_name,
            "verification_url": verification_url,
            "login_url": _frontend_url("/login"),
            "expiry_hours": max(1, int(getattr(settings, "EMAIL_VERIFICATION_TIMEOUT", 86400)) // 3600),
        },
        event_key="CANDIDATE_WELCOME",
        idempotency_key=idempotency_key,
    )


def send_recruiter_welcome_email(
    *,
    user_email: str,
    full_name: str,
    institution_name: str = "",
    verification_url: str,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    first_name = (full_name or "Partner").strip().split()[0]
    return send_email(
        to_email=user_email,
        subject="Welcome to ShikshaElite – Recruiter Account Created",
        template_name="recruiter_welcome.html",
        context={
            "first_name": first_name,
            "full_name": full_name,
            "institution_name": institution_name,
            "verification_url": verification_url,
            "login_url": _frontend_url("/employer/login"),
            "expiry_hours": max(1, int(getattr(settings, "EMAIL_VERIFICATION_TIMEOUT", 86400)) // 3600),
        },
        event_key="RECRUITER_WELCOME",
        idempotency_key=idempotency_key,
    )


def send_email_verification(
    *,
    user_email: str,
    full_name: str,
    verification_url: str,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    first_name = (full_name or "User").strip().split()[0]
    return send_email(
        to_email=user_email,
        subject="Verify Your Email Address – ShikshaElite",
        template_name="verify_email.html",
        context={
            "first_name": first_name,
            "verification_url": verification_url,
            "expiry_hours": max(1, int(getattr(settings, "EMAIL_VERIFICATION_TIMEOUT", 86400)) // 3600),
        },
        event_key="EMAIL_VERIFICATION",
        idempotency_key=idempotency_key,
    )


def send_password_reset_email(
    *,
    user_email: str,
    full_name: str,
    reset_url: str,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    first_name = (full_name or "User").strip().split()[0]
    expiry_minutes = max(1, int(getattr(settings, "PASSWORD_RESET_TIMEOUT", 3600)) // 60)
    return send_email(
        to_email=user_email,
        subject="Reset Your ShikshaElite Password",
        template_name="password_reset.html",
        context={
            "first_name": first_name,
            "reset_url": reset_url,
            "expiry_minutes": expiry_minutes,
        },
        event_key="PASSWORD_RESET_REQUEST",
        idempotency_key=idempotency_key,
    )


def send_password_reset_success_email(
    *,
    user_email: str,
    full_name: str,
    login_path: str = "/login",
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    first_name = (full_name or "User").strip().split()[0]
    return send_email(
        to_email=user_email,
        subject="Your ShikshaElite Password Was Updated",
        template_name="password_reset_success.html",
        context={
            "first_name": first_name,
            "login_url": _frontend_url(login_path),
        },
        event_key="PASSWORD_RESET_SUCCESS",
        idempotency_key=idempotency_key,
    )
