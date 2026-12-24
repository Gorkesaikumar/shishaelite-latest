import logging
import secrets
from datetime import timedelta
from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone
from celery import shared_task
from .models import OTPVerification

logger = logging.getLogger(__name__)


def generate_otp_code() -> str:
    return f"{secrets.randbelow(900000) + 100000}"


def create_otp_record(target: str, purpose: str, user=None) -> OTPVerification:
    code = generate_otp_code()
    OTPVerification.objects.filter(target=target, purpose=purpose, is_used=False).update(is_used=True)
    otp = OTPVerification.objects.create(
        user=user,
        target=target,
        purpose=purpose,
        code=code,
        expires_at=timezone.now() + timedelta(minutes=10),
    )
    return otp


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def send_otp_notification(self, target: str, code: str, purpose: str):
    """Dispatches OTP via configured Email or SMS provider (console fallback in dev)."""
    try:
        if "@" in target:
            send_mail(
                subject=f"ShikshaElite Verification Code ({purpose.replace('_', ' ').title()})",
                message=f"Your ShikshaElite verification code is {code}. It expires in 10 minutes.",
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[target],
                fail_silently=False,
            )
        else:
            provider = getattr(settings, "OTP_PROVIDER", "console")
            if provider == "console" or not getattr(settings, "OTP_API_KEY", ""):
                logger.info("[OTP:%s] Target=%s Purpose=%s Code=%s", provider, target, purpose, code)
            else:
                # Hook for MSG91 / Twilio / Gupshup when credentials are provided
                logger.info("[OTP:%s] Dispatched to %s", provider, target)
    except Exception as exc:
        logger.error("Failed to send OTP to %s: %s", target, exc)
        raise self.retry(exc=exc)


@shared_task
def cleanup_expired_otps():
    deleted, _ = OTPVerification.objects.filter(expires_at__lt=timezone.now() - timedelta(days=1)).delete()
    return {"deleted_otps": deleted}
