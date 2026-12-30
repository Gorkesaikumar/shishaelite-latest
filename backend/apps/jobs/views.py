from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.audit.services import log_audit_event
from apps.employers.models import EmployerOrganisation
from common.permissions import IsEmployerUser, IsPlatformAdmin, IsVerifiedEmployer, has_admin_permission
from .filters import PublicJobFilter
from .models import Job
from .serializers import (
    AdminCreateJobSerializer,
    AdminJobSerializer,
    BulkApproveJobsSerializer,
    JobSerializer,
)
from .services import (
    bulk_approve_jobs,
    get_bulk_approval_preview,
    get_or_create_platform_organisation,
    transition_job_status,
)


class PublicJobViewSet(viewsets.ReadOnlyModelViewSet):
    """Publicly lists and retrieves only ACTIVE (published), non-expired jobs from VERIFIED employers."""

    serializer_class = JobSerializer
    permission_classes = [AllowAny]
    filterset_class = PublicJobFilter
    search_fields = [
        "title",
        "subject_or_department",
        "category_name",
        "description",
        "city",
        "state",
        "organisation__name",
        "qualification_required",
    ]
    ordering_fields = ["published_at", "salary_max", "min_experience_years"]
    lookup_field = "slug"

    def get_queryset(self):
        today = timezone.localdate()
        return (
            Job.objects.select_related(
                "organisation",
                "branch",
                "country_ref",
                "state_ref",
                "district_ref",
                "city_ref",
                "area_ref",
            )
            .filter(
                status=Job.Status.ACTIVE,
                organisation__verification_status="VERIFIED",
            )
            .filter(Q(closing_date__isnull=True) | Q(closing_date__gte=today))
        )

    @action(detail=False, methods=["get"])
    def suggestions(self, request):
        q = (request.query_params.get("q") or "").strip()
        if len(q) < 2:
            return Response({"suggestions": []})

        qs = self.get_queryset().filter(
            Q(title__icontains=q)
            | Q(subject_or_department__icontains=q)
            | Q(category_name__icontains=q)
            | Q(organisation__name__icontains=q)
            | Q(city__icontains=q)
            | Q(state__icontains=q)
        )[:25]

        seen = set()
        results = []
        q_lower = q.lower()
        for job in qs:
            candidates = [
                job.title,
                job.subject_or_department,
                job.category_name,
                job.organisation.name if job.organisation else "",
                job.city,
                job.state,
            ]
            for item in candidates:
                val = (item or "").strip()
                if val and q_lower in val.lower() and val.lower() not in seen:
                    seen.add(val.lower())
                    results.append(val)
                    if len(results) >= 8:
                        return Response({"suggestions": results})

        return Response({"suggestions": results})

    @action(detail=False, methods=["get"], url_path="filter-options")
    def filter_options(self, request):
        qs = self.get_queryset()
        states = sorted({(s or "").strip() for s in qs.values_list("state", flat=True) if (s or "").strip()})
        cities = sorted({(c or "").strip() for c in qs.values_list("city", flat=True) if (c or "").strip()})
        categories = sorted({(c or "").strip() for c in qs.values_list("category_name", flat=True) if (c or "").strip()})
        departments = sorted(
            {
                (d or "").strip()
                for d in qs.values_list("subject_or_department", flat=True)
                if (d or "").strip()
            }
        )
        return Response(
            {
                "states": states,
                "cities": cities,
                "categories": categories,
                "departments": departments,
            }
        )

    @action(detail=True, methods=["get"])
    def related(self, request, slug=None):
        job = self.get_object()
        base = self.get_queryset().exclude(id=job.id)
        same_cat = list(base.filter(Q(category_name__iexact=job.category_name) | Q(subject_or_department__iexact=job.subject_or_department)).distinct()[:4])
        seen_ids = {j.id for j in same_cat}
        if len(same_cat) < 4:
            fallback = list(base.filter(track=job.track).exclude(id__in=seen_ids)[: 4 - len(same_cat)])
            same_cat.extend(fallback)
            seen_ids.update(j.id for j in fallback)
        if len(same_cat) < 4:
            same_cat.extend(list(base.exclude(id__in=seen_ids)[: 4 - len(same_cat)]))
        return Response(JobSerializer(same_cat, many=True, context={"request": request}).data)


