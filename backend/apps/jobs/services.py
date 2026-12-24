"""
Centralized Job Moderation, Approval, Publication & Platform Identity Services.
Enforces strict state transitions inside atomic database transactions with row locking.
"""

from __future__ import annotations

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import log_audit_event
from apps.employers.models import EmployerOrganisation
from apps.notifications.tasks import send_job_moderation_notification

from .models import Job

PLATFORM_ORG_NAME = "ShikshaElite"
PLATFORM_ORG_SLUG = "shikshaelite-platform"

# Explicit backend state machine: action -> allowed source statuses
ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "APPROVE": {Job.Status.PENDING_REVIEW, Job.Status.CLARIFICATION_REQUESTED},
    "CLARIFY": {Job.Status.PENDING_REVIEW, Job.Status.APPROVED},
    "REJECT": {Job.Status.PENDING_REVIEW, Job.Status.CLARIFICATION_REQUESTED, Job.Status.APPROVED},
    "PUBLISH": {Job.Status.APPROVED, Job.Status.PAUSED, Job.Status.DRAFT},
    "UNPUBLISH": {Job.Status.ACTIVE},
    "REOPEN": {Job.Status.REJECTED, Job.Status.EXPIRED, Job.Status.CLOSED},
    "EXPIRE": {Job.Status.ACTIVE, Job.Status.PAUSED},
    "SUBMIT": {Job.Status.DRAFT, Job.Status.CLARIFICATION_REQUESTED},
}


def get_allowed_actions(job: Job, is_admin_publisher: bool = False) -> list[str]:
    """Return valid UI/API action names for the job's current status."""
    actions: list[str] = []
    if job.status in ALLOWED_TRANSITIONS["APPROVE"]:
        actions.append("APPROVE")
    if job.status in ALLOWED_TRANSITIONS["CLARIFY"]:
        actions.append("CLARIFY")
    if job.status in ALLOWED_TRANSITIONS["REJECT"]:
        actions.append("REJECT")
    if is_admin_publisher and job.status in ALLOWED_TRANSITIONS["PUBLISH"]:
        actions.append("PUBLISH")
    if is_admin_publisher and job.status in ALLOWED_TRANSITIONS["UNPUBLISH"]:
        actions.append("UNPUBLISH")
    if is_admin_publisher and job.status in ALLOWED_TRANSITIONS["REOPEN"]:
        actions.append("REOPEN")
    return actions


def get_or_create_platform_organisation() -> EmployerOrganisation:
    """
    Return the explicit internal ShikshaElite platform organisation record.
    Never creates a fake recruiter user account.
    """
    org, created = EmployerOrganisation.objects.get_or_create(
        slug=PLATFORM_ORG_SLUG,
        defaults={
            "name": PLATFORM_ORG_NAME,
            "organisation_type": "Platform",
            "website": "https://shikshaelite.com",
            "official_email": "careers@shikshaelite.com",
            "contact_person": "ShikshaElite Team",
            "contact_mobile": "0000000000",
            "address": "ShikshaElite Platform",
            "city": "Bengaluru",
            "state": "Karnataka",
            "description": "Official vacancies published directly by ShikshaElite.",
            "verification_status": EmployerOrganisation.VerificationStatus.VERIFIED,
            "is_platform": True,
        },
    )
    if not created and (not org.is_platform or org.verification_status != EmployerOrganisation.VerificationStatus.VERIFIED):
        org.is_platform = True
        org.verification_status = EmployerOrganisation.VerificationStatus.VERIFIED
        org.save(update_fields=["is_platform", "verification_status", "updated_at"])
    return org


def validate_job_for_publish(job: Job) -> None:
    """Validate mandatory fields and organisation eligibility before publishing."""
    errors = []
    if not (job.title or "").strip():
        errors.append("Job title is required.")
    if not (job.description or "").strip():
        errors.append("Job description is required.")
    if not (job.city or "").strip() or not (job.state or "").strip():
        errors.append("City and State are required.")
    if job.organisation.verification_status == EmployerOrganisation.VerificationStatus.SUSPENDED:
        errors.append("Cannot publish a job for a suspended recruiter/organisation.")
    if job.closing_date and job.closing_date < timezone.localdate():
        errors.append("Cannot publish a job whose closing date is already in the past.")
    if errors:
        raise ValidationError({"detail": " ".join(errors)})


def _safe_notify_moderation(job_id: str, new_status: str, notes: str) -> None:
    try:
        send_job_moderation_notification.delay(job_id, new_status, notes)
    except Exception:
        # Never fail an atomic state transition because the async broker is offline in dev/tests.
        pass


