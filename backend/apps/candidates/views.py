import mimetypes

from django.db.models import Case, Count, IntegerField, Q, When
from django.http import FileResponse
from django.utils import timezone
from rest_framework import parsers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.applications.models import JobApplication, SavedJob
from apps.applications.serializers import JobApplicationSerializer, SavedJobSerializer
from apps.audit.services import log_audit_event
from apps.jobs.models import Job
from apps.jobs.serializers import JobSerializer
from apps.notifications.models import Notification
from apps.notifications.serializers import NotificationSerializer
from common.permissions import IsCandidate, IsPlatformAdmin, has_admin_permission
from .models import (
    CandidateDocument,
    CandidateEducation,
    CandidateExperience,
    CandidateProfile,
    CandidateSkill,
    JobAlert,
)
from .serializers import (
    AdminCandidateDetailSerializer,
    AdminCandidateDocumentSerializer,
    CandidateDocumentSerializer,
    CandidateEducationSerializer,
    CandidateExperienceSerializer,
    CandidateProfileSerializer,
    CandidateSkillSerializer,
    JobAlertSerializer,
)
from .services import get_completion_details, recalculate_completeness


class MyCandidateProfileView(APIView):
    permission_classes = [IsCandidate]

    def _get_profile(self, user):
        profile, _ = CandidateProfile.objects.get_or_create(user=user)
        return profile

    def get(self, request):
        profile = self._get_profile(request.user)
        recalculate_completeness(profile)
        return Response(CandidateProfileSerializer(profile).data)

    def patch(self, request):
        profile = self._get_profile(request.user)
        serializer = CandidateProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        recalculate_completeness(profile)
        return Response(CandidateProfileSerializer(profile).data)

    def post(self, request):
        """Supports privacy actions like data export or account deletion request."""
        profile = self._get_profile(request.user)
        req_action = request.data.get("action")
        if req_action == "request_export":
            profile.data_export_requested_at = timezone.now()
            profile.save(update_fields=["data_export_requested_at"])
            log_audit_event(actor=request.user, action="CANDIDATE_DATA_EXPORT_REQUEST", target_type="CandidateProfile", target_id=str(profile.id))
            return Response({"message": "Data export request recorded."})
        if req_action == "request_deletion":
            profile.deletion_requested_at = timezone.now()
            profile.save(update_fields=["deletion_requested_at"])
            log_audit_event(actor=request.user, action="CANDIDATE_DELETION_REQUEST", target_type="CandidateProfile", target_id=str(profile.id))
            return Response({"message": "Account deletion request recorded."})
        return Response({"detail": "Unknown action."}, status=status.HTTP_400_BAD_REQUEST)


