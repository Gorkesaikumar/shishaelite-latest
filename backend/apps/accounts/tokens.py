"""
Secure token helpers for email verification and password reset links.
Uses Django's cryptographic signing (`TimestampSigner`) and `default_token_generator`.
"""

from __future__ import annotations

from urllib.parse import quote

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core import signing
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode

EMAIL_VERIFY_SALT = "shikshaelite.email.verify.v1"


def build_frontend_url(path: str) -> str:
    base = getattr(settings, "FRONTEND_URL", "http://localhost:5173").rstrip("/")
    return f"{base}/{path.lstrip('/')}"


def generate_email_verification_token(user) -> str:
    """
    Create a signed verification token bound to the user ID, email, and current
    verification status so it becomes unusable after verification.
    """
    payload = {
        "uid": str(user.id),
        "email": (user.email or "").strip().lower(),
        "verified": bool(user.is_email_verified),
    }
    return signing.dumps(payload, salt=EMAIL_VERIFY_SALT)


def build_email_verification_url(user) -> str:
    token = generate_email_verification_token(user)
    return build_frontend_url(f"/verify-email?token={quote(token, safe='')}")


def verify_email_verification_token(token: str) -> tuple[str, str]:
    """
    Validate token signature, age, and format.
    Returns `(user_id, email)` or raises `signing.BadSignature` / `signing.SignatureExpired`.
    """
    max_age = int(getattr(settings, "EMAIL_VERIFICATION_TIMEOUT", 86400))
    data = signing.loads(token, salt=EMAIL_VERIFY_SALT, max_age=max_age)
    if not isinstance(data, dict) or not data.get("uid") or not data.get("email"):
        raise signing.BadSignature("Invalid verification token payload.")
    if data.get("verified") is True:
        raise signing.BadSignature("Verification token was issued for an already verified account.")
    return str(data["uid"]), str(data["email"]).strip().lower()


def generate_password_reset_uid_and_token(user) -> tuple[str, str]:
    uid = urlsafe_base64_encode(force_bytes(str(user.pk)))
    token = default_token_generator.make_token(user)
    return uid, token


def build_password_reset_url(user) -> str:
    uid, token = generate_password_reset_uid_and_token(user)
    return build_frontend_url(f"/reset-password/{uid}/{token}/")


def resolve_password_reset_user(user_model, uid: str, token: str):
    """
    Resolve and validate `(uid, token)` using Django's single-use password reset token generator.
    Returns the `User` if valid and active, otherwise `None`.
    """
    try:
        user_id = force_str(urlsafe_base64_decode(uid))
        user = user_model.objects.filter(pk=user_id, is_active=True).first()
    except (TypeError, ValueError, OverflowError):
        return None

    if not user:
        return None
    if not default_token_generator.check_token(user, token):
        return None
    return user
