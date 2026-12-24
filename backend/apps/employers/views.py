import logging
from django.db import transaction
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import OTPVerification, User, UserSession
from apps.accounts.serializers import UserSerializer
from apps.accounts.tasks import create_otp_record, send_otp_notification
from apps.accounts.views import _set_auth_cookies
from apps.audit.services import log_audit_event
from common.permissions import IsEmployerUser, IsPlatformAdmin, has_admin_permission
from .models import EmployerOrganisation, EmployerUser, InstitutionBranch
from .serializers import (
    BulkApproveEmployersSerializer,
    EmployerOrganisationSerializer,
    EmployerRegisterSerializer,
    EmployerUserSerializer,
    InstitutionBranchSerializer,
)
from .services import (
    bulk_approve_employers,
    get_bulk_approve_employers_preview,
    moderate_employer_organisation,
)


logger = logging.getLogger(__name__)


class EmployerRegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    @transaction.atomic
    def post(self, request):
        serializer = EmployerRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = User.objects.create_user(
            email=data["email"],
            password=data["password"],
            full_name=data["full_name"],
            mobile_number=data["mobile_number"],
            role=User.Role.EMPLOYER_OWNER,
            consent_accepted=True,
            consent_accepted_at=timezone.now(),
        )
        org = EmployerOrganisation.objects.create(
            name=data["institution_name"],
            organisation_type=data["organisation_type"],
            website=data.get("website", ""),
            official_email=data["email"],
            contact_person=data["full_name"],
            contact_mobile=data["mobile_number"],
            address=data["address"],
            city=data["city"],
            state=data["state"],
            pin_code=data.get("pin_code", ""),
            curriculum_boards=data.get("curriculum_boards", []),
            registration_number=data.get("registration_number", ""),
            description=data.get("description", ""),
            verification_status=EmployerOrganisation.VerificationStatus.PENDING,
        )
        EmployerUser.objects.create(
            organisation=org,
            user=user,
            member_role=EmployerUser.MemberRole.OWNER,
            designation=data.get("designation", "Principal / HR"),
        )

        otp = create_otp_record(target=user.email, purpose=OTPVerification.Purpose.EMAIL_VERIFY, user=user)

        from apps.accounts.tokens import build_email_verification_url
        from apps.notifications.tasks import send_recruiter_welcome_email_task

        verification_url = build_email_verification_url(user)

        def _dispatch_otp():
            try:
                send_recruiter_welcome_email_task.delay(
                    user.email,
                    user.full_name,
                    org.name,
                    verification_url,
                    f"recruiter-welcome-{user.id}",
                )
            except Exception as exc:
                logger.warning("Failed to dispatch recruiter welcome email: %s", exc)
            try:
                send_otp_notification.delay(user.email, otp.code, otp.purpose)
            except Exception as exc:
                logger.warning("Failed to dispatch employer OTP notification: %s", exc)

        transaction.on_commit(_dispatch_otp)

        refresh = RefreshToken.for_user(user)
        refresh["portal"] = "employer"
        refresh["role"] = user.role
        response = Response(
            {
                "portal": "employer",
                "user": UserSerializer(user).data,
                "organisation": EmployerOrganisationSerializer(org).data,
                "access": str(refresh.access_token),
                "message": "Institution registered and submitted for verification.",
            },
            status=status.HTTP_201_CREATED,
        )
        _set_auth_cookies(response, refresh)
        return response


