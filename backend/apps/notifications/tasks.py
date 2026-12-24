import logging
from celery import shared_task
from django.conf import settings
from django.core.mail import send_mail
from .models import Notification, NotificationDeliveryLog

logger = logging.getLogger(__name__)


def _dispatch_email(recipient_email: str, subject: str, body: str, event_key: str):
    try:
        send_mail(
            subject=subject,
            message=body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[recipient_email],
            fail_silently=False,
        )
        NotificationDeliveryLog.objects.create(
            recipient_address=recipient_email,
            channel="EMAIL",
            event_key=event_key,
            status="SENT",
        )
    except Exception as exc:
        NotificationDeliveryLog.objects.create(
            recipient_address=recipient_email,
            channel="EMAIL",
            event_key=event_key,
            status="FAILED",
            error_message=str(exc),
        )
        raise


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_application_confirmation_notification(self, application_id: str):
    from apps.applications.models import JobApplication

    app = JobApplication.objects.select_related("candidate__user", "job__organisation").filter(id=application_id).first()
    if not app:
        return
    user = app.candidate.user
    Notification.objects.create(
        recipient=user,
        title=f"Application submitted: {app.job.title}",
        message=f"Your application to {app.job.organisation.name} has been received.",
        link="/candidate/dashboard",
    )
    try:
        _dispatch_email(
            user.email,
            f"Application Submitted: {app.job.title}",
            f"Dear {user.full_name},\n\nYour application for {app.job.title} at {app.job.organisation.name} has been submitted.\n\nRegards,\nShikshaElite",
            "APPLICATION_SUBMITTED",
        )
    except Exception as exc:
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_application_status_notification(self, application_id: str, new_status: str):
    from apps.applications.models import JobApplication

    app = JobApplication.objects.select_related("candidate__user", "job__organisation").filter(id=application_id).first()
    if not app:
        return
    user = app.candidate.user
    Notification.objects.create(
        recipient=user,
        title=f"Application update: {new_status.title()}",
        message=f"Your application for {app.job.title} at {app.job.organisation.name} is now {new_status}.",
        link="/candidate/dashboard",
    )
    try:
        _dispatch_email(
            user.email,
            f"Application Status Update: {app.job.title}",
            f"Dear {user.full_name},\n\nYour application for {app.job.title} at {app.job.organisation.name} has been updated to: {new_status}.\n\nRegards,\nShikshaElite",
            f"APPLICATION_{new_status}",
        )
    except Exception as exc:
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_employer_status_notification(self, org_id: str, new_status: str, notes: str = ""):
    from apps.employers.models import EmployerOrganisation

    org = EmployerOrganisation.objects.filter(id=org_id).first()
    if not org:
        return
    for member in org.members.select_related("user").filter(is_active=True):
        Notification.objects.create(
            recipient=member.user,
            title=f"Institution verification: {new_status.replace('_', ' ').title()}",
            message=notes or f"Your institution {org.name} status is now {new_status}.",
            link="/employer/dashboard",
        )
    try:
        _dispatch_email(
            org.official_email,
            f"ShikshaElite Institution Verification: {new_status}",
            f"Hello {org.contact_person},\n\nVerification status for {org.name} is now {new_status}.\n{notes}\n\nRegards,\nShikshaElite",
            f"EMPLOYER_{new_status}",
        )
    except Exception as exc:
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_job_moderation_notification(self, job_id: str, new_status: str, notes: str = ""):
    from apps.jobs.models import Job

    job = Job.objects.select_related("organisation", "posted_by").filter(id=job_id).first()
    if not job:
        return
    if job.posted_by:
        Notification.objects.create(
            recipient=job.posted_by,
            title=f"Job moderation: {job.title}",
            message=notes or f"Status updated to {new_status}.",
            link="/employer/dashboard",
        )
    try:
        _dispatch_email(
            job.organisation.official_email,
            f"Job Vacancy Update: {job.title} ({new_status})",
            f"Your vacancy '{job.title}' is now {new_status}.\n{notes}\n\nRegards,\nShikshaElite",
            f"JOB_{new_status}",
        )
    except Exception as exc:
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_candidate_welcome_email_task(
    self, user_email: str, full_name: str, verification_url: str, idempotency_key: str | None = None
):
    from apps.notifications.services.email_service import send_candidate_welcome_email
    from apps.notifications.services.resend_service import ResendConfigurationError

    try:
        return send_candidate_welcome_email(
            user_email=user_email,
            full_name=full_name,
            verification_url=verification_url,
            idempotency_key=idempotency_key,
        )
    except ResendConfigurationError as exc:
        logger.error("Resend configuration error on candidate welcome email: %s", exc)
        return {"sent": False, "error": str(exc)}
    except Exception as exc:
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_recruiter_welcome_email_task(
    self,
    user_email: str,
    full_name: str,
    institution_name: str,
    verification_url: str,
    idempotency_key: str | None = None,
):
    from apps.notifications.services.email_service import send_recruiter_welcome_email
    from apps.notifications.services.resend_service import ResendConfigurationError

    try:
        return send_recruiter_welcome_email(
            user_email=user_email,
            full_name=full_name,
            institution_name=institution_name,
            verification_url=verification_url,
            idempotency_key=idempotency_key,
        )
    except ResendConfigurationError as exc:
        logger.error("Resend configuration error on recruiter welcome email: %s", exc)
        return {"sent": False, "error": str(exc)}
    except Exception as exc:
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_email_verification_task(
    self, user_email: str, full_name: str, verification_url: str, idempotency_key: str | None = None
):
    from apps.notifications.services.email_service import send_email_verification
    from apps.notifications.services.resend_service import ResendConfigurationError

    try:
        return send_email_verification(
            user_email=user_email,
            full_name=full_name,
            verification_url=verification_url,
            idempotency_key=idempotency_key,
        )
    except ResendConfigurationError as exc:
        logger.error("Resend configuration error on verification email: %s", exc)
        return {"sent": False, "error": str(exc)}
    except Exception as exc:
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_password_reset_email_task(
    self, user_email: str, full_name: str, reset_url: str, idempotency_key: str | None = None
):
    from apps.notifications.services.email_service import send_password_reset_email
    from apps.notifications.services.resend_service import ResendConfigurationError

    try:
        return send_password_reset_email(
            user_email=user_email,
            full_name=full_name,
            reset_url=reset_url,
            idempotency_key=idempotency_key,
        )
    except ResendConfigurationError as exc:
        logger.error("Resend configuration error on password reset email: %s", exc)
        return {"sent": False, "error": str(exc)}
    except Exception as exc:
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_password_reset_success_email_task(
    self,
    user_email: str,
    full_name: str,
    login_path: str = "/login",
    idempotency_key: str | None = None,
):
    from apps.notifications.services.email_service import send_password_reset_success_email
    from apps.notifications.services.resend_service import ResendConfigurationError

    try:
        return send_password_reset_success_email(
            user_email=user_email,
            full_name=full_name,
            login_path=login_path,
            idempotency_key=idempotency_key,
        )
    except ResendConfigurationError as exc:
        logger.error("Resend configuration error on password reset success email: %s", exc)
        return {"sent": False, "error": str(exc)}
    except Exception as exc:
        raise self.retry(exc=exc)
