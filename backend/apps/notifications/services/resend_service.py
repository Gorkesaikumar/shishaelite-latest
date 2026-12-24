"""
Low-level Resend API transport wrapper.
Never hardcodes or logs API keys, passwords, or raw tokens.
"""

from __future__ import annotations

import logging
from typing import Any

import resend
from django.conf import settings

logger = logging.getLogger(__name__)


class ResendConfigurationError(RuntimeError):
    """Raised when Resend is selected but required configuration is missing."""


class ResendDeliveryError(RuntimeError):
    """Raised when Resend fails to deliver an email."""


def send_via_resend(
    *,
    to: str | list[str],
    subject: str,
    html: str,
    text: str,
    from_email: str | None = None,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    api_key = getattr(settings, "RESEND_API_KEY", "").strip()
    if not api_key:
        raise ResendConfigurationError(
            "RESEND_API_KEY is not configured. Set it in the backend environment before sending via Resend."
        )

    sender = (
        from_email
        or getattr(settings, "RESEND_FROM_EMAIL", "").strip()
        or getattr(settings, "DEFAULT_FROM_EMAIL", "").strip()
    )
    if not sender:
        raise ResendConfigurationError("RESEND_FROM_EMAIL / DEFAULT_FROM_EMAIL is not configured.")

    recipients = [to] if isinstance(to, str) else list(to)
    resend.api_key = api_key

    params: dict[str, Any] = {
        "from": sender,
        "to": recipients,
        "subject": subject,
        "html": html,
        "text": text,
    }
    options: dict[str, Any] = {}
    if idempotency_key:
        options["idempotency_key"] = idempotency_key

    try:
        if options:
            response = resend.Emails.send(params, options)
        else:
            response = resend.Emails.send(params)
    except Exception as exc:
        logger.error("Resend API delivery failed for subject='%s': %s", subject, exc)
        raise ResendDeliveryError(f"Resend delivery failed: {exc}") from exc

    message_id = ""
    if isinstance(response, dict):
        message_id = str(response.get("id", ""))
    elif hasattr(response, "id"):
        message_id = str(getattr(response, "id", ""))

    return {"provider": "resend", "message_id": message_id, "response": response}
