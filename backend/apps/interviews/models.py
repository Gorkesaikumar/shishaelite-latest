import uuid
from django.conf import settings
from django.db import models


class Interview(models.Model):
    class Mode(models.TextChoices):
        IN_PERSON = "IN_PERSON", "In-Person"
        VIDEO = "VIDEO", "Video Call"
        PHONE = "PHONE", "Phone"
        DEMO_LESSON = "DEMO_LESSON", "Demo Lesson"

    class Status(models.TextChoices):
        SCHEDULED = "SCHEDULED", "Scheduled"
        RESCHEDULED = "RESCHEDULED", "Rescheduled"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    application = models.ForeignKey(
        "applications.JobApplication", on_delete=models.CASCADE, related_name="interviews"
    )
    scheduled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="scheduled_interviews"
    )
    scheduled_at = models.DateTimeField(db_index=True)
    mode = models.CharField(max_length=20, choices=Mode.choices, default=Mode.VIDEO)
    location_or_link = models.CharField(max_length=300, blank=True)
    instructions = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.SCHEDULED)
    reminder_sent = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["scheduled_at"]


class InterviewFeedback(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    interview = models.OneToOneField(Interview, on_delete=models.CASCADE, related_name="feedback")
    reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    rating = models.PositiveSmallIntegerField(default=3)
    comments = models.TextField()
    recommendation = models.CharField(max_length=40, default="PROCEED")
    created_at = models.DateTimeField(auto_now_add=True)