def transition_job_status(
    job_id,
    action: str,
    actor,
    notes: str = "",
    notify: bool = True,
    closing_date=None,
) -> Job:
    """
    Concurrency-safe job status transition enforced on the backend.
    Raises DRF ValidationError on any invalid or duplicate transition.
    """
    act = (action or "").strip().upper()
    if act not in ALLOWED_TRANSITIONS:
        raise ValidationError({"detail": f"Unsupported moderation action '{act}'."})

    with transaction.atomic():
        job = (
            Job.objects.select_for_update(of=("self",))
            .select_related("organisation", "posted_by")
            .get(pk=job_id)
        )
        old_status = job.status
        allowed = ALLOWED_TRANSITIONS[act]

        if old_status not in allowed:
            if act == "APPROVE" and old_status == Job.Status.APPROVED:
                raise ValidationError({"detail": "This job has already been approved."})
            if act == "APPROVE" and old_status == Job.Status.ACTIVE:
                raise ValidationError({"detail": "Published/active jobs cannot be approved again."})
            if act == "PUBLISH" and old_status == Job.Status.ACTIVE:
                raise ValidationError({"detail": "This job is already published."})
            raise ValidationError(
                {"detail": f"Action '{act}' is not allowed when job status is '{old_status}'."}
            )

        now = timezone.now()
        if act == "APPROVE":
            job.status = Job.Status.APPROVED
            job.approved_by = actor
            job.approved_at = now
            job.moderated_by = actor
            job.moderated_at = now
            if notes:
                job.moderation_notes = notes
        elif act == "CLARIFY":
            job.status = Job.Status.CLARIFICATION_REQUESTED
            job.moderated_by = actor
            job.moderated_at = now
            job.moderation_notes = notes
        elif act == "REJECT":
            job.status = Job.Status.REJECTED
            job.moderated_by = actor
            job.moderated_at = now
            job.moderation_notes = notes
        elif act == "PUBLISH":
            if closing_date:
                job.closing_date = closing_date
            validate_job_for_publish(job)
            job.status = Job.Status.ACTIVE
            job.published_by = actor
            job.published_at = now
            if not job.approved_at:
                job.approved_by = actor
                job.approved_at = now
            if not job.moderated_at:
                job.moderated_by = actor
                job.moderated_at = now
        elif act == "UNPUBLISH":
            job.status = Job.Status.PAUSED
            job.moderated_by = actor
            job.moderated_at = now
            if notes:
                job.moderation_notes = notes
        elif act == "REOPEN":
            job.status = Job.Status.PENDING_REVIEW
            job.moderated_by = actor
            job.moderated_at = now
            if notes:
                job.moderation_notes = notes
        elif act == "EXPIRE":
            job.status = Job.Status.EXPIRED
            job.moderated_by = actor
            job.moderated_at = now
        elif act == "SUBMIT":
            job.status = Job.Status.PENDING_REVIEW

        job.save()

        log_audit_event(
            actor=actor,
            action=f"JOB_{act}",
            target_type="Job",
            target_id=str(job.id),
            metadata={
                "from_status": old_status,
                "to_status": job.status,
                "notes": notes,
                "publishing_mode": job.publishing_mode,
                "organisation_id": str(job.organisation_id),
            },
        )

    if notify and act in ("APPROVE", "CLARIFY", "REJECT", "PUBLISH"):
        _safe_notify_moderation(str(job.id), job.status, notes)

    return job


BULK_APPROVE_BATCH_SIZE = 50


def get_bulk_approval_eligibility_errors(job: Job) -> list[str]:
    """Return human-readable reasons why a job is not eligible for bulk approval."""
    errors: list[str] = []
    if job.status not in ALLOWED_TRANSITIONS["APPROVE"]:
        if job.status == Job.Status.APPROVED:
            errors.append("Already approved.")
        elif job.status == Job.Status.ACTIVE:
            errors.append("Already published/active.")
        elif job.status == Job.Status.REJECTED:
            errors.append("Job is rejected.")
        elif job.status == Job.Status.EXPIRED:
            errors.append("Job is expired.")
        else:
            errors.append(f"Status '{job.status}' is not eligible for approval.")
        return errors

    if job.closing_date and job.closing_date < timezone.localdate():
        errors.append("Closing date is in the past (expired).")
    if job.organisation.verification_status == EmployerOrganisation.VerificationStatus.SUSPENDED:
        errors.append("Employer organisation is suspended.")
    if not (job.title or "").strip():
        errors.append("Job title is missing.")
    if not (job.description or "").strip():
        errors.append("Job description is missing.")
    if not (job.city or "").strip() or not (job.state or "").strip():
        errors.append("City and State are required.")
    return errors