class CandidateEducationViewSet(viewsets.ModelViewSet):
    serializer_class = CandidateEducationSerializer
    permission_classes = [IsCandidate]

    def get_queryset(self):
        return CandidateEducation.objects.filter(candidate__user=self.request.user)

    def perform_create(self, serializer):
        profile, _ = CandidateProfile.objects.get_or_create(user=self.request.user)
        serializer.save(candidate=profile)
        recalculate_completeness(profile)

    def perform_destroy(self, instance):
        profile = instance.candidate
        super().perform_destroy(instance)
        recalculate_completeness(profile)

    @action(detail=True, methods=["post"], url_path="set-primary")
    def set_primary(self, request, pk=None):
        doc = self.get_object()
        if doc.doc_type != CandidateDocument.DocType.RESUME:
            return Response(
                {"detail": "Only resume documents can be marked as primary."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        CandidateDocument.objects.filter(
            candidate=doc.candidate, doc_type=CandidateDocument.DocType.RESUME
        ).update(is_primary_resume=False)
        doc.is_primary_resume = True
        doc.save(update_fields=["is_primary_resume"])
        return Response(CandidateDocumentSerializer(doc).data)


class CandidateSkillViewSet(viewsets.ModelViewSet):
    serializer_class = CandidateSkillSerializer
    permission_classes = [IsCandidate]

    def get_queryset(self):
        return CandidateSkill.objects.filter(candidate__user=self.request.user)

    def perform_create(self, serializer):
        profile, _ = CandidateProfile.objects.get_or_create(user=self.request.user)
        serializer.save(candidate=profile)
        recalculate_completeness(profile)

    def perform_destroy(self, instance):
        profile = instance.candidate
        super().perform_destroy(instance)
        recalculate_completeness(profile)


class CandidateCompletionView(APIView):
    permission_classes = [IsCandidate]

    def get(self, request):
        profile, _ = CandidateProfile.objects.get_or_create(user=request.user)
        return Response(get_completion_details(profile))


class CandidateDashboardView(APIView):
    permission_classes = [IsCandidate]

    def get(self, request):
        profile, _ = CandidateProfile.objects.select_related("user").get_or_create(user=request.user)
        completion = get_completion_details(profile)

        app_agg = JobApplication.objects.filter(candidate=profile).aggregate(
            total=Count("id"),
            under_review=Count(
                Case(
                    When(status__in=[JobApplication.Status.SUBMITTED, JobApplication.Status.VIEWED], then=1),
                    output_field=IntegerField(),
                )
            ),
            shortlisted=Count(
                Case(
                    When(status=JobApplication.Status.SHORTLISTED, then=1),
                    output_field=IntegerField(),
                )
            ),
            interviews=Count(
                Case(
                    When(status=JobApplication.Status.INTERVIEW, then=1),
                    output_field=IntegerField(),
                )
            ),
            offers=Count(
                Case(
                    When(status__in=[JobApplication.Status.OFFERED, JobApplication.Status.HIRED], then=1),
                    output_field=IntegerField(),
                )
            ),
        )

        recent_apps = (
            JobApplication.objects.select_related("job", "job__organisation", "resume")
            .filter(candidate=profile)[:5]
        )

        today = timezone.localdate()
        base_jobs = (
            Job.objects.select_related("organisation", "branch")
            .filter(status=Job.Status.ACTIVE, organisation__verification_status="VERIFIED")
            .filter(Q(closing_date__isnull=True) | Q(closing_date__gte=today))
        )
        applied_job_ids = set(
            JobApplication.objects.filter(candidate=profile).values_list("job_id", flat=True)
        )
        candidate_jobs = base_jobs.exclude(id__in=applied_job_ids)[:40]

        preferred_locs = {str(loc).strip().lower() for loc in (profile.preferred_locations or []) if str(loc).strip()}
        skill_terms = {
            str(s).strip().lower()
            for s in (
                list(profile.teaching_subjects or [])
                + list(profile.job_skills or [])
                + list(profile.skills.values_list("skill", flat=True))
            )
            if str(s).strip()
        }

        scored = []
        for job in candidate_jobs:
            score = 0
            if job.track == profile.primary_category:
                score += 4
            if preferred_locs and (
                (job.city or "").lower() in preferred_locs or (job.state or "").lower() in preferred_locs
            ):
                score += 3
            if job.employment_type == profile.job_type_preference:
                score += 1
            job_text = f"{job.title} {job.subject_or_department} {job.category_name}".lower()
            for term in skill_terms:
                if term in job_text:
                    score += 2
                    break
            scored.append((score, job))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        recommended_jobs = [job for _, job in scored[:6]]

        recommendation_hint = None
        if not skill_terms or not preferred_locs:
            recommendation_hint = (
                "Add your subjects/skills and preferred locations in your profile to sharpen job recommendations."
            )

        saved_jobs_qs = SavedJob.objects.select_related("job", "job__organisation").filter(candidate=profile)
        notifications_qs = Notification.objects.filter(recipient=request.user)

        return Response(
            {
                "profile": CandidateProfileSerializer(profile).data,
                "completion": completion,
                "application_stats": app_agg,
                "recent_applications": JobApplicationSerializer(recent_apps, many=True).data,
                "recommended_jobs": JobSerializer(recommended_jobs, many=True).data,
                "recommendation_hint": recommendation_hint,
                "saved_jobs": SavedJobSerializer(saved_jobs_qs[:5], many=True).data,
                "saved_jobs_count": saved_jobs_qs.count(),
                "notifications": NotificationSerializer(notifications_qs[:5], many=True).data,
                "unread_notifications_count": notifications_qs.filter(is_read=False).count(),
            }
        )


class CandidateExperienceViewSet(viewsets.ModelViewSet):
    serializer_class = CandidateExperienceSerializer
    permission_classes = [IsCandidate]

    def get_queryset(self):
        return CandidateExperience.objects.filter(candidate__user=self.request.user)

    def perform_create(self, serializer):
        profile, _ = CandidateProfile.objects.get_or_create(user=self.request.user)
        serializer.save(candidate=profile)
        recalculate_completeness(profile)

    def perform_destroy(self, instance):
        profile = instance.candidate
        super().perform_destroy(instance)
        recalculate_completeness(profile)

    @action(detail=True, methods=["post"], url_path="set-primary")
    def set_primary(self, request, pk=None):
        doc = self.get_object()
        if doc.doc_type != CandidateDocument.DocType.RESUME:
            return Response(
                {"detail": "Only resume documents can be marked as primary."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        CandidateDocument.objects.filter(
            candidate=doc.candidate, doc_type=CandidateDocument.DocType.RESUME
        ).update(is_primary_resume=False)
        doc.is_primary_resume = True
        doc.save(update_fields=["is_primary_resume"])
        return Response(CandidateDocumentSerializer(doc).data)


class CandidateSkillViewSet(viewsets.ModelViewSet):
    serializer_class = CandidateSkillSerializer
    permission_classes = [IsCandidate]

    def get_queryset(self):
        return CandidateSkill.objects.filter(candidate__user=self.request.user)

    def perform_create(self, serializer):
        profile, _ = CandidateProfile.objects.get_or_create(user=self.request.user)
        serializer.save(candidate=profile)
        recalculate_completeness(profile)

    def perform_destroy(self, instance):
        profile = instance.candidate
        super().perform_destroy(instance)
        recalculate_completeness(profile)


class CandidateCompletionView(APIView):
    permission_classes = [IsCandidate]

    def get(self, request):
        profile, _ = CandidateProfile.objects.get_or_create(user=request.user)
        return Response(get_completion_details(profile))


class CandidateDashboardView(APIView):
    permission_classes = [IsCandidate]

    def get(self, request):
        profile, _ = CandidateProfile.objects.select_related("user").get_or_create(user=request.user)
        completion = get_completion_details(profile)

        app_agg = JobApplication.objects.filter(candidate=profile).aggregate(
            total=Count("id"),
            under_review=Count(
                Case(
                    When(status__in=[JobApplication.Status.SUBMITTED, JobApplication.Status.VIEWED], then=1),
                    output_field=IntegerField(),
                )
            ),
            shortlisted=Count(
                Case(
                    When(status=JobApplication.Status.SHORTLISTED, then=1),
                    output_field=IntegerField(),
                )
            ),
            interviews=Count(
                Case(
                    When(status=JobApplication.Status.INTERVIEW, then=1),
                    output_field=IntegerField(),
                )
            ),
            offers=Count(
                Case(
                    When(status__in=[JobApplication.Status.OFFERED, JobApplication.Status.HIRED], then=1),
                    output_field=IntegerField(),
                )
            ),
        )

        recent_apps = (
            JobApplication.objects.select_related("job", "job__organisation", "resume")
            .filter(candidate=profile)[:5]
        )

        today = timezone.localdate()
        base_jobs = (
            Job.objects.select_related("organisation", "branch")
            .filter(status=Job.Status.ACTIVE, organisation__verification_status="VERIFIED")
            .filter(Q(closing_date__isnull=True) | Q(closing_date__gte=today))
        )
        applied_job_ids = set(
            JobApplication.objects.filter(candidate=profile).values_list("job_id", flat=True)
        )
        candidate_jobs = base_jobs.exclude(id__in=applied_job_ids)[:40]

        preferred_locs = {str(loc).strip().lower() for loc in (profile.preferred_locations or []) if str(loc).strip()}
        skill_terms = {
            str(s).strip().lower()
            for s in (
                list(profile.teaching_subjects or [])
                + list(profile.job_skills or [])
                + list(profile.skills.values_list("skill", flat=True))
            )
            if str(s).strip()
        }

        scored = []
        for job in candidate_jobs:
            score = 0
            if job.track == profile.primary_category:
                score += 4
            if preferred_locs and (
                (job.city or "").lower() in preferred_locs or (job.state or "").lower() in preferred_locs
            ):
                score += 3
            if job.employment_type == profile.job_type_preference:
                score += 1
            job_text = f"{job.title} {job.subject_or_department} {job.category_name}".lower()
            for term in skill_terms:
                if term in job_text:
                    score += 2
                    break
            scored.append((score, job))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        recommended_jobs = [job for _, job in scored[:6]]

        recommendation_hint = None
        if not skill_terms or not preferred_locs:
            recommendation_hint = (
                "Add your subjects/skills and preferred locations in your profile to sharpen job recommendations."
            )

        saved_jobs_qs = SavedJob.objects.select_related("job", "job__organisation").filter(candidate=profile)
        notifications_qs = Notification.objects.filter(recipient=request.user)

        return Response(
            {
                "profile": CandidateProfileSerializer(profile).data,
                "completion": completion,
                "application_stats": app_agg,
                "recent_applications": JobApplicationSerializer(recent_apps, many=True).data,
                "recommended_jobs": JobSerializer(recommended_jobs, many=True).data,
                "recommendation_hint": recommendation_hint,
                "saved_jobs": SavedJobSerializer(saved_jobs_qs[:5], many=True).data,
                "saved_jobs_count": saved_jobs_qs.count(),
                "notifications": NotificationSerializer(notifications_qs[:5], many=True).data,
                "unread_notifications_count": notifications_qs.filter(is_read=False).count(),
            }
        )


class CandidateDocumentViewSet(viewsets.ModelViewSet):
    serializer_class = CandidateDocumentSerializer
    permission_classes = [IsCandidate]
    parser_classes = [parsers.MultiPartParser, parsers.FormParser]

    def get_queryset(self):
        return CandidateDocument.objects.filter(candidate__user=self.request.user)

    def create(self, request, *args, **kwargs):
        file_obj = request.FILES.get("file")
        if not file_obj:
            return Response({"detail": "No file uploaded."}, status=status.HTTP_400_BAD_REQUEST)

        profile, _ = CandidateProfile.objects.get_or_create(user=request.user)
        doc_type = request.data.get("doc_type", CandidateDocument.DocType.RESUME)
        title = request.data.get("title") or file_obj.name
        is_primary = str(request.data.get("is_primary_resume", "true")).lower() in ("true", "1", "yes")

        if doc_type == CandidateDocument.DocType.RESUME and is_primary:
            CandidateDocument.objects.filter(candidate=profile, doc_type=CandidateDocument.DocType.RESUME).update(
                is_primary_resume=False
            )

        doc = CandidateDocument(
            candidate=profile,
            doc_type=doc_type,
            title=title,
            file=file_obj,
            original_filename=file_obj.name,
            file_size=file_obj.size,
            is_primary_resume=is_primary if doc_type == CandidateDocument.DocType.RESUME else False,
        )
        doc.full_clean()
        doc.save()
        recalculate_completeness(profile)
        return Response(CandidateDocumentSerializer(doc).data, status=status.HTTP_201_CREATED)

    def perform_destroy(self, instance):
        profile = instance.candidate
        if instance.file:
            instance.file.delete(save=False)
        super().perform_destroy(instance)
        recalculate_completeness(profile)

    @action(detail=True, methods=["post"], url_path="set-primary")
    def set_primary(self, request, pk=None):
        doc = self.get_object()
        if doc.doc_type != CandidateDocument.DocType.RESUME:
            return Response(
                {"detail": "Only resume documents can be marked as primary."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        CandidateDocument.objects.filter(
            candidate=doc.candidate, doc_type=CandidateDocument.DocType.RESUME
        ).update(is_primary_resume=False)
        doc.is_primary_resume = True
        doc.save(update_fields=["is_primary_resume"])
        return Response(CandidateDocumentSerializer(doc).data)


class CandidateSkillViewSet(viewsets.ModelViewSet):
    serializer_class = CandidateSkillSerializer
    permission_classes = [IsCandidate]

    def get_queryset(self):
        return CandidateSkill.objects.filter(candidate__user=self.request.user)

    def perform_create(self, serializer):
        profile, _ = CandidateProfile.objects.get_or_create(user=self.request.user)
        serializer.save(candidate=profile)
        recalculate_completeness(profile)

    def perform_destroy(self, instance):
        profile = instance.candidate
        super().perform_destroy(instance)
        recalculate_completeness(profile)


class CandidateCompletionView(APIView):
    permission_classes = [IsCandidate]

    def get(self, request):
        profile, _ = CandidateProfile.objects.get_or_create(user=request.user)
        return Response(get_completion_details(profile))


class CandidateDashboardView(APIView):
    permission_classes = [IsCandidate]

    def get(self, request):
        profile, _ = CandidateProfile.objects.select_related("user").get_or_create(user=request.user)
        completion = get_completion_details(profile)

        app_agg = JobApplication.objects.filter(candidate=profile).aggregate(
            total=Count("id"),
            under_review=Count(
                Case(
                    When(status__in=[JobApplication.Status.SUBMITTED, JobApplication.Status.VIEWED], then=1),
                    output_field=IntegerField(),
                )
            ),
            shortlisted=Count(
                Case(
                    When(status=JobApplication.Status.SHORTLISTED, then=1),
                    output_field=IntegerField(),
                )
            ),
            interviews=Count(
                Case(
                    When(status=JobApplication.Status.INTERVIEW, then=1),
                    output_field=IntegerField(),
                )
            ),
            offers=Count(
                Case(
                    When(status__in=[JobApplication.Status.OFFERED, JobApplication.Status.HIRED], then=1),
                    output_field=IntegerField(),
                )
            ),
        )

        recent_apps = (
            JobApplication.objects.select_related("job", "job__organisation", "resume")
            .filter(candidate=profile)[:5]
        )

        today = timezone.localdate()
        base_jobs = (
            Job.objects.select_related("organisation", "branch")
            .filter(status=Job.Status.ACTIVE, organisation__verification_status="VERIFIED")
            .filter(Q(closing_date__isnull=True) | Q(closing_date__gte=today))
        )
        applied_job_ids = set(
            JobApplication.objects.filter(candidate=profile).values_list("job_id", flat=True)
        )
        candidate_jobs = base_jobs.exclude(id__in=applied_job_ids)[:40]

        preferred_locs = {str(loc).strip().lower() for loc in (profile.preferred_locations or []) if str(loc).strip()}
        skill_terms = {
            str(s).strip().lower()
            for s in (
                list(profile.teaching_subjects or [])
                + list(profile.job_skills or [])
                + list(profile.skills.values_list("skill", flat=True))
            )
            if str(s).strip()
        }

        scored = []
        for job in candidate_jobs:
            score = 0
            if job.track == profile.primary_category:
                score += 4
            if preferred_locs and (
                (job.city or "").lower() in preferred_locs or (job.state or "").lower() in preferred_locs
            ):
                score += 3
            if job.employment_type == profile.job_type_preference:
                score += 1
            job_text = f"{job.title} {job.subject_or_department} {job.category_name}".lower()
            for term in skill_terms:
                if term in job_text:
                    score += 2
                    break
            scored.append((score, job))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        recommended_jobs = [job for _, job in scored[:6]]

        recommendation_hint = None
        if not skill_terms or not preferred_locs:
            recommendation_hint = (
                "Add your subjects/skills and preferred locations in your profile to sharpen job recommendations."
            )

        saved_jobs_qs = SavedJob.objects.select_related("job", "job__organisation").filter(candidate=profile)
        notifications_qs = Notification.objects.filter(recipient=request.user)

        return Response(
            {
                "profile": CandidateProfileSerializer(profile).data,
                "completion": completion,
                "application_stats": app_agg,
                "recent_applications": JobApplicationSerializer(recent_apps, many=True).data,
                "recommended_jobs": JobSerializer(recommended_jobs, many=True).data,
                "recommendation_hint": recommendation_hint,
                "saved_jobs": SavedJobSerializer(saved_jobs_qs[:5], many=True).data,
                "saved_jobs_count": saved_jobs_qs.count(),
                "notifications": NotificationSerializer(notifications_qs[:5], many=True).data,
                "unread_notifications_count": notifications_qs.filter(is_read=False).count(),
            }
        )


class JobAlertViewSet(viewsets.ModelViewSet):
    serializer_class = JobAlertSerializer
    permission_classes = [IsCandidate]

    def get_queryset(self):
        return JobAlert.objects.filter(candidate__user=self.request.user)

    def perform_create(self, serializer):
        profile, _ = CandidateProfile.objects.get_or_create(user=self.request.user)
        serializer.save(candidate=profile)


class AdminCandidateViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = (
        CandidateProfile.objects.select_related("user")
        .prefetch_related("educations", "experiences", "skills", "documents")
        .annotate(applications_count=Count("applications", distinct=True))
        .all()
    )
    serializer_class = CandidateProfileSerializer
    permission_classes = [has_admin_permission("candidates.view")]
    search_fields = [
        "candidate_code",
        "user__full_name",
        "user__email",
        "user__mobile_number",
        "whatsapp_number",
        "current_designation",
        "previous_institution",
        "city",
        "state",
    ]
    filterset_fields = [
        "primary_category",
        "candidate_category",
        "status",
        "total_experience_range",
        "willing_to_relocate",
        "profile_visibility",
    ]

    def get_serializer_class(self):
        if self.action in ("retrieve", "profile"):
            return AdminCandidateDetailSerializer
        return CandidateProfileSerializer

    def _stream_candidate_document(self, request, profile, doc):
        if not doc or not doc.file:
            return Response(
                {"detail": "Requested document was not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        try:
            file_handle = doc.file.open("rb")
        except (FileNotFoundError, OSError):
            return Response(
                {"detail": "Document file is missing from private storage."},
                status=status.HTTP_404_NOT_FOUND,
            )

        preview = str(request.query_params.get("preview", "")).lower() in ("1", "true", "yes")
        guessed_type, _ = mimetypes.guess_type(doc.original_filename or "")
        content_type = guessed_type or "application/octet-stream"

        log_audit_event(
            actor=request.user,
            action="DOCUMENT_PREVIEWED" if preview else "DOCUMENT_DOWNLOADED",
            target_type="CandidateDocument",
            target_id=str(doc.id),
            metadata={
                "candidate_id": str(profile.id),
                "doc_type": doc.doc_type,
                "original_filename": doc.original_filename,
            },
        )
        response = FileResponse(
            file_handle,
            as_attachment=not preview,
            filename=doc.original_filename,
            content_type=content_type,
        )
        response["X-Content-Type-Options"] = "nosniff"
        return response

    @action(detail=True, methods=["get"], url_path="profile")
    def profile(self, request, pk=None):
        profile = self.get_object()
        return Response(AdminCandidateDetailSerializer(profile).data)

    @action(detail=True, methods=["get"], url_path="education")
    def education(self, request, pk=None):
        profile = self.get_object()
        return Response(CandidateEducationSerializer(profile.educations.all(), many=True).data)

    @action(detail=True, methods=["get"], url_path="experience")
    def experience(self, request, pk=None):
        profile = self.get_object()
        return Response(CandidateExperienceSerializer(profile.experiences.all(), many=True).data)

    @action(detail=True, methods=["get"], url_path="skills")
    def skills(self, request, pk=None):
        profile = self.get_object()
        return Response(
            {
                "skills": CandidateSkillSerializer(profile.skills.all(), many=True).data,
                "teaching_subjects": profile.teaching_subjects or [],
                "job_skills": profile.job_skills or [],
                "tools_systems": profile.tools_systems or [],
                "languages_known": profile.languages_known or [],
                "grade_levels": profile.grade_levels or [],
                "curriculum_boards": profile.curriculum_boards or [],
            }
        )

    @action(detail=True, methods=["get"], url_path="certifications")
    def certifications(self, request, pk=None):
        profile = self.get_object()
        certs = profile.documents.filter(doc_type=CandidateDocument.DocType.CERTIFICATE)
        return Response(AdminCandidateDocumentSerializer(certs, many=True).data)

    @action(detail=True, methods=["get"], url_path="documents")
    def documents(self, request, pk=None):
        profile = self.get_object()
        return Response(AdminCandidateDocumentSerializer(profile.documents.all(), many=True).data)

    @action(detail=True, methods=["get"], url_path="resume/download")
    def download_resume(self, request, pk=None):
        profile = self.get_object()
        resumes = profile.documents.filter(doc_type=CandidateDocument.DocType.RESUME)
        doc = resumes.filter(is_primary_resume=True).first() or resumes.first()
        if not doc:
            return Response(
                {"detail": "No resume uploaded by this candidate."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return self._stream_candidate_document(request, profile, doc)

    @action(detail=True, methods=["get"], url_path=r"documents/(?P<document_id>[^/.]+)/download")
    def download_document(self, request, pk=None, document_id=None):
        profile = self.get_object()
        doc = CandidateDocument.objects.filter(id=document_id, candidate=profile).first()
        if not doc:
            return Response(
                {"detail": "Document not found for this candidate."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return self._stream_candidate_document(request, profile, doc)

    @action(detail=True, methods=["get"], url_path="applications")
    def applications(self, request, pk=None):
        profile = self.get_object()
        qs = (
            JobApplication.objects.select_related("job", "job__organisation", "resume")
            .filter(candidate=profile)
            .order_by("-applied_at")
        )
        page = self.paginate_queryset(qs)
        if page is not None:
            serializer = JobApplicationSerializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        return Response(JobApplicationSerializer(qs, many=True).data)

    @action(detail=True, methods=["post"], url_path="toggle-active", permission_classes=[has_admin_permission("candidates.manage")])
    def toggle_active(self, request, pk=None):
        profile = self.get_object()
        profile.user.is_active = not profile.user.is_active
        profile.user.save(update_fields=["is_active"])
        log_audit_event(
            actor=request.user,
            action="CANDIDATE_ACCOUNT_STATUS_CHANGED",
            target_type="User",
            target_id=str(profile.user_id),
            metadata={"is_active": profile.user.is_active},
        )
        return Response({"id": str(profile.id), "is_active": profile.user.is_active})
