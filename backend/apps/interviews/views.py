from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.applications.models import ApplicationStatusHistory, JobApplication
from common.permissions import EMPLOYER_ROLES
from .models import Interview, InterviewFeedback
from .serializers import InterviewFeedbackSerializer, InterviewSerializer


class InterviewViewSet(viewsets.ModelViewSet):
    serializer_class = InterviewSerializer

    def get_queryset(self):
        user = self.request.user
        if user.role == "CANDIDATE":
            return Interview.objects.select_related(
                "application__job__organisation", "application__candidate__user"
            ).filter(application__candidate__user=user)
        if user.role in EMPLOYER_ROLES:
            org_ids = user.employer_memberships.filter(is_active=True).values_list("organisation_id", flat=True)
            return Interview.objects.select_related(
                "application__job__organisation", "application__candidate__user"
            ).filter(application__job__organisation_id__in=org_ids)
        return Interview.objects.none()

    def perform_create(self, serializer):
        interview = serializer.save(scheduled_by=self.request.user)
        app = interview.application
        if app.status != JobApplication.Status.INTERVIEW:
            old = app.status
            app.status = JobApplication.Status.INTERVIEW
            app.save(update_fields=["status"])
            ApplicationStatusHistory.objects.create(
                application=app,
                from_status=old,
                to_status=JobApplication.Status.INTERVIEW,
                changed_by=self.request.user,
                notes="Interview scheduled",
            )

    @action(detail=True, methods=["post"])
    def feedback(self, request, pk=None):
        interview = self.get_object()
        fb, _ = InterviewFeedback.objects.update_or_create(
            interview=interview,
            defaults={
                "reviewer": request.user,
                "rating": request.data.get("rating", 3),
                "comments": request.data.get("comments", ""),
                "recommendation": request.data.get("recommendation", "PROCEED"),
            },
        )
        return Response(InterviewFeedbackSerializer(fb).data, status=status.HTTP_201_CREATED)