def build_pending_jobs_queryset(search: str = "", include_clarification: bool = False):
    """Build the unpaginated queryset for jobs currently in the pending moderation scope."""
    statuses = [Job.Status.PENDING_REVIEW]
    if include_clarification:
        statuses.append(Job.Status.CLARIFICATION_REQUESTED)

    qs = Job.objects.select_related("organisation", "posted_by").filter(status__in=statuses)
    term = (search or "").strip()
    if term:
        qs = qs.filter(
            Q(title__icontains=term)
            | Q(organisation__name__icontains=term)
            | Q(city__icontains=term)
            | Q(state__icontains=term)
            | Q(category_name__icontains=term)
        )
    return qs.order_by("created_at", "id")


def get_bulk_approval_preview(search: str = "", include_clarification: bool = False) -> dict:
    """Compute exact server-side pending, eligible, and excluded job counts across all pages."""
    qs = build_pending_jobs_queryset(search=search, include_clarification=include_clarification)
    total_pending = 0
    eligible_count = 0
    excluded_reasons: dict[str, int] = {}

    for job in qs.iterator(chunk_size=200):
        total_pending += 1
        reasons = get_bulk_approval_eligibility_errors(job)
        if reasons:
            for reason in reasons:
                excluded_reasons[reason] = excluded_reasons.get(reason, 0) + 1
        else:
            eligible_count += 1

    return {
        "scope": "filtered_pending" if (search or "").strip() else "all_pending",
        "search": (search or "").strip(),
        "total_pending": total_pending,
        "eligible_count": eligible_count,
        "excluded_count": total_pending - eligible_count,
        "excluded_reasons": [
            {"reason": reason, "count": count}
            for reason, count in sorted(excluded_reasons.items(), key=lambda kv: (-kv[1], kv[0]))
        ],
    }


def _extract_validation_message(exc: ValidationError) -> str:
    detail = getattr(exc, "detail", exc)
    if isinstance(detail, dict) and "detail" in detail:
        raw = detail["detail"]
        return " ".join(str(x) for x in raw) if isinstance(raw, list) else str(raw)
    if isinstance(detail, list):
        return " ".join(str(x) for x in detail)
    return str(detail)


