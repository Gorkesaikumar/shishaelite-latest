import hashlib
from django.conf import settings
from django.contrib.auth import authenticate
from django.db import transaction
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.audit.services import log_audit_event
from apps.candidates.models import CandidateProfile
from apps.talent_passport.models import TalentPassport
from common.permissions import EMPLOYER_ROLES, STAFF_ROLES, IsSuperAdmin, get_user_permissions
from .models import OTPVerification, User, UserSession
from .services import authenticate_for_portal, is_user_authorized_for_portal
from .serializers import (
    AdminUserCreateSerializer,
    CandidateRegisterSerializer,
    ChangePasswordSerializer,
    EmailVerifySerializer,
    ForgotPasswordSerializer,
    LoginSerializer,
    OTPRequestSerializer,
    OTPVerifySerializer,
    PasswordResetConfirmSerializer,
    UserSerializer,
    UserSessionSerializer,
)
from .tasks import create_otp_record, send_otp_notification


def _hash_jti(jti: str) -> str:
    return hashlib.sha256(str(jti).encode("utf-8")).hexdigest()


def _parse_user_agent(ua: str) -> tuple[str, str, str, str]:
    ua_l = (ua or "").lower()
    if "okhttp" in ua_l or "android" in ua_l:
        device_type = "mobile"
        os_name = "Android"
    elif "iphone" in ua_l or "ipad" in ua_l or "ios" in ua_l:
        device_type = "mobile"
        os_name = "iOS"
    elif "windows" in ua_l:
        device_type = "web"
        os_name = "Windows"
    elif "mac" in ua_l:
        device_type = "web"
        os_name = "macOS"
    elif "linux" in ua_l:
        device_type = "web"
        os_name = "Linux"
    else:
        device_type = "web"
        os_name = "Unknown OS"

    if "edg" in ua_l:
        browser = "Edge"
    elif "chrome" in ua_l:
        browser = "Chrome"
    elif "firefox" in ua_l:
        browser = "Firefox"
    elif "safari" in ua_l:
        browser = "Safari"
    else:
        browser = "API Client"

    device_name = f"{browser} on {os_name}"
    return device_name, device_type, browser, os_name


def _get_client_ip(request) -> str | None:
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def _is_mobile_client(request) -> bool:
    return request.headers.get("X-Client-Type", "").lower() == "mobile" or (
        str(request.data.get("client_type", "")).lower() == "mobile"
    )


def _create_user_session(request, user: User, refresh: RefreshToken) -> UserSession:
    ua = request.META.get("HTTP_USER_AGENT", "")
    device_name, device_type, browser, os_name = _parse_user_agent(ua)
    if _is_mobile_client(request):
        device_type = "mobile"
    expires_at = timezone.now() + settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"]
    return UserSession.objects.create(
        user=user,
        refresh_token_jti_hash=_hash_jti(refresh["jti"]),
        device_name=device_name,
        device_type=device_type,
        browser=browser,
        operating_system=os_name,
        ip_address=_get_client_ip(request),
        user_agent=ua[:500],
        expires_at=expires_at,
    )


