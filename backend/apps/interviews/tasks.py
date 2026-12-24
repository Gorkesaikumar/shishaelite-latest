import logging
from datetime import timedelta
from celery import shared_task
from django.utils import timezone
from .models import Interview

logger = logging.getLogger(__name__)


@shared_task
def send_upcoming_interview_reminders():
    now = timezone.now()
    window_end = now + timedelta(hours=24)
    upcoming = Interview.objects.select_related(
        "application__candidate__user", "application__job__organisation"
    ).filter(
        status__in=[Interview.Status.SCHEDULED, Interview.Status.RESCHEDULED],
        reminder_sent=False,
        scheduled_at__gte=now,
        scheduled_at__lte=window_end,
    )
    count = 0
    for interview in upcoming:
        logger.info(
            "Interview reminder for %s (%s) at %s",
            interview.application.candidate.user.email,
            interview.application.job.title,
            interview.scheduled_at,
        )
        interview.reminder_sent = True
        interview.save(update_fields=["reminder_sent"])
        count += 1
    return {"reminders_sent": count}