class EmployerJobViewSet(viewsets.ModelViewSet):
    """Employer job management scoped strictly to the authenticated employer's organisation."""

    serializer_class = JobSerializer

    def get_permissions(self):
        if self.action in ("create", "submit_for_review"):
            return [IsVerifiedEmployer()]
        return [IsEmployerUser()]

    def _get_org(self):
        membership = (
            self.request.user.employer_memberships.select_related("organisation")
            .filter(is_active=True)
            .first()
        )
        return membership.organisation if membership else None

    def get_queryset(self):
        org = self._get_org()
        if not org:
            return Job.objects.none()
        return Job.objects.select_related("organisation", "branch").filter(organisation=org)

    def perform_create(self, serializer):
        org = self._get_org()
        desired_status = self.request.data.get("status", Job.Status.DRAFT)
        if desired_status not in (Job.Status.DRAFT, Job.Status.PENDING_REVIEW):
            desired_status = Job.Status.DRAFT
        if desired_status == Job.Status.PENDING_REVIEW and not self.request.data.get("confirm_accurate_no_fee"):
            desired_status = Job.Status.DRAFT
        serializer.save(
            organisation=org,
            posted_by=self.request.user,
            status=desired_status,
            publishing_mode=Job.PublishingMode.RECRUITER,
            created_by_role=self.request.user.role,
        )

    @action(detail=True, methods=["post"])
    def submit_for_review(self, request, pk=None):
        job = self.get_object()
        if job.status not in (Job.Status.DRAFT, Job.Status.CLARIFICATION_REQUESTED):
            return Response(
                {"detail": f"Cannot submit job with status '{job.status}' for review."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not job.confirm_accurate_no_fee and not request.data.get("confirm_accurate_no_fee"):
            return Response(
                {"detail": "You must confirm that vacancy details are accurate and no fee is charged to candidates."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        job.confirm_accurate_no_fee = True
        job.status = Job.Status.PENDING_REVIEW
        job.save(update_fields=["confirm_accurate_no_fee", "status", "updated_at"])
        return Response(JobSerializer(job, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def change_status(self, request, pk=None):
        job = self.get_object()
        target = request.data.get("status")
        if target not in (Job.Status.PAUSED, Job.Status.CLOSED, Job.Status.ACTIVE, Job.Status.DRAFT):
            return Response({"detail": "Invalid status transition."}, status=status.HTTP_400_BAD_REQUEST)
        if target == Job.Status.ACTIVE:
            if job.status not in (Job.Status.APPROVED, Job.Status.PAUSED):
                return Response(
                    {"detail": "Job must be approved by an administrator before it can be published."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            job.published_by = request.user
            job.published_at = timezone.now()
            job.status = Job.Status.ACTIVE
            job.save(update_fields=["status", "published_by", "published_at", "updated_at"])
            return Response(JobSerializer(job, context={"request": request}).data)
        job.status = target
        job.save(update_fields=["status", "updated_at"])
        return Response(JobSerializer(job, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        job = self.get_object()
        copy = Job.objects.create(
            organisation=job.organisation,
            branch=job.branch,
            posted_by=request.user,
            title=f"{job.title} (Copy)",
            track=job.track,
            category_name=job.category_name,
            subject_or_department=job.subject_or_department,
            reporting_designation=job.reporting_designation,
            institution_type=job.institution_type,
            board_curriculum=job.board_curriculum,
            city=job.city,
            state=job.state,
            country=job.country,
            area_location=job.area_location,
            work_mode=job.work_mode,
            min_experience_years=job.min_experience_years,
            max_experience_years=job.max_experience_years,
            qualification_required=job.qualification_required,
            salary_min=job.salary_min,
            salary_max=job.salary_max,
            salary_period=job.salary_period,
            is_salary_negotiable=job.is_salary_negotiable,
            hide_salary=job.hide_salary,
            employment_type=job.employment_type,
            number_of_openings=job.number_of_openings,
            is_immediate_joining=job.is_immediate_joining,
            has_accommodation=job.has_accommodation,
            has_food=job.has_food,
            interview_mode=job.interview_mode,
            description=job.description,
            responsibilities=job.responsibilities,
            required_skills=job.required_skills,
            benefits=job.benefits,
            status=Job.Status.DRAFT,
            publishing_mode=Job.PublishingMode.RECRUITER,
            created_by_role=request.user.role,
        )
        return Response(JobSerializer(copy, context={"request": request}).data, status=status.HTTP_201_CREATED)


class AdminJobModerationViewSet(viewsets.ModelViewSet):
    """Admin job moderation, strict approval transitions, and direct/on-behalf job publishing."""

    queryset = (
        Job.objects.select_related(
            "organisation",
            "posted_by",
            "approved_by",
            "published_by",
            "moderated_by",
            "country_ref",
            "state_ref",
            "district_ref",
            "city_ref",
            "area_ref",
        )
        .all()
    )
    serializer_class = AdminJobSerializer
    permission_classes = [IsPlatformAdmin]
    filterset_fields = ["status", "track", "is_featured", "publishing_mode"]
    search_fields = ["title", "organisation__name", "city", "state", "category_name"]

    def get_permissions(self):
        if self.action in (
            "admin_create",
            "publish",
            "unpublish",
            "reopen",
            "duplicate",
            "bulk_approve",
            "bulk_approve_preview",
        ):
            return [has_admin_permission("settings.manage")()]
        return [IsPlatformAdmin()]

    def _serialize(self, job, request):
        return AdminJobSerializer(job, context={"request": request}).data

    def perform_update(self, serializer):
        instance = self.get_object()
        old_values = {field: getattr(instance, field, None) for field in serializer.validated_data.keys()}
        job = serializer.save()
        changed_fields = [
            field
            for field, new_val in serializer.validated_data.items()
            if old_values.get(field) != new_val
        ]
        log_audit_event(
            actor=self.request.user,
            action="JOB_UPDATED",
            target_type="Job",
            target_id=str(job.id),
            metadata={"changed_fields": changed_fields, "title": job.title, "slug": job.slug},
        )

    @action(detail=True, methods=["post"])
    def moderate(self, request, pk=None):
        """
        Backwards-compatible moderation endpoint backed by the strict transition service.
        Maps legacy status='ACTIVE' on PENDING jobs to APPROVE (separating approval from publishing).
        """
        job = self.get_object()
        notes = (request.data.get("moderation_notes") or "").strip()
        raw_action = (request.data.get("action") or "").strip().upper()
        raw_status = (request.data.get("status") or "").strip().upper()

        if raw_action:
            act = raw_action
        else:
            status_to_action = {
                Job.Status.APPROVED: "APPROVE",
                Job.Status.ACTIVE: "APPROVE" if job.status in (Job.Status.PENDING_REVIEW, Job.Status.CLARIFICATION_REQUESTED) else "PUBLISH",
                Job.Status.CLARIFICATION_REQUESTED: "CLARIFY",
                Job.Status.REJECTED: "REJECT",
                Job.Status.PAUSED: "UNPUBLISH",
                Job.Status.EXPIRED: "EXPIRE",
            }
            act = status_to_action.get(raw_status, "")
            if not act:
                return Response({"detail": "Invalid moderation status or action."}, status=status.HTTP_400_BAD_REQUEST)

        # Restrict direct publish/unpublish/reopen to SUPER_ADMIN / ADMIN
        if act in ("PUBLISH", "UNPUBLISH", "REOPEN") and not (
            request.user.is_superuser or request.user.role in ("SUPER_ADMIN", "ADMIN")
        ):
            return Response(
                {"detail": "Only Super Admin or Admin can publish, unpublish, or reopen jobs."},
                status=status.HTTP_403_FORBIDDEN,
            )

        updated = transition_job_status(job.id, act, request.user, notes=notes)
        return Response(self._serialize(updated, request))

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        notes = (request.data.get("moderation_notes") or "").strip()
        updated = transition_job_status(pk, "APPROVE", request.user, notes=notes)
        return Response(self._serialize(updated, request))

    @action(detail=False, methods=["get"], url_path="bulk-approve-preview")
    def bulk_approve_preview(self, request):
        search = (request.query_params.get("search") or "").strip()
        include_clarification = request.query_params.get("include_clarification") == "true"
        summary = get_bulk_approval_preview(
            search=search,
            include_clarification=include_clarification,
        )
        return Response(summary)

    @action(detail=False, methods=["post"], url_path="bulk-approve")
    def bulk_approve(self, request):
        serializer = BulkApproveJobsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        ip_address = (
            request.META.get("HTTP_X_FORWARDED_FOR", "").split(",")[0].strip()
            or request.META.get("REMOTE_ADDR")
            or None
        )
        result = bulk_approve_jobs(
            actor=request.user,
            scope=d["scope"],
            job_ids=d.get("job_ids", []),
            search=d.get("search", ""),
            notes=d.get("moderation_notes", ""),
            include_clarification=d.get("include_clarification", False),
            ip_address=ip_address,
        )
        http_status = (
            status.HTTP_207_MULTI_STATUS
            if result["execution_result"] == "PARTIAL_FAILURE"
            else status.HTTP_200_OK
        )
        return Response(result, status=http_status)

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        notes = (request.data.get("moderation_notes") or "").strip()
        raw_closing = (request.data.get("closing_date") or "").strip()
        closing_date = None
        if raw_closing:
            from datetime import date as _date
            try:
                closing_date = _date.fromisoformat(raw_closing)
            except ValueError:
                return Response(
                    {"detail": "Invalid closing_date format. Use YYYY-MM-DD."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        updated = transition_job_status(pk, "PUBLISH", request.user, notes=notes, closing_date=closing_date)
        return Response(self._serialize(updated, request))

    @action(detail=True, methods=["post"])
    def unpublish(self, request, pk=None):
        notes = (request.data.get("moderation_notes") or "").strip()
        updated = transition_job_status(pk, "UNPUBLISH", request.user, notes=notes)
        return Response(self._serialize(updated, request))

    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        notes = (request.data.get("moderation_notes") or "").strip()
        updated = transition_job_status(pk, "REOPEN", request.user, notes=notes)
        return Response(self._serialize(updated, request))

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        job = self.get_object()
        copy = Job.objects.create(
            organisation=job.organisation,
            branch=job.branch,
            posted_by=request.user,
            title=f"{job.title} (Copy)",
            track=job.track,
            category_name=job.category_name,
            subject_or_department=job.subject_or_department,
            reporting_designation=job.reporting_designation,
            institution_type=job.institution_type,
            board_curriculum=job.board_curriculum,
            city=job.city,
            state=job.state,
            country=job.country,
            area_location=job.area_location,
            pin_code=job.pin_code,
            work_mode=job.work_mode,
            min_experience_years=job.min_experience_years,
            max_experience_years=job.max_experience_years,
            qualification_required=job.qualification_required,
            salary_min=job.salary_min,
            salary_max=job.salary_max,
            salary_period=job.salary_period,
            is_salary_negotiable=job.is_salary_negotiable,
            hide_salary=job.hide_salary,
            employment_type=job.employment_type,
            number_of_openings=job.number_of_openings,
            is_immediate_joining=job.is_immediate_joining,
            has_accommodation=job.has_accommodation,
            has_food=job.has_food,
            interview_mode=job.interview_mode,
            description=job.description,
            responsibilities=job.responsibilities,
            required_skills=job.required_skills,
            benefits=job.benefits,
            contact_email=job.contact_email,
            contact_phone=job.contact_phone,
            application_instructions=job.application_instructions,
            status=Job.Status.DRAFT,
            publishing_mode=job.publishing_mode,
            created_by_role=request.user.role,
        )
        log_audit_event(
            actor=request.user,
            action="JOB_DUPLICATED_BY_ADMIN",
            target_type="Job",
            target_id=str(copy.id),
            metadata={"source_job_id": str(job.id)},
        )
        return Response(self._serialize(copy, request), status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["get"], url_path="recruiter-options")
    def recruiter_options(self, request):
        """Searchable list of real non-suspended recruiter organisations (excludes platform org)."""
        search = (request.query_params.get("search") or "").strip()
        verified_only = request.query_params.get("verified_only") == "true"

        qs = (
            EmployerOrganisation.objects.filter(is_platform=False)
            .exclude(verification_status=EmployerOrganisation.VerificationStatus.SUSPENDED)
            .prefetch_related("members__user")
            .order_by("name")
        )
        if verified_only:
            qs = qs.filter(verification_status=EmployerOrganisation.VerificationStatus.VERIFIED)
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(official_email__icontains=search)
                | Q(contact_person__icontains=search)
                | Q(city__icontains=search)
                | Q(members__user__full_name__icontains=search)
                | Q(members__user__email__icontains=search)
            ).distinct()

        data = []
        for org in qs[:50]:
            owner_member = org.members.filter(is_active=True).order_by("-member_role").first()
            recruiter_user = owner_member.user if owner_member else None
            data.append(
                {
                    "id": str(org.id),
                    "name": org.name,
                    "organisation_type": org.organisation_type,
                    "city": org.city,
                    "state": org.state,
                    "official_email": org.official_email,
                    "recruiter_name": recruiter_user.full_name if recruiter_user else org.contact_person,
                    "recruiter_email": recruiter_user.email if recruiter_user else org.official_email,
                    "verification_status": org.verification_status,
                    "account_status": "ACTIVE" if (not recruiter_user or recruiter_user.is_active) else "INACTIVE",
                }
            )
        return Response({"results": data})

    @action(detail=False, methods=["post"], url_path="admin-create")
    @transaction.atomic
    def admin_create(self, request):
        """Create and optionally publish a job as ShikshaElite Admin OR on behalf of a recruiter."""
        serializer = AdminCreateJobSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        mode = d["publishing_mode"]
        publish_action = d["publish_action"]

        if mode == Job.PublishingMode.ON_BEHALF_OF_RECRUITER:
            org = EmployerOrganisation.objects.filter(pk=d["organisation_id"], is_platform=False).first()
            if not org:
                return Response(
                    {"organisation_id": "Selected recruiter/organisation was not found."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if org.verification_status == EmployerOrganisation.VerificationStatus.SUSPENDED:
                return Response(
                    {"organisation_id": "Cannot create or publish a job for a suspended recruiter account."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            org = get_or_create_platform_organisation()

        job = Job.objects.create(
            organisation=org,
            posted_by=request.user,
            publishing_mode=mode,
            created_by_role=request.user.role,
            title=d["title"],
            description=d["description"],
            track=d["track"],
            category_name=d["category_name"],
            subject_or_department=d.get("subject_or_department", ""),
            reporting_designation=d.get("reporting_designation", ""),
            institution_type=d.get("institution_type") or org.organisation_type,
            board_curriculum=d.get("board_curriculum", ""),
            country_ref=d.get("country_ref"),
            state_ref=d.get("state_ref"),
            district_ref=d.get("district_ref"),
            city_ref=d.get("city_ref"),
            area_ref=d.get("area_ref"),
            country=d.get("country", "India"),
            state=d["state"],
            district=d.get("district", ""),
            city=d["city"],
            area_location=d.get("area_location", ""),
            pin_code=d.get("pin_code", ""),
            work_mode=d.get("work_mode", Job.WorkMode.ON_SITE),
            employment_type=d.get("employment_type", Job.EmploymentType.FULL_TIME),
            number_of_openings=d.get("number_of_openings"),
            min_experience_years=d.get("min_experience_years", 0),
            max_experience_years=d.get("max_experience_years"),
            qualification_required=d.get("qualification_required", ""),
            salary_min=d.get("salary_min"),
            salary_max=d.get("salary_max"),
            salary_period=d.get("salary_period", Job.SalaryPeriod.MONTHLY),
            is_salary_negotiable=d.get("is_salary_negotiable", False),
            hide_salary=d.get("hide_salary", False),
            is_immediate_joining=d.get("is_immediate_joining", False),
            has_accommodation=d.get("has_accommodation", False),
            has_food=d.get("has_food", False),
            interview_mode=d.get("interview_mode", ""),
            closing_date=d.get("closing_date"),
            contact_email=d.get("contact_email", ""),
            contact_phone=d.get("contact_phone", ""),
            application_instructions=d.get("application_instructions", ""),
            responsibilities=d.get("responsibilities", []),
            required_skills=d.get("required_skills", []),
            benefits=d.get("benefits", []),
            application_questions=d.get("application_questions", []),
            is_featured=d.get("is_featured", False),
            confirm_accurate_no_fee=True,
            status=Job.Status.DRAFT,
        )

        log_audit_event(
            actor=request.user,
            action="JOB_CREATED_BY_ADMIN",
            target_type="Job",
            target_id=str(job.id),
            metadata={
                "publishing_mode": mode,
                "organisation": org.name,
                "publish_action": publish_action,
            },
        )

        if publish_action == "SUBMIT_FOR_APPROVAL":
            job = transition_job_status(job.id, "SUBMIT", request.user, notify=False)
        elif publish_action == "PUBLISH_NOW":
            job = transition_job_status(job.id, "PUBLISH", request.user, notify=True)

        return Response(self._serialize(job, request), status=status.HTTP_201_CREATED)