def _set_auth_cookies(response: Response, refresh: RefreshToken) -> None:
    jwt_cfg = settings.SIMPLE_JWT
    response.set_cookie(
        key=jwt_cfg.get("ACCESS_COOKIE_NAME", "se_access"),
        value=str(refresh.access_token),
        httponly=True,
        secure=jwt_cfg.get("COOKIE_SECURE", False),
        samesite=jwt_cfg.get("COOKIE_SAMESITE", "Lax"),
        max_age=int(jwt_cfg["ACCESS_TOKEN_LIFETIME"].total_seconds()),
        path="/",
    )
    response.set_cookie(
        key=jwt_cfg.get("REFRESH_COOKIE_NAME", "se_refresh"),
        value=str(refresh),
        httponly=True,
        secure=jwt_cfg.get("COOKIE_SECURE", False),
        samesite=jwt_cfg.get("COOKIE_SAMESITE", "Lax"),
        max_age=int(jwt_cfg["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        path="/",
    )


def _clear_auth_cookies(response: Response) -> None:
    jwt_cfg = settings.SIMPLE_JWT
    response.delete_cookie(jwt_cfg.get("ACCESS_COOKIE_NAME", "se_access"), path="/")
    response.delete_cookie(jwt_cfg.get("REFRESH_COOKIE_NAME", "se_refresh"), path="/")


class CandidateRegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    @transaction.atomic
    def post(self, request):
        serializer = CandidateRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = User.objects.create_user(
            email=data["email"],
            password=data["password"],
            full_name=data["full_name"],
            mobile_number=data["mobile_number"],
            role=User.Role.CANDIDATE,
            consent_accepted=True,
            consent_accepted_at=timezone.now(),
        )
        profile = CandidateProfile.objects.create(
            user=user,
            primary_category=data.get("preferred_category", "TEACHING"),
        )
        TalentPassport.objects.create(candidate=profile)

        otp = create_otp_record(target=user.email, purpose=OTPVerification.Purpose.EMAIL_VERIFY, user=user)

        from apps.accounts.tokens import build_email_verification_url
        from apps.notifications.tasks import send_candidate_welcome_email_task

        verification_url = build_email_verification_url(user)

        def _queue_welcome():
            try:
                send_candidate_welcome_email_task.delay(
                    user.email,
                    user.full_name,
                    verification_url,
                    f"candidate-welcome-{user.id}",
                )
            except Exception:
                pass
            try:
                send_otp_notification.delay(user.email, otp.code, otp.purpose)
            except Exception:
                pass

        transaction.on_commit(_queue_welcome)

        refresh = RefreshToken.for_user(user)
        refresh["portal"] = "candidate"
        refresh["role"] = user.role
        _create_user_session(request, user, refresh)

        payload = {
            "user": UserSerializer(user).data,
            "portal": "candidate",
            "access": str(refresh.access_token),
            "message": "Registration successful. Please verify your email or mobile number.",
            **({"refresh": str(refresh)} if _is_mobile_client(request) else {}),
            **({"dev_otp": otp.code} if settings.DEBUG else {}),
        }
        response = Response(payload, status=status.HTTP_201_CREATED)
        _set_auth_cookies(response, refresh)
        return response


class LoginView(APIView):
    """Candidate Portal login endpoint (portal='candidate')."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = authenticate_for_portal(
            request,
            email=serializer.validated_data["email"],
            password=serializer.validated_data["password"],
            portal="candidate",
        )
        payload = {
            "user": UserSerializer(result["user"]).data,
            "portal": "candidate",
            "access": result["access"],
            **({"refresh": str(result["refresh"])} if _is_mobile_client(request) else {}),
        }
        response = Response(payload, status=status.HTTP_200_OK)
        _set_auth_cookies(response, result["refresh"])
        return response


class AdminLoginView(APIView):
    """Dedicated Administrator authentication endpoint (portal='admin')."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = authenticate_for_portal(
            request,
            email=serializer.validated_data["email"],
            password=serializer.validated_data["password"],
            portal="admin",
        )
        payload = {
            "user": UserSerializer(result["user"]).data,
            "portal": "admin",
            "permissions": result["permissions"],
            "access": result["access"],
            **({"refresh": str(result["refresh"])} if _is_mobile_client(request) else {}),
        }
        response = Response(payload, status=status.HTTP_200_OK)
        _set_auth_cookies(response, result["refresh"])
        return response


class EmployerLoginView(APIView):
    """Dedicated Institution / Recruiter authentication endpoint (portal='employer')."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = authenticate_for_portal(
            request,
            email=serializer.validated_data["email"],
            password=serializer.validated_data["password"],
            portal="employer",
        )
        payload = {
            "user": UserSerializer(result["user"]).data,
            "portal": "employer",
            "access": result["access"],
            **({"refresh": str(result["refresh"])} if _is_mobile_client(request) else {}),
        }
        response = Response(payload, status=status.HTTP_200_OK)
        _set_auth_cookies(response, result["refresh"])
        return response


class AdminUserViewSet(viewsets.ModelViewSet):
    """Super Admin management of internal platform staff & admin accounts."""

    permission_classes = [IsSuperAdmin]
    serializer_class = UserSerializer
    queryset = User.objects.filter(role__in=list(STAFF_ROLES)).order_by("-date_joined")

    def create(self, request, *args, **kwargs):
        serializer = AdminUserCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        user = User.objects.create_user(
            email=data["email"],
            password=data["password"],
            full_name=data["full_name"],
            mobile_number=data.get("mobile_number", ""),
            role=data["role"],
            is_staff=True,
            is_email_verified=True,
            consent_accepted=True,
            consent_accepted_at=timezone.now(),
        )
        log_audit_event(
            actor=request.user,
            action="ADMIN_USER_CREATED",
            target_type="User",
            target_id=str(user.id),
            metadata={"role": user.role},
        )
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="toggle-active")
    def toggle_active(self, request, pk=None):
        target_user = self.get_object()
        if target_user.id == request.user.id:
            return Response(
                {"detail": "You cannot deactivate your own account."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        target_user.is_active = not target_user.is_active
        target_user.save(update_fields=["is_active"])
        if not target_user.is_active:
            UserSession.objects.filter(user=target_user, is_active=True).update(
                is_active=False, revoked_at=timezone.now()
            )
        log_audit_event(
            actor=request.user,
            action="ADMIN_USER_STATUS_TOGGLED",
            target_type="User",
            target_id=str(target_user.id),
            metadata={"is_active": target_user.is_active},
        )
        return Response(UserSerializer(target_user).data)

    @action(detail=True, methods=["post"], url_path="set-role")
    def set_role(self, request, pk=None):
        target_user = self.get_object()
        new_role = request.data.get("role")
        if new_role not in STAFF_ROLES:
            return Response({"detail": "Invalid staff role."}, status=status.HTTP_400_BAD_REQUEST)
        old_role = target_user.role
        target_user.role = new_role
        target_user.save(update_fields=["role"])
        log_audit_event(
            actor=request.user,
            action="ADMIN_USER_ROLE_CHANGED",
            target_type="User",
            target_id=str(target_user.id),
            metadata={"from_role": old_role, "to_role": new_role},
        )
        return Response(UserSerializer(target_user).data)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.COOKIES.get(
            settings.SIMPLE_JWT.get("REFRESH_COOKIE_NAME", "se_refresh")
        ) or request.data.get("refresh")
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                jti_hash = _hash_jti(token["jti"])
                UserSession.objects.filter(
                    user=request.user, refresh_token_jti_hash=jti_hash, is_active=True
                ).update(is_active=False, revoked_at=timezone.now())
                token.blacklist()
            except Exception:
                pass
        response = Response({"message": "Logged out successfully."}, status=status.HTTP_200_OK)
        _clear_auth_cookies(response)
        return response


class LogoutAllView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        UserSession.objects.filter(user=request.user, is_active=True).update(
            is_active=False, revoked_at=timezone.now()
        )
        log_audit_event(actor=request.user, action="USER_LOGOUT_ALL", target_type="User", target_id=str(request.user.id))
        response = Response({"message": "Logged out from all active devices."}, status=status.HTTP_200_OK)
        _clear_auth_cookies(response)
        return response


class TokenRefreshCookieView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        refresh_token = request.data.get("refresh") or request.COOKIES.get(
            settings.SIMPLE_JWT.get("REFRESH_COOKIE_NAME", "se_refresh")
        )
        if not refresh_token:
            return Response({"detail": "Refresh token not provided."}, status=status.HTTP_401_UNAUTHORIZED)
        try:
            refresh = RefreshToken(refresh_token)
            refresh.check_blacklist()
            user_id = refresh.get("user_id")
            token_portal = refresh.get("portal")
            user = User.objects.get(id=user_id, is_active=True)
            if token_portal and not is_user_authorized_for_portal(user, token_portal):
                return Response({"detail": "Portal authorization revoked."}, status=status.HTTP_401_UNAUTHORIZED)

            old_jti_hash = _hash_jti(refresh["jti"])
            active_session = UserSession.objects.filter(
                user=user, refresh_token_jti_hash=old_jti_hash
            ).first()
            if not active_session or not active_session.is_active or active_session.expires_at < timezone.now():
                return Response({"detail": "Session has been revoked or expired."}, status=status.HTTP_401_UNAUTHORIZED)

            try:
                refresh.blacklist()
            except Exception:
                pass

            new_refresh = RefreshToken.for_user(user)
            if token_portal:
                new_refresh["portal"] = token_portal
            new_refresh["role"] = user.role
            active_session.refresh_token_jti_hash = _hash_jti(new_refresh["jti"])
            active_session.last_activity_at = timezone.now()
            active_session.expires_at = timezone.now() + settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"]
            active_session.save(update_fields=["refresh_token_jti_hash", "last_activity_at", "expires_at"])

            payload = {
                "access": str(new_refresh.access_token),
                **({"refresh": str(new_refresh)} if _is_mobile_client(request) else {}),
            }
            response = Response(payload, status=status.HTTP_200_OK)
            _set_auth_cookies(response, new_refresh)
            return response
        except Exception:
            return Response({"detail": "Invalid or expired refresh token."}, status=status.HTTP_401_UNAUTHORIZED)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = UserSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class PermissionsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        role = request.user.role
        return Response(
            {
                "role": role,
                "permissions": get_user_permissions(request.user),
                "is_candidate": role == User.Role.CANDIDATE,
                "is_employer": role in (User.Role.EMPLOYER_OWNER, User.Role.EMPLOYER_RECRUITER),
                "is_admin": role in (User.Role.SUPER_ADMIN, User.Role.ADMIN, User.Role.MODERATOR, User.Role.RECRUITER),
                "is_email_verified": request.user.is_email_verified,
                "is_mobile_verified": request.user.is_mobile_verified,
            }
        )


class SessionListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        current_jti_hash = None
        refresh_token = request.COOKIES.get(
            settings.SIMPLE_JWT.get("REFRESH_COOKIE_NAME", "se_refresh")
        )
        if refresh_token:
            try:
                current_jti_hash = _hash_jti(RefreshToken(refresh_token)["jti"])
            except Exception:
                pass
        sessions = UserSession.objects.filter(
            user=request.user, is_active=True, expires_at__gt=timezone.now()
        )
        serializer = UserSessionSerializer(
            sessions, many=True, context={"current_jti_hash": current_jti_hash}
        )
        return Response({"sessions": serializer.data})


class SessionRevokeView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, session_id):
        session = UserSession.objects.filter(id=session_id, user=request.user, is_active=True).first()
        if not session:
            return Response({"detail": "Session not found."}, status=status.HTTP_404_NOT_FOUND)
        session.is_active = False
        session.revoked_at = timezone.now()
        session.save(update_fields=["is_active", "revoked_at"])
        return Response({"message": "Session revoked."}, status=status.HTTP_200_OK)


class VerifyEmailView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        token = (request.data.get("token") or "").strip()
        if token:
            from django.core import signing
            from apps.accounts.tokens import verify_email_verification_token

            try:
                uid, token_email = verify_email_verification_token(token)
            except signing.SignatureExpired:
                return Response(
                    {"detail": "Verification link has expired. Please request a new one."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            except signing.BadSignature:
                return Response(
                    {"detail": "Invalid verification link."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            user = User.objects.filter(pk=uid, email__iexact=token_email, is_active=True).first()
            if not user:
                return Response(
                    {"detail": "Invalid verification link."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if request.user.is_authenticated and str(request.user.id) != str(user.id):
                return Response(
                    {"detail": "This verification link belongs to a different account."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if user.is_email_verified:
                return Response(
                    {"detail": "This verification link has already been used."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            user.is_email_verified = True
            user.save(update_fields=["is_email_verified", "updated_at"])
            OTPVerification.objects.filter(
                target__iexact=user.email,
                purpose=OTPVerification.Purpose.EMAIL_VERIFY,
                is_used=False,
            ).update(is_used=True)
            log_audit_event(
                actor=user,
                action="EMAIL_VERIFIED",
                target_type="User",
                target_id=str(user.id),
                metadata={"method": "signed_token"},
            )
            return Response(
                {
                    "verified": True,
                    "email_verified_at": user.updated_at.isoformat(),
                    "message": "Email verified successfully.",
                }
            )

        serializer = EmailVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = (serializer.validated_data.get("email") or (request.user.email if request.user.is_authenticated else "")).strip().lower()
        code = serializer.validated_data["code"].strip()
        if not email:
            return Response({"detail": "Email is required."}, status=status.HTTP_400_BAD_REQUEST)

        otp = OTPVerification.objects.filter(
            target=email, purpose=OTPVerification.Purpose.EMAIL_VERIFY, is_used=False
        ).order_by("-created_at").first()
        if not otp or not otp.is_valid() or otp.code != code:
            if otp and not otp.is_used:
                otp.attempts += 1
                otp.save(update_fields=["attempts"])
            return Response({"detail": "Invalid or expired verification code."}, status=status.HTTP_400_BAD_REQUEST)

        otp.is_used = True
        otp.save(update_fields=["is_used"])
        user = otp.user or User.objects.filter(email__iexact=email).first()
        if user:
            user.is_email_verified = True
            user.save(update_fields=["is_email_verified"])
        return Response({"verified": True, "message": "Email verified successfully."})


class ResendVerificationView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "otp"

    def post(self, request):
        from apps.accounts.tokens import build_email_verification_url
        from apps.notifications.tasks import send_email_verification_task

        if request.user.is_authenticated:
            user = request.user
            if user.is_email_verified:
                return Response({"message": "Your email address is already verified."})
            verification_url = build_email_verification_url(user)
            otp = create_otp_record(
                target=user.email, purpose=OTPVerification.Purpose.EMAIL_VERIFY, user=user
            )
            try:
                send_email_verification_task.delay(user.email, user.full_name, verification_url)
            except Exception:
                pass
            try:
                send_otp_notification.delay(user.email, otp.code, otp.purpose)
            except Exception:
                pass
            return Response(
                {
                    "message": "Verification email sent to your email address.",
                    **({"dev_otp": otp.code} if settings.DEBUG else {}),
                }
            )

        email = (request.data.get("email") or "").strip().lower()
        if not email:
            return Response(
                {"detail": "Authentication or email address is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = User.objects.filter(email__iexact=email, is_active=True, is_email_verified=False).first()
        if user:
            verification_url = build_email_verification_url(user)
            try:
                send_email_verification_task.delay(user.email, user.full_name, verification_url)
            except Exception:
                pass
        return Response(
            {"message": "If an unverified account exists with this email, a verification link has been sent."}
        )


class ForgotPasswordView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "otp"

    def post(self, request):
        from apps.accounts.tokens import build_password_reset_url
        from apps.notifications.tasks import send_password_reset_email_task

        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        dev_otp = None
        if user:
            reset_url = build_password_reset_url(user)
            otp = create_otp_record(target=email, purpose=OTPVerification.Purpose.PASSWORD_RESET, user=user)
            try:
                send_password_reset_email_task.delay(user.email, user.full_name, reset_url)
            except Exception:
                pass
            try:
                send_otp_notification.delay(email, otp.code, otp.purpose)
            except Exception:
                pass
            if settings.DEBUG:
                dev_otp = otp.code
        # Anti-enumeration: always return 200 generic message
        return Response(
            {
                "message": "If an account exists with this email address, you will receive password reset instructions.",
                **({"dev_otp": dev_otp} if settings.DEBUG and dev_otp else {}),
            }
        )


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not request.user.check_password(serializer.validated_data["current_password"]):
            return Response({"detail": "Current password is incorrect."}, status=status.HTTP_400_BAD_REQUEST)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        log_audit_event(actor=request.user, action="USER_PASSWORD_CHANGED", target_type="User", target_id=str(request.user.id))
        return Response({"message": "Password changed successfully."})


class RequestOTPView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "otp"

    def post(self, request):
        serializer = OTPRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target = serializer.validated_data["target"].strip()
        purpose = serializer.validated_data["purpose"]
        user = request.user if request.user.is_authenticated else User.objects.filter(email__iexact=target).first()

        otp = create_otp_record(target=target, purpose=purpose, user=user)
        send_otp_notification.delay(target, otp.code, purpose)

        return Response(
            {
                "message": "Verification code sent.",
                **({"dev_otp": otp.code} if settings.DEBUG else {}),
            }
        )


class VerifyOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = OTPVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target = serializer.validated_data["target"].strip()
        purpose = serializer.validated_data["purpose"]
        code = serializer.validated_data["code"].strip()

        otp = OTPVerification.objects.filter(target=target, purpose=purpose, is_used=False).order_by("-created_at").first()
        if not otp or not otp.is_valid():
            return Response({"detail": "Verification code is invalid or expired."}, status=status.HTTP_400_BAD_REQUEST)

        if otp.code != code:
            otp.attempts += 1
            otp.save(update_fields=["attempts"])
            return Response({"detail": "Incorrect verification code."}, status=status.HTTP_400_BAD_REQUEST)

        otp.is_used = True
        otp.save(update_fields=["is_used"])

        user = otp.user or (request.user if request.user.is_authenticated else None)
        if user:
            if purpose == OTPVerification.Purpose.EMAIL_VERIFY:
                user.is_email_verified = True
                user.save(update_fields=["is_email_verified"])
            elif purpose == OTPVerification.Purpose.MOBILE_VERIFY:
                user.is_mobile_verified = True
                user.save(update_fields=["is_mobile_verified"])

        return Response({"verified": True, "message": "Verification successful."})


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        uid = (request.data.get("uid") or "").strip()
        token = (request.data.get("token") or "").strip()

        if uid and token:
            from django.contrib.auth.password_validation import validate_password
            from django.core.exceptions import ValidationError as DjangoValidationError
            from apps.accounts.tokens import resolve_password_reset_user
            from apps.notifications.tasks import send_password_reset_success_email_task

            new_password = request.data.get("new_password") or ""
            confirm_password = request.data.get("confirm_password")
            if confirm_password is not None and new_password != confirm_password:
                return Response(
                    {"detail": "Passwords do not match."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            user = resolve_password_reset_user(User, uid, token)
            if not user:
                return Response(
                    {"detail": "Invalid or expired password reset link."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            try:
                validate_password(new_password, user=user)
            except DjangoValidationError as exc:
                return Response({"detail": " ".join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

            user.set_password(new_password)
            user.save(update_fields=["password"])
            UserSession.objects.filter(user=user, is_active=True).update(
                is_active=False, revoked_at=timezone.now()
            )
            log_audit_event(
                actor=user,
                action="USER_PASSWORD_RESET",
                target_type="User",
                target_id=str(user.id),
                metadata={"method": "signed_reset_link"},
            )
            login_path = "/employer/login" if user.role in (User.Role.EMPLOYER_OWNER, User.Role.EMPLOYER_RECRUITER) else "/login"
            try:
                send_password_reset_success_email_task.delay(user.email, user.full_name, login_path)
            except Exception:
                pass
            return Response({"message": "Password updated successfully."})

        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].lower()
        code = serializer.validated_data["code"]
        new_password = serializer.validated_data["new_password"]

        otp = OTPVerification.objects.filter(
            target=email,
            purpose=OTPVerification.Purpose.PASSWORD_RESET,
            is_used=False,
        ).order_by("-created_at").first()

        if not otp or not otp.is_valid() or otp.code != code:
            return Response({"detail": "Invalid or expired reset code."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(email__iexact=email).first()
        if not user:
            return Response({"detail": "Invalid or expired reset code."}, status=status.HTTP_400_BAD_REQUEST)

        otp.is_used = True
        otp.save(update_fields=["is_used"])
        user.set_password(new_password)
        user.save(update_fields=["password"])
        UserSession.objects.filter(user=user, is_active=True).update(
            is_active=False, revoked_at=timezone.now()
        )
        return Response({"message": "Password updated successfully."})
