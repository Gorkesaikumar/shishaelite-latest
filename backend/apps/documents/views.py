from django.http import FileResponse, Http404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.applications.models import JobApplication
from apps.audit.services import log_audit_event
from apps.candidates.models import CandidateDocument
from common.permissions import ADMIN_ROLES, EMPLOYER_ROLES
from common.utilities.documents import (
    build_content_disposition,
    guess_document_content_type,
    is_preview_request,
)


class ProtectedDocumentDownloadView(APIView):
    """Enforces strict RBAC & candidate consent before streaming private resumes/docs."""

    permission_classes = [IsAuthenticated]

    def get(self, request, document_id):
        doc = CandidateDocument.objects.select_related("candidate__user").filter(id=document_id).first()
        if not doc or not doc.file:
            raise Http404("Document not found.")

        user = request.user
        allowed = False

        if user.is_superuser or user.role in ADMIN_ROLES:
            allowed = True
        elif doc.candidate.user_id == user.id:
            allowed = True
        elif user.role in EMPLOYER_ROLES:
            org_ids = list(
                user.employer_memberships.filter(
                    is_active=True, organisation__verification_status="VERIFIED"
                ).values_list("organisation_id", flat=True)
            )
            if org_ids and doc.candidate.consent_employer_access:
                allowed = JobApplication.objects.filter(
                    candidate=doc.candidate, job__organisation_id__in=org_ids
                ).exists()

        if not allowed:
            return Response(
                {"detail": "You do not have permission to access this document."},
                status=status.HTTP_403_FORBIDDEN,
            )

        preview = is_preview_request(request)
        content_type = guess_document_content_type(doc.original_filename)
        log_audit_event(
            actor=user,
            action="DOCUMENT_PREVIEWED" if preview else "DOCUMENT_DOWNLOADED",
            target_type="CandidateDocument",
            target_id=str(doc.id),
            metadata={"candidate_id": str(doc.candidate_id)},
        )
        response = FileResponse(
            doc.file.open("rb"),
            as_attachment=not preview,
            filename=doc.original_filename,
            content_type=content_type,
        )
        response["Content-Disposition"] = build_content_disposition(
            doc.original_filename, inline=preview
        )
        response["X-Content-Type-Options"] = "nosniff"
        return response