def bulk_approve_jobs(
    *,
    actor,
    scope: str = "all_pending",
    job_ids: list | None = None,
    search: str = "",
    notes: str = "",
    include_clarification: bool = False,
    batch_size: int = BULK_APPROVE_BATCH_SIZE,
    ip_address: str | None = None,
) -> dict:
    """
    Safely bulk-approve eligible pending jobs in controlled per-job transactions.

    Reuses `transition_job_status(..., action="APPROVE")` for every job so that
    row locking, state validation, approval metadata, individual audit logs, and
    post-commit notifications stay 100% consistent with individual approvals.
    """
    normalized_scope = (scope or "all_pending").strip().lower()
    if normalized_scope not in ("all_pending", "filtered_pending", "selected"):
        raise ValidationError({"scope": "Invalid scope. Use 'all_pending', 'filtered_pending', or 'selected'."})

    clean_search = (search or "").strip()
    approved: list[dict] = []
    skipped: list[dict] = []
    failed: list[dict] = []

    if normalized_scope == "selected":
        unique_ids: list[str] = []
        seen: set[str] = set()
        for raw_id in (job_ids or []):
            sid = str(raw_id).strip()
            if sid and sid not in seen:
                seen.add(sid)
                unique_ids.append(sid)

        if not unique_ids:
            raise ValidationError({"job_ids": "Provide at least one job ID when scope is 'selected'."})

        total_pending = 0
        eligible_ids_snapshot: list[str] = []

        for start in range(0, len(unique_ids), batch_size):
            batch_ids = unique_ids[start : start + batch_size]
            jobs_by_id = {
                str(j.id): j
                for j in Job.objects.select_related("organisation", "posted_by").filter(id__in=batch_ids)
            }
            for sid in batch_ids:
                job = jobs_by_id.get(sid)
                if not job:
                    skipped.append({"id": sid, "title": "", "reason": "Job not found."})
                    continue
                if job.status in ALLOWED_TRANSITIONS["APPROVE"]:
                    total_pending += 1
                reasons = get_bulk_approval_eligibility_errors(job)
                if reasons:
                    skipped.append({"id": str(job.id), "title": job.title, "reason": " ".join(reasons)})
                    continue

                eligible_ids_snapshot.append(str(job.id))
                try:
                    updated = transition_job_status(job.id, "APPROVE", actor, notes=notes, notify=True)
                    approved.append(
                        {
                            "id": str(updated.id),
                            "title": updated.title,
                            "status": updated.status,
                            "organisation_name": updated.organisation.name,
                        }
                    )
                except ValidationError as exc:
                    skipped.append(
                        {
                            "id": str(job.id),
                            "title": job.title,
                            "reason": _extract_validation_message(exc),
                        }
                    )
                except Exception as exc:
                    failed.append({"id": str(job.id), "title": job.title, "reason": str(exc)})

        total_eligible = len(eligible_ids_snapshot)
    else:
        effective_search = clean_search if normalized_scope == "filtered_pending" else ""
        pending_ids = list(
            build_pending_jobs_queryset(
                search=effective_search, include_clarification=include_clarification
            ).values_list("id", flat=True)
        )
        total_pending = len(pending_ids)
        eligible_ids_snapshot = []

        for start in range(0, len(pending_ids), batch_size):
            batch_ids = pending_ids[start : start + batch_size]
            jobs_in_batch = list(
                Job.objects.select_related("organisation", "posted_by")
                .filter(id__in=batch_ids)
                .order_by("created_at", "id")
            )
            for job in jobs_in_batch:
                reasons = get_bulk_approval_eligibility_errors(job)
                if reasons:
                    skipped.append({"id": str(job.id), "title": job.title, "reason": " ".join(reasons)})
                    continue

                eligible_ids_snapshot.append(str(job.id))
                try:
                    updated = transition_job_status(job.id, "APPROVE", actor, notes=notes, notify=True)
                    approved.append(
                        {
                            "id": str(updated.id),
                            "title": updated.title,
                            "status": updated.status,
                            "organisation_name": updated.organisation.name,
                        }
                    )
                except ValidationError as exc:
                    skipped.append(
                        {
                            "id": str(job.id),
                            "title": job.title,
                            "reason": _extract_validation_message(exc),
                        }
                    )
                except Exception as exc:
                    failed.append({"id": str(job.id), "title": job.title, "reason": str(exc)})

        total_eligible = len(eligible_ids_snapshot)

    approved_count = len(approved)
    failed_count = len(failed)
    skipped_count = len(skipped)

    if total_pending == 0 and total_eligible == 0 and failed_count == 0 and skipped_count == 0:
        execution_result = "NO_PENDING_JOBS"
        message = "No pending jobs are available for approval."
    elif failed_count > 0 and approved_count > 0:
        execution_result = "PARTIAL_FAILURE"
        message = "Bulk approval completed with some failures."
    elif failed_count > 0 and approved_count == 0:
        execution_result = "FAILED"
        message = "Bulk approval failed for all eligible jobs."
    elif total_eligible == 0 and skipped_count > 0:
        execution_result = "NO_ELIGIBLE_JOBS"
        message = "No eligible pending jobs are available for approval."
    else:
        execution_result = "SUCCESS"
        message = "Bulk approval completed successfully."

    audit_log = log_audit_event(
        actor=actor,
        action="BULK_APPROVE",
        target_type="Job",
        target_id="bulk",
        ip_address=ip_address,
        metadata={
            "operation_type": "BULK_APPROVE",
            "scope": normalized_scope,
            "search": clean_search,
            "total_pending": total_pending,
            "eligible_count": total_eligible,
            "approved_count": approved_count,
            "failed_count": failed_count,
            "skipped_count": skipped_count,
            "approved_job_ids": [item["id"] for item in approved],
            "failed_job_ids": [item["id"] for item in failed],
            "skipped_job_ids": [item["id"] for item in skipped],
            "execution_result": execution_result,
            "timestamp": timezone.now().isoformat(),
        },
    )

    return {
        "message": message,
        "execution_result": execution_result,
        "scope": normalized_scope,
        "search": clean_search,
        "total_pending": total_pending,
        "total_eligible": total_eligible,
        "approved_count": approved_count,
        "failed_count": failed_count,
        "skipped_count": skipped_count,
        "approved": approved,
        "failed": failed,
        "skipped": skipped,
        "audit_log_id": str(audit_log.id),
    }
