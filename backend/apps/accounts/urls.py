from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    AdminLoginView,
    AdminUserViewSet,
    CandidateRegisterView,
    ChangePasswordView,
    EmployerLoginView,
    ForgotPasswordView,
    LoginView,
    LogoutAllView,
    LogoutView,
    MeView,
    PasswordResetConfirmView,
    PermissionsView,
    RequestOTPView,
    ResendVerificationView,
    SessionListView,
    SessionRevokeView,
    TokenRefreshCookieView,
    VerifyEmailView,
    VerifyOTPView,
)

admin_router = DefaultRouter()
admin_router.register("admin-users", AdminUserViewSet, basename="admin-users")

urlpatterns = [
    path("register/", CandidateRegisterView.as_view(), name="register"),
    path("register/candidate/", CandidateRegisterView.as_view(), name="register-candidate"),
    path("login/", LoginView.as_view(), name="login"),
    path("employer/login/", EmployerLoginView.as_view(), name="employer-login"),
    path("admin/login/", AdminLoginView.as_view(), name="admin-login"),
    path("", include(admin_router.urls)),
    path("logout/", LogoutView.as_view(), name="logout"),
    path("logout-all/", LogoutAllView.as_view(), name="logout-all"),
    path("refresh/", TokenRefreshCookieView.as_view(), name="token-refresh"),
    path("me/", MeView.as_view(), name="me"),
    path("permissions/", PermissionsView.as_view(), name="permissions"),
    path("sessions/", SessionListView.as_view(), name="sessions-list"),
    path("sessions/<uuid:session_id>/", SessionRevokeView.as_view(), name="session-revoke"),
    path("verify-email/", VerifyEmailView.as_view(), name="verify-email"),
    path("resend-verification/", ResendVerificationView.as_view(), name="resend-verification"),
    path("forgot-password/", ForgotPasswordView.as_view(), name="forgot-password"),
    path("password-reset/request/", ForgotPasswordView.as_view(), name="password-reset-request"),
    path("reset-password/", PasswordResetConfirmView.as_view(), name="reset-password"),
    path("change-password/", ChangePasswordView.as_view(), name="change-password"),
    path("otp/request/", RequestOTPView.as_view(), name="otp-request"),
    path("otp/verify/", VerifyOTPView.as_view(), name="otp-verify"),
    path("password-reset/confirm/", PasswordResetConfirmView.as_view(), name="password-reset-confirm"),
]
