from rest_framework.permissions import BasePermission


ADMIN_ROLES = {"SUPER_ADMIN", "ADMIN", "MODERATOR"}
STAFF_ROLES = {"SUPER_ADMIN", "ADMIN", "MODERATOR", "RECRUITER"}
EMPLOYER_ROLES = {"EMPLOYER_OWNER", "EMPLOYER_RECRUITER"}

ROLE_PERMISSIONS = {
    "SUPER_ADMIN": [
        "jobs.view",
        "jobs.approve",
        "jobs.reject",
        "employers.view",
        "employers.verify",
        "candidates.view",
        "candidates.manage",
        "applications.view",
        "taxonomy.manage",
        "reports.export",
        "audit.view",
        "admins.manage",
        "settings.manage",
        "notifications.manage",
        "billing.view",
        "billing.manage",
        "agreements.view",
        "agreements.manage",
    ],
    "ADMIN": [
        "jobs.view",
        "jobs.approve",
        "jobs.reject",
        "employers.view",
        "employers.verify",
        "candidates.view",
        "candidates.manage",
        "applications.view",
        "taxonomy.manage",
        "reports.export",
        "audit.view",
        "settings.manage",
        "notifications.manage",
        "billing.view",
        "billing.manage",
        "agreements.view",
        "agreements.manage",
    ],
    "MODERATOR": [
        "jobs.view",
        "jobs.approve",
        "jobs.reject",
        "employers.view",
        "audit.view",
    ],
    "RECRUITER": [
        "jobs.view",
        "candidates.view",
        "applications.view",
    ],
}


def get_user_permissions(user) -> list[str]:
    if not user or not user.is_authenticated:
        return []
    if user.is_superuser:
        return ROLE_PERMISSIONS["SUPER_ADMIN"]
    return ROLE_PERMISSIONS.get(user.role, [])


def _token_portal_matches(request, expected_portal: str) -> bool:
    """
    If authenticated via JWT containing a `portal` claim, enforce that the token
    was issued specifically for `expected_portal`. (Allows APIClient force_authenticate
    in tests where `request.auth` is None or a non-dict.)
    """
    auth = getattr(request, "auth", None)
    if auth is None:
        return True
    try:
        token_portal = auth.get("portal")
    except AttributeError:
        return True
    if not token_portal:
        return True
    return token_portal == expected_portal


def has_admin_permission(permission_code: str):
    class _HasAdminPermission(BasePermission):
        def has_permission(self, request, view):
            if not (request.user and request.user.is_authenticated):
                return False
            if not _token_portal_matches(request, "admin"):
                return False
            if request.user.is_superuser:
                return True
            return permission_code in ROLE_PERMISSIONS.get(request.user.role, [])

    return _HasAdminPermission


class IsPlatformAdmin(BasePermission):
    """Allows access only to Super Admin, Admin, or Moderator users."""

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and _token_portal_matches(request, "admin")
            and (request.user.is_superuser or request.user.role in ADMIN_ROLES)
        )


class IsSuperAdmin(BasePermission):
    """Allows access only to Super Admin users."""

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and _token_portal_matches(request, "admin")
            and (request.user.is_superuser or request.user.role == "SUPER_ADMIN")
        )


class IsPlatformStaff(BasePermission):
    """Allows access to internal ShikshaElite operations staff."""

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and _token_portal_matches(request, "admin")
            and (request.user.is_superuser or request.user.role in STAFF_ROLES)
        )


class IsCandidate(BasePermission):
    """Allows access only to authenticated Candidate users."""

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and not request.user.is_superuser
            and _token_portal_matches(request, "candidate")
            and request.user.role == "CANDIDATE"
        )


class IsEmployerUser(BasePermission):
    """Allows access only to authenticated Employer Owner or Recruiter users."""

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and not request.user.is_superuser
            and _token_portal_matches(request, "employer")
            and request.user.role in EMPLOYER_ROLES
        )


class IsVerifiedEmployer(BasePermission):
    """Allows access only to employer users whose organisation is VERIFIED."""

    message = "Your institution must be verified by ShikshaElite before performing this action."

    def has_permission(self, request, view):
        if not (
            request.user
            and request.user.is_authenticated
            and not request.user.is_superuser
            and _token_portal_matches(request, "employer")
            and request.user.role in EMPLOYER_ROLES
        ):
            return False
        membership = getattr(request.user, "employer_memberships", None)
        if membership is None:
            return False
        active_org = membership.filter(is_active=True, organisation__verification_status="VERIFIED").first()
        return active_org is not None
