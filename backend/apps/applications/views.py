from django.http import FileResponse, Http404
from django.db import transaction
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.audit.services import log_audit_event
from apps.candidates.models import CandidateDocument, CandidateProfile
from apps.jobs.models import Job
from apps.notifications.tasks import (
    send_application_confirmation_notification,
    send_application_status_notification,
)
from common.permissions import IsCandidate, IsEmployerUser, has_admin_permission
from common.utilities.documents import (
    build_content_disposition,
    guess_document_content_type,
    is_preview_request,
)
from .models import ApplicationStatusHistory, JobApplication, SavedJob
from .serializers import (
    ADMIN_STATUS_TRANSITIONS,
    AdminApplicationDetailSerializer,
    EmployerApplicantDetailSerializer,
    JobApplicationSerializer,
    SavedJobSerializer,
)


class CandidateApplicationViewSet(viewsets.ModelViewSet):
    serializer_class = JobApplicationSerializer
    permission_classes = [IsCandidate]
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        return (
            JobApplication.objects.select_related("job", "job__organisation", "candidate__user", "resume")
            .prefetch_related("status_history")
            .filter(candidate__user=self.request.user)
        )

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        job_id = request.data.get("job")
        job = Job.objects.select_related("organisation").filter(
            id=job_id, status=Job.Status.ACTIVE, organisation__verification_status="VERIFIED"
        ).first()
        if not job or job.is_expired:
            return Response(
                {"detail": "This vacancy is no longer active or accepting applications."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        profile, _ = CandidateProfile.objects.get_or_create(user=request.user)
        if JobApplication.objects.filter(job=job, candidate=profile).exists():
            return Response(
                {"detail": "You have already applied to this position."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        resume_id = request.data.get("resume")
        resume = None
        if resume_id:
            resume = CandidateDocument.objects.filter(id=resume_id, candidate=profile).first()
        if not resume:
            resume = CandidateDocument.objects.filter(
                candidate=profile, doc_type=CandidateDocument.DocType.RESUME
            ).first()

        photo_id = request.data.get("candidate_photo")
        candidate_photo = None
        if photo_id:
            candidate_photo = CandidateDocument.objects.filter(
                id=photo_id, candidate=profile, doc_type=CandidateDocument.DocType.PHOTO
            ).first()

        personal_info = request.data.get("personal_info")
        if not isinstance(personal_info, dict):
            personal_info = {}
        screening_answers = request.data.get("screening_answers")
        if not isinstance(screening_answers, dict):
            screening_answers = {}
        additional_info = request.data.get("additional_info")
        if not isinstance(additional_info, dict):
            additional_info = {}
        declaration_accepted = bool(request.data.get("declaration_accepted", False))

        application = JobApplication.objects.create(
            job=job,
            candidate=profile,
            resume=resume,
            candidate_photo=candidate_photo,
            cover_note=request.data.get("cover_note", ""),
            personal_info=personal_info,
            screening_answers=screening_answers,
            additional_info=additional_info,
            declaration_accepted=declaration_accepted,
            status=JobApplication.Status.SUBMITTED,
        )
        ApplicationStatusHistory.objects.create(
            application=application,
            from_status="",
            to_status=JobApplication.Status.SUBMITTED,
            changed_by=request.user,
        )
        try:
            send_application_confirmation_notification.delay(str(application.id))
        except Exception:
            pass
        return Response(JobApplicationSerializer(application).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def withdraw(self, request, pk=None):
        app = self.get_object()
        if app.status in (JobApplication.Status.HIRED, JobApplication.Status.WITHDRAWN):
            return Response({"detail": "Cannot withdraw this application."}, status=status.HTTP_400_BAD_REQUEST)
        old = app.status
        app.status = JobApplication.Status.WITHDRAWN
        app.save(update_fields=["status"])
        ApplicationStatusHistory.objects.create(
            application=app,
            from_status=old,
            to_status=JobApplication.Status.WITHDRAWN,
            changed_by=request.user,
            notes=request.data.get("notes", "Withdrawn by candidate"),
        )
        return Response(JobApplicationSerializer(app).data)


class SavedJobViewSet(viewsets.ModelViewSet):
    serializer_class = SavedJobSerializer
    permission_classes = [IsCandidate]
    http_method_names = ["get", "post", "delete", "head", "options"]

    def get_queryset(self):
        return SavedJob.objects.select_related("job", "job__organisation").filter(
            candidate__user=self.request.user
        )

    def create(self, request, *args, **kwargs):
        profile, _ = CandidateProfile.objects.get_or_create(user=request.user)
        job_id = request.data.get("job")
        job = Job.objects.filter(id=job_id, status=Job.Status.ACTIVE).first()
        if not job:
            return Response({"detail": "Job not found."}, status=status.HTTP_404_NOT_FOUND)
        saved, _ = SavedJob.objects.get_or_create(candidate=profile, job=job)
        return Response(SavedJobSerializer(saved).data, status=status.HTTP_201_CREATED)


class EmployerApplicationViewSet(viewsets.ReadOnlyModelViewSet):
    """Employer applicant pipeline scoped strictly to the employer's organisation."""

    permission_classes = [IsEmployerUser]
    filterset_fields = ["job", "status"]
    search_fields = ["candidate__user__full_name", "candidate__current_designation", "candidate__city"]

    def _get_org(self):
        membership = self.request.user.employer_memberships.select_related("organisation").filter(is_active=True).first()
        return membership.organisation if membership else None

    def get_queryset(self):
        org = self._get_org()
        if not org:
            return JobApplication.objects.none()
        return (
            JobApplication.objects.select_related("job", "job__organisation", "candidate__user", "resume")
            .prefetch_related("status_history", "candidate__educations", "candidate__experiences", "candidate__documents")
            .filter(job__organisation=org)
        )

    def get_serializer_class(self):
        if self.action == "retrieve":
            return EmployerApplicantDetailSerializer
        return JobApplicationSerializer

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        # Only mark VIEWED when employer genuinely opens the application
        if instance.status == JobApplication.Status.SUBMITTED:
            instance.status = JobApplication.Status.VIEWED
            instance.viewed_at = timezone.now()
            instance.save(update_fields=["status", "viewed_at"])
            ApplicationStatusHistory.objects.create(
                application=instance,
                from_status=JobApplication.Status.SUBMITTED,
                to_status=JobApplication.Status.VIEWED,
                changed_by=request.user,
            )
        elif not instance.viewed_at:
            instance.viewed_at = timezone.now()
            instance.save(update_fields=["viewed_at"])
        serializer = self.get_serializer(instance)
        return Response(serializer.data)

    @action(detail=True, methods=["post"])
    def update_stage(self, request, pk=None):
        app = self.get_object()
        new_status = request.data.get("status")
        valid = {
            JobApplication.Status.SHORTLISTED,
            JobApplication.Status.INTERVIEW,
            JobApplication.Status.OFFERED,
            JobApplication.Status.HIRED,
            JobApplication.Status.REJECTED,
        }
        if new_status not in valid:
            return Response({"detail": "Invalid application stage."}, status=status.HTTP_400_BAD_REQUEST)

        old = app.status
        app.status = new_status
        if "employer_notes" in request.data:
            app.employer_notes = request.data["employer_notes"]
        app.save(update_fields=["status", "employer_notes"])

        ApplicationStatusHistory.objects.create(
            application=app,
            from_status=old,
            to_status=new_status,
            changed_by=request.user,
            notes=request.data.get("notes", ""),
        )
        send_application_status_notification.delay(str(app.id), new_status)
        return Response(JobApplicationSerializer(app).data)


class AdminApplicationViewSet(viewsets.ReadOnlyModelViewSet):
    """Operations view of platform applications with full candidate details, status updates, remarks, and secure document downloads."""

    permission_classes = [has_admin_permission("applications.view")]
    queryset = (
        JobApplication.objects.select_related(
            "job", "job__organisation", "candidate__user", "resume", "candidate_photo"
        )
        .prefetch_related(
            "status_history",
            "status_history__changed_by",
            "candidate__educations",
            "candidate__experiences",
            "candidate__skills",
            "candidate__documents",
        )
        .all()
    )
    filterset_fields = ["status", "job"]
    search_fields = ["candidate__user__full_name", "job__title", "job__organisation__name", "reference_id"]

    def get_serializer_class(self):
        if self.action == "retrieve":
            return AdminApplicationDetailSerializer
        return JobApplicationSerializer

    def _stream_document(self, request, application, doc):
        if not doc or not doc.file:
            return Response({"detail": "Requested document was not found."}, status=status.HTTP_404_NOT_FOUND)
        try:
            file_handle = doc.file.open("rb")
        except (FileNotFoundError, OSError):
            return Response(
                {"detail": "Document file is missing from private storage."},
                status=status.HTTP_404_NOT_FOUND,
            )

        preview = is_preview_request(request)
        content_type = guess_document_content_type(doc.original_filename)
        log_audit_event(
            actor=request.user,
            action="DOCUMENT_PREVIEWED" if preview else "DOCUMENT_DOWNLOADED",
            target_type="CandidateDocument",
            target_id=str(doc.id),
            metadata={
                "application_id": str(application.id),
                "candidate_id": str(application.candidate_id),
                "doc_type": doc.doc_type,
            },
        )
        response = FileResponse(
            file_handle,
            as_attachment=not preview,
            filename=doc.original_filename,
            content_type=content_type,
        )
        response["Content-Disposition"] = build_content_disposition(
            doc.original_filename, inline=preview
        )
        response["X-Content-Type-Options"] = "nosniff"
        return response

    @action(detail=True, methods=["get"], url_path="resume/download")
    def download_resume(self, request, pk=None):
        app = self.get_object()
        if not app.resume:
            return Response(
                {"detail": "No resume has been uploaded for this application."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return self._stream_document(request, app, app.resume)

    @action(detail=True, methods=["get"], url_path=r"documents/(?P<document_id>[^/.]+)/download")
    def download_document(self, request, pk=None, document_id=None):
        app = self.get_object()
        doc = CandidateDocument.objects.filter(id=document_id, candidate=app.candidate).first()
        if not doc:
            return Response(
                {"detail": "Document not found for this candidate application."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return self._stream_document(request, app, doc)

    @action(detail=True, methods=["post"], url_path="update-status")
    @transaction.atomic
    def update_status(self, request, pk=None):
        app = self.get_object()
        new_status = (request.data.get("status") or "").strip().upper()
        remarks = (request.data.get("remarks") or "").strip()

        valid_statuses = {choice[0] for choice in JobApplication.Status.choices}
        if new_status not in valid_statuses:
            return Response({"detail": "Invalid application status."}, status=status.HTTP_400_BAD_REQUEST)

        allowed_next = ADMIN_STATUS_TRANSITIONS.get(app.status, [])
        if new_status != app.status and new_status not in allowed_next:
            return Response(
                {
                    "detail": f"Cannot transition application from '{app.status}' to '{new_status}'.",
                    "allowed_transitions": allowed_next,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        old_status = app.status
        app.status = new_status
        update_fields = ["status", "updated_at"]
        if new_status == JobApplication.Status.VIEWED and not app.viewed_at:
            app.viewed_at = timezone.now()
            update_fields.append("viewed_at")
        if remarks:
            app.employer_notes = remarks
            update_fields.append("employer_notes")
        app.save(update_fields=update_fields)

        ApplicationStatusHistory.objects.create(
            application=app,
            from_status=old_status,
            to_status=new_status,
            changed_by=request.user,
            notes=remarks or f"Status updated from {old_status} to {new_status}",
        )
        log_audit_event(
            actor=request.user,
            action="APPLICATION_STATUS_UPDATED",
            target_type="JobApplication",
            target_id=str(app.id),
            metadata={"from_status": old_status, "to_status": new_status},
        )
        try:
            send_application_status_notification.delay(str(app.id), new_status)
        except Exception:
            pass
        app = self.get_queryset().get(pk=app.pk)
        return Response(AdminApplicationDetailSerializer(app, context={"request": request}).data)

    @action(detail=True, methods=["post"], url_path="remarks")
    def add_remark(self, request, pk=None):
        app = self.get_object()
        note = (request.data.get("remarks") or "").strip()
        if not note:
            return Response({"detail": "Remark text is required."}, status=status.HTTP_400_BAD_REQUEST)

        app.employer_notes = note
        app.save(update_fields=["employer_notes", "updated_at"])
        ApplicationStatusHistory.objects.create(
            application=app,
            from_status=app.status,
            to_status=app.status,
            changed_by=request.user,
            notes=note,
        )
        log_audit_event(
            actor=request.user,
            action="APPLICATION_REMARK_ADDED",
            target_type="JobApplication",
            target_id=str(app.id),
        )
        app = self.get_queryset().get(pk=app.pk)
        return Response(AdminApplicationDetailSerializer(app, context={"request": request}).data)
