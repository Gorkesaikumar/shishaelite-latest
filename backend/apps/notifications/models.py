import uuid
from django.conf import settings
from django.db import models


class Notification(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=180)
    message = models.TextField()
    link = models.CharField(max_length=255, blank=True)
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class NotificationTemplate(models.Model):
    key = models.CharField(max_length=80, unique=True)
    channel = models.CharField(max_length=20, default="EMAIL")
    subject = models.CharField(max_length=200)
    body = models.TextField()
    is_active = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)


class NotificationDeliveryLog(models.Model):
    class Status(models.TextChoices):
        QUEUED = "QUEUED", "Queued"
        SENT = "SENT", "Sent"
        FAILED = "FAILED", "Failed"
        RETRYING = "RETRYING", "Retrying"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    recipient_address = models.CharField(max_length=180)
    channel = models.CharField(max_length=20)
    event_key = models.CharField(max_length=80)
    subject = models.CharField(max_length=255, blank=True, default="")
    provider = models.CharField(max_length=40, blank=True, default="")
    provider_message_id = models.CharField(max_length=120, blank=True, default="")
    status = models.CharField(max_length=20, default=Status.SENT)
    attempts = models.PositiveSmallIntegerField(default=1)
    error_message = models.TextField(blank=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
