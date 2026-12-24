import logging
from datetime import timedelta
from celery import shared_task
from django.utils import timezone
from .models import Job

logger = logging.getLogger(__name__)


@shared_task
def expire_stale_jobs():
    today = timezone.localdate()
    expired_count = Job.objects.filter(
        status=Job.Status.ACTIVE,
        closing_date__isnull=False,
        closing_date__lt=today,
    ).update(status=Job.Status.EXPIRED)
    logger.info("Expired %s stale jobs.", expired_count)
    return {"expired_jobs": expired_count}


@shared_task
def send_job_expiry_reminders():
    target_date = timezone.localdate() + timedelta(days=3)
    jobs = Job.objects.select_related("organisation").filter(
        status=Job.Status.ACTIVE,
        closing_date=target_date,
    )
    count = 0
    for job in jobs:
        logger.info("Job expiry reminder queued for %s (%s)", job.title, job.organisation.official_email)
        count += 1
    return {"reminders_queued": count}
