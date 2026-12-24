from django.contrib.auth import authenticate
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework_simplejwt.tokens import RefreshToken

from apps.audit.services import log_audit_event
from common.permissions import ADMIN_ROLES, EMPLOYER_ROLES, get_user_permissions

GENERIC_PORTAL_AUTH_ERROR = (
    "Unable to sign in to this portal. Please check your credentials or use the correct login portal."
)

PORTAL_ALLOWED_ROLES = {
    "candidate": {"CANDIDATE"},
    "employer": set(EMPLOYER_ROLES) | {"EMPLOYER_ADMIN"},
    "admin": set(ADMIN_ROLES),
}


class PortalAuthenticationError(APIException):
    status_code = status.HTTP_401_UNAUTHORIZED
    default_detail = GENERIC_PORTAL_AUTH_ERROR
    default_code = "portal_authentication_failed"


def _get_client_ip(request) -> str | None:
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def is_user_authorized_for_portal(user, portal: str) -> bool:
    if not user or not user.is_active:
        return False
    allowed = PORTAL_ALLOWED_ROLES.get(portal)
    if not allowed:
        return False
    if portal == "admin":
        return bool(user.is_superuser or user.role in allowed)
    # Superusers / admins must NEVER authenticate into candidate or employer portals
    if user.is_superuser:
        return False
    return user.role in allowed


def authenticate_for_portal(request, email: str, password: str, portal: str) -> dict:
    """
    Centralized portal-isolated authentication service.
    Validates credentials, active status, portal role eligibility, and employer membership
    BEFORE issuing any JWT credentials or creating a UserSession.
    """
    if portal not in PORTAL_ALLOWED_ROLES:
        raise PortalAuthenticationError(GENERIC_PORTAL_AUTH_ERROR)

    normalized_email = (email or "").strip().lower()
    ip_address = _get_client_ip(request)
    user = authenticate(request, email=normalized_email, password=password)

    if not user or not user.is_active:
        log_audit_event(
            actor=None,
            action=f"PORTAL_LOGIN_FAILED_{portal.upper()}",
            target_type="User",
            target_id=normalized_email,
            ip_address=ip_address,
        )
        raise PortalAuthenticationError(GENERIC_PORTAL_AUTH_ERROR)

    if not is_user_authorized_for_portal(user, portal):
        log_audit_event(
            actor=user,
            action=f"PORTAL_LOGIN_DENIED_{portal.upper()}",
            target_type="User",
            target_id=str(user.id),
            ip_address=ip_address,
            metadata={"user_role": user.role, "requested_portal": portal},
        )
        raise PortalAuthenticationError(GENERIC_PORTAL_AUTH_ERROR)

    if portal == "employer":
        membership = (
            user.employer_memberships.select_related("organisation")
            .filter(is_active=True)
            .first()
        )
        if not membership or membership.organisation.verification_status in ("SUSPENDED", "REJECTED"):
            log_audit_event(
                actor=user,
                action="EMPLOYER_LOGIN_BLOCKED",
                target_type="User",
                target_id=str(user.id),
                ip_address=ip_address,
            )
            raise PortalAuthenticationError(GENERIC_PORTAL_AUTH_ERROR)

    user.last_login = timezone.now()
    user.save(update_fields=["last_login"])

    refresh = RefreshToken.for_user(user)
    refresh["portal"] = portal
    refresh["role"] = user.role

    # Lazy import avoids circular dependency with views
    from apps.accounts.views import _create_user_session

    _create_user_session(request, user, refresh)
    log_audit_event(
        actor=user,
        action=f"{portal.upper()}_LOGIN_SUCCESS",
        target_type="User",
        target_id=str(user.id),
        ip_address=ip_address,
    )

    return {
        "user": user,
        "refresh": refresh,
        "access": str(refresh.access_token),
        "portal": portal,
        "permissions": get_user_permissions(user) if portal == "admin" else [],
    }
