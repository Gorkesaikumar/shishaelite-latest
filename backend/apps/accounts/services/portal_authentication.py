import logging
import uuid
from django.contrib.auth import authenticate, get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework_simplejwt.tokens import RefreshToken

from apps.audit.services import log_audit_event
from common.permissions import ADMIN_ROLES, EMPLOYER_ROLES, get_user_permissions

logger = logging.getLogger("apps.accounts.auth")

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


def _authenticate_email_ci(request, normalized_email: str, password: str):
    """
    Case-insensitive email authentication compatible with PostgreSQL.
    Django's default ModelBackend performs a case-sensitive email lookup on PostgreSQL,
    which fails if an existing account has uppercase characters in the local part.
    Returns (user_or_none, failure_reason_or_none).
    """
    UserModel = get_user_model()
    candidate_user = UserModel.objects.filter(email__iexact=normalized_email).first()
    if not candidate_user:
        return None, "user_not_found"

    # Try Django authenticate() using the stored exact email so custom auth backends still participate
    user = authenticate(request, email=candidate_user.email, password=password)
    if user is None:
        if not candidate_user.is_active:
            return None, "account_inactive"
        if not candidate_user.check_password(password):
            return None, "invalid_password"
        return None, "backend_rejected"

    if not user.is_active:
        return None, "account_inactive"
    return user, None


def authenticate_for_portal(request, email: str, password: str, portal: str) -> dict:
    """
    Centralized portal-isolated authentication service.
    Validates credentials, active status, portal role eligibility, and employer membership
    BEFORE issuing any JWT credentials or creating a UserSession.
    """
    correlation_id = uuid.uuid4().hex[:12]
    if portal not in PORTAL_ALLOWED_ROLES:
        logger.warning(
            "Portal auth failed [correlation_id=%s portal=%s reason=invalid_portal]",
            correlation_id,
            portal,
        )
        raise PortalAuthenticationError(GENERIC_PORTAL_AUTH_ERROR)

    normalized_email = (email or "").strip().lower()
    ip_address = _get_client_ip(request)
    logger.info(
        "Portal auth attempt [correlation_id=%s portal=%s ip=%s]",
        correlation_id,
        portal,
        ip_address or "unknown",
    )

    user, failure_reason = _authenticate_email_ci(request, normalized_email, password)

    if not user or not user.is_active:
        logger.warning(
            "Portal auth failed [correlation_id=%s portal=%s reason=%s]",
            correlation_id,
            portal,
            failure_reason or "account_inactive",
        )
        log_audit_event(
            actor=None,
            action=f"PORTAL_LOGIN_FAILED_{portal.upper()}",
            target_type="User",
            target_id=normalized_email,
            ip_address=ip_address,
            metadata={"correlation_id": correlation_id, "reason": failure_reason or "account_inactive"},
        )
        raise PortalAuthenticationError(GENERIC_PORTAL_AUTH_ERROR)

    if not is_user_authorized_for_portal(user, portal):
        logger.warning(
            "Portal auth denied [correlation_id=%s portal=%s user_id=%s role=%s is_superuser=%s reason=portal_role_denied]",
            correlation_id,
            portal,
            user.id,
            user.role,
            user.is_superuser,
        )
        log_audit_event(
            actor=user,
            action=f"PORTAL_LOGIN_DENIED_{portal.upper()}",
            target_type="User",
            target_id=str(user.id),
            ip_address=ip_address,
            metadata={
                "correlation_id": correlation_id,
                "user_role": user.role,
                "is_superuser": user.is_superuser,
                "requested_portal": portal,
            },
        )
        raise PortalAuthenticationError(GENERIC_PORTAL_AUTH_ERROR)

    if portal == "employer":
        membership = (
            user.employer_memberships.select_related("organisation")
            .filter(is_active=True)
            .first()
        )
        if not membership or membership.organisation.verification_status in ("SUSPENDED", "REJECTED"):
            logger.warning(
                "Portal auth blocked [correlation_id=%s portal=employer user_id=%s reason=employer_membership_blocked]",
                correlation_id,
                user.id,
            )
            log_audit_event(
                actor=user,
                action="EMPLOYER_LOGIN_BLOCKED",
                target_type="User",
                target_id=str(user.id),
                ip_address=ip_address,
                metadata={"correlation_id": correlation_id},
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
        metadata={"correlation_id": correlation_id},
    )
    logger.info(
        "Portal auth succeeded [correlation_id=%s portal=%s user_id=%s role=%s is_superuser=%s]",
        correlation_id,
        portal,
        user.id,
        user.role,
        user.is_superuser,
    )

    return {
        "user": user,
        "refresh": refresh,
        "access": str(refresh.access_token),
        "portal": portal,
        "permissions": get_user_permissions(user) if portal == "admin" else [],
    }