class MyEmployerOrganisationView(APIView):
    permission_classes = [IsEmployerUser]

    def _get_org(self, user):
        membership = user.employer_memberships.select_related("organisation").filter(is_active=True).first()
        return membership.organisation if membership else None

    def get(self, request):
        org = self._get_org(request.user)
        if not org:
            return Response({"detail": "No active employer organisation found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(EmployerOrganisationSerializer(org).data)

    def patch(self, request):
        org = self._get_org(request.user)
        if not org:
            return Response({"detail": "No active employer organisation found."}, status=status.HTTP_404_NOT_FOUND)
        serializer = EmployerOrganisationSerializer(org, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class InstitutionBranchViewSet(viewsets.ModelViewSet):
    serializer_class = InstitutionBranchSerializer
    permission_classes = [IsEmployerUser]

    def _get_org(self):
        membership = self.request.user.employer_memberships.select_related("organisation").filter(is_active=True).first()
        return membership.organisation if membership else None

    def get_queryset(self):
        org = self._get_org()
        if not org:
            return InstitutionBranch.objects.none()
        return InstitutionBranch.objects.filter(organisation=org)

    def perform_create(self, serializer):
        org = self._get_org()
        serializer.save(organisation=org)


class EmployerRecruiterViewSet(viewsets.ModelViewSet):
    serializer_class = EmployerUserSerializer
    permission_classes = [IsEmployerUser]

    def _get_membership(self):
        return self.request.user.employer_memberships.select_related("organisation").filter(is_active=True).first()

    def get_queryset(self):
        membership = self._get_membership()
        if not membership:
            return EmployerUser.objects.none()
        return EmployerUser.objects.select_related("user").filter(organisation=membership.organisation)

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        membership = self._get_membership()
        if not membership or membership.member_role != EmployerUser.MemberRole.OWNER:
            return Response({"detail": "Only organisation owners can add recruiters."}, status=status.HTTP_403_FORBIDDEN)

        email = (request.data.get("email") or "").lower().strip()
        full_name = (request.data.get("full_name") or "").strip()
        password = request.data.get("password") or "TempPass123!"
        if not email or not full_name:
            return Response({"detail": "Full name and email are required."}, status=status.HTTP_400_BAD_REQUEST)
        if User.objects.filter(email=email).exists():
            return Response({"detail": "A user with this email already exists."}, status=status.HTTP_400_BAD_REQUEST)

        new_user = User.objects.create_user(
            email=email,
            password=password,
            full_name=full_name,
            role=User.Role.EMPLOYER_RECRUITER,
            consent_accepted=True,
            consent_accepted_at=timezone.now(),
        )
        member = EmployerUser.objects.create(
            organisation=membership.organisation,
            user=new_user,
            member_role=EmployerUser.MemberRole.RECRUITER,
            designation=request.data.get("designation", "Recruiter"),
            can_post_jobs=bool(request.data.get("can_post_jobs", True)),
            can_manage_applicants=bool(request.data.get("can_manage_applicants", True)),
        )
        return Response(EmployerUserSerializer(member).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="toggle-active")
    def toggle_active(self, request, pk=None):
        membership = self._get_membership()
        if not membership or membership.member_role != EmployerUser.MemberRole.OWNER:
            return Response(
                {"detail": "Only organisation owners can manage recruiter access."},
                status=status.HTTP_403_FORBIDDEN,
            )
        target = self.get_object()
        if target.member_role == EmployerUser.MemberRole.OWNER:
            return Response(
                {"detail": "Organisation owner access cannot be revoked here."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        target.is_active = not target.is_active
        target.save(update_fields=["is_active"])
        if not target.is_active:
            UserSession.objects.filter(user=target.user, is_active=True).update(
                is_active=False, revoked_at=timezone.now()
            )
        log_audit_event(
            actor=request.user,
            action="EMPLOYER_RECRUITER_ACCESS_TOGGLED",
            target_type="EmployerUser",
            target_id=str(target.id),
            metadata={"is_active": target.is_active},
        )
        return Response(EmployerUserSerializer(target).data)


class EmployerVerificationStatusView(APIView):
    permission_classes = [IsEmployerUser]

    def get(self, request):
        membership = (
            request.user.employer_memberships.select_related("organisation")
            .filter(is_active=True)
            .first()
        )
        if not membership:
            return Response({"verification_status": "NONE"}, status=status.HTTP_404_NOT_FOUND)
        org = membership.organisation
        return Response(
            {
                "id": str(org.id),
                "name": org.name,
                "verification_status": org.verification_status,
                "verification_notes": org.verification_notes,
                "verified_at": org.verified_at,
            }
        )


class FeaturedInstitutionsView(APIView):
    """Publicly lists only verified institutions marked as featured."""

    permission_classes = [AllowAny]

    def get(self, request):
        orgs = EmployerOrganisation.objects.filter(
            verification_status=EmployerOrganisation.VerificationStatus.VERIFIED,
            is_featured=True,
        )[:12]
        return Response(EmployerOrganisationSerializer(orgs, many=True).data)


class AdminEmployerViewSet(viewsets.ModelViewSet):
    queryset = EmployerOrganisation.objects.prefetch_related("branches").all()
    serializer_class = EmployerOrganisationSerializer
    permission_classes = [IsPlatformAdmin]
    filterset_fields = ["verification_status", "organisation_type", "state", "is_featured"]
    search_fields = ["name", "official_email", "city", "state", "contact_person"]

    def get_permissions(self):
        if self.action in ("bulk_approve", "bulk_approve_preview"):
            return [has_admin_permission("settings.manage")()]
        return [IsPlatformAdmin()]

    @action(detail=True, methods=["post"])
    def moderate(self, request, pk=None):
        org = self.get_object()
        new_status = request.data.get("verification_status")
        notes = request.data.get("verification_notes", "")
        updated = moderate_employer_organisation(
            org.id,
            new_status,
            request.user,
            notes=notes,
            notify=True,
            require_pending=False,
        )
        return Response(EmployerOrganisationSerializer(updated).data)

    @action(detail=False, methods=["get"], url_path="bulk-approve-preview")
    def bulk_approve_preview(self, request):
        search = (request.query_params.get("search") or "").strip()
        summary = get_bulk_approve_employers_preview(search=search)
        return Response(summary)

    @action(detail=False, methods=["post"], url_path="bulk-approve")
    def bulk_approve(self, request):
        serializer = BulkApproveEmployersSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        ip_address = (
            request.META.get("HTTP_X_FORWARDED_FOR", "").split(",")[0].strip()
            or request.META.get("REMOTE_ADDR")
            or None
        )
        result = bulk_approve_employers(
            actor=request.user,
            scope=d["scope"],
            employer_ids=d.get("employer_ids", []),
            search=d.get("search", ""),
            notes=d.get("verification_notes", ""),
            ip_address=ip_address,
        )
        http_status = (
            status.HTTP_207_MULTI_STATUS
            if result["execution_result"] == "PARTIAL_FAILURE"
            else status.HTTP_200_OK
        )
        return Response(result, status=http_status)
