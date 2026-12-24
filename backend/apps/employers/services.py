"""
Centralized Employer/Institution Verification & Bulk Approval Services.
Uses atomic per-record transactions with row locking and post-commit notifications.
"""

from __future__ import annotations

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import log_audit_event
from apps.notifications.tasks import send_employer_status_notification

from .models import EmployerOrganisation

BULK_APPROVE_BATCH_SIZE = 50


def _safe_notify_employer_status(org_id: str, new_status: str, notes: str) -> None:
    try:
        send_employer_status_notification.delay(org_id, new_status, notes)
    except Exception:
        # Never fail an atomic verification transition if async broker is unavailable.
        pass


def get_employer_bulk_approval_eligibility_errors(org: EmployerOrganisation) -> list[str]:
    """Return human-readable reasons why an institution is excluded from bulk approval."""
    errors: list[str] = []
    if org.verification_status != EmployerOrganisation.VerificationStatus.PENDING:
        if org.verification_status == EmployerOrganisation.VerificationStatus.VERIFIED:
            errors.append("Already verified.")
        elif org.verification_status == EmployerOrganisation.VerificationStatus.SUSPENDED:
            errors.append("Institution is suspended.")
        elif org.verification_status == EmployerOrganisation.VerificationStatus.NEEDS_INFO:
            errors.append("Needs more information.")
        elif org.verification_status == EmployerOrganisation.VerificationStatus.REJECTED:
            errors.append("Institution is rejected.")
        else:
            errors.append(f"Status '{org.verification_status}' is not eligible.")
        return errors

    if org.is_platform:
        errors.append("Internal platform organisation.")
    if not (org.name or "").strip():
        errors.append("Institution name is missing.")
    if not (org.official_email or "").strip():
        errors.append("Official email is missing.")
    return errors


def build_employers_queryset(search: str = "", pending_only: bool = False):
    qs = EmployerOrganisation.objects.all()
    if pending_only:
        qs = qs.filter(verification_status=EmployerOrganisation.VerificationStatus.PENDING)
    term = (search or "").strip()
    if term:
        qs = qs.filter(
            Q(name__icontains=term)
            | Q(official_email__icontains=term)
            | Q(city__icontains=term)
            | Q(state__icontains=term)
            | Q(contact_person__icontains=term)
        )
    return qs.order_by("created_at", "id")


def get_bulk_approve_employers_preview(search: str = "") -> dict:
    """Compute exact server-side institution counts across all pages."""
    clean_search = (search or "").strip()
    qs = build_employers_queryset(search=clean_search, pending_only=False)
    total_institutions = 0
    total_pending = 0
    eligible_count = 0
    excluded_reasons: dict[str, int] = {}

    for org in qs.iterator(chunk_size=200):
        total_institutions += 1
        if org.verification_status == EmployerOrganisation.VerificationStatus.PENDING:
            total_pending += 1
        reasons = get_employer_bulk_approval_eligibility_errors(org)
        if reasons:
            for reason in reasons:
                excluded_reasons[reason] = excluded_reasons.get(reason, 0) + 1
        else:
            eligible_count += 1

    return {
        "scope": "filtered_pending" if clean_search else "all_pending",
        "search": clean_search,
        "total_institutions": total_institutions,
        "total_pending": total_pending,
        "eligible_count": eligible_count,
        "excluded_count": total_institutions - eligible_count,
        "excluded_reasons": [
            {"reason": reason, "count": count}
            for reason, count in sorted(excluded_reasons.items(), key=lambda kv: (-kv[1], kv[0]))
        ],
    }


def moderate_employer_organisation(
    org_id,
    new_status: str,
    actor,
    notes: str = "",
    notify: bool = True,
    require_pending: bool = False,
) -> EmployerOrganisation:
    """Concurrency-safe institution verification transition shared by individual and bulk actions."""
    valid = {c[0] for c in EmployerOrganisation.VerificationStatus.choices}
    if new_status not in valid:
        raise ValidationError({"detail": "Invalid verification_status."})

    with transaction.atomic():
        org = EmployerOrganisation.objects.select_for_update().get(pk=org_id)
        old_status = org.verification_status

        if require_pending and old_status != EmployerOrganisation.VerificationStatus.PENDING:
            if old_status == EmployerOrganisation.VerificationStatus.VERIFIED:
                raise ValidationError({"detail": "Already approved – no action required."})
            if old_status == EmployerOrganisation.VerificationStatus.SUSPENDED:
                raise ValidationError({"detail": "Suspended institutions cannot be bulk approved."})
            raise ValidationError(
                {"detail": f"Cannot bulk approve institution with status '{old_status}'."}
            )

        if new_status == EmployerOrganisation.VerificationStatus.VERIFIED:
            if old_status == EmployerOrganisation.VerificationStatus.VERIFIED:
                raise ValidationError({"detail": "Already approved – no action required."})
            if old_status == EmployerOrganisation.VerificationStatus.SUSPENDED:
                raise ValidationError(
                    {"detail": "Suspended institutions cannot be approved directly."}
                )

        if new_status == EmployerOrganisation.VerificationStatus.SUSPENDED:
            if old_status == EmployerOrganisation.VerificationStatus.SUSPENDED:
                raise ValidationError({"detail": "This institution is already suspended."})

        org.verification_status = new_status
        org.verification_notes = notes
        if new_status == EmployerOrganisation.VerificationStatus.VERIFIED:
            org.verified_at = timezone.now()
            org.verified_by = actor
        org.save()

        log_audit_event(
            actor=actor,
            action=f"EMPLOYER_{new_status}",
            target_type="EmployerOrganisation",
            target_id=str(org.id),
            metadata={"from_status": old_status, "to_status": new_status, "notes": notes},
        )

    if notify:
        _safe_notify_employer_status(str(org.id), new_status, notes)

    return org


def _extract_validation_message(exc: ValidationError) -> str:
    detail = getattr(exc, "detail", exc)
    if isinstance(detail, dict) and "detail" in detail:
        raw = detail["detail"]
        return " ".join(str(x) for x in raw) if isinstance(raw, list) else str(raw)
    if isinstance(detail, list):
        return " ".join(str(x) for x in detail)
    return str(detail)


def bulk_approve_employers(
    *,
    actor,
    scope: str = "all_pending",
    employer_ids: list | None = None,
    search: str = "",
    notes: str = "",
    batch_size: int = BULK_APPROVE_BATCH_SIZE,
    ip_address: str | None = None,
) -> dict:
    """
    Safely bulk-approve eligible PENDING institutions across all pages in controlled batches.
    Reuses `moderate_employer_organisation(..., require_pending=True)` for each record.
    """
    normalized_scope = (scope or "all_pending").strip().lower()
    if normalized_scope not in ("all_pending", "filtered_pending", "selected"):
        raise ValidationError({"scope": "Invalid scope. Use 'all_pending', 'filtered_pending', or 'selected'."})

    clean_search = (search or "").strip()
    approved: list[dict] = []
    skipped: list[dict] = []
    failed: list[dict] = []
    eligible_ids_snapshot: list[str] = []

    if normalized_scope == "selected":
        unique_ids: list[str] = []
        seen: set[str] = set()
        for raw_id in (employer_ids or []):
            sid = str(raw_id).strip()
            if sid and sid not in seen:
                seen.add(sid)
                unique_ids.append(sid)

        if not unique_ids:
            raise ValidationError({"employer_ids": "Provide at least one institution ID for selected scope."})

        total_pending = 0
        for start in range(0, len(unique_ids), batch_size):
            batch_ids = unique_ids[start : start + batch_size]
            orgs_by_id = {str(o.id): o for o in EmployerOrganisation.objects.filter(id__in=batch_ids)}
            for sid in batch_ids:
                org = orgs_by_id.get(sid)
                if not org:
                    skipped.append({"id": sid, "name": "", "reason": "Institution not found."})
                    continue
                if org.verification_status == EmployerOrganisation.VerificationStatus.PENDING:
                    total_pending += 1
                reasons = get_employer_bulk_approval_eligibility_errors(org)
                if reasons:
                    skipped.append({"id": str(org.id), "name": org.name, "reason": " ".join(reasons)})
                    continue

                eligible_ids_snapshot.append(str(org.id))
                try:
                    updated = moderate_employer_organisation(
                        org.id,
                        EmployerOrganisation.VerificationStatus.VERIFIED,
                        actor,
                        notes=notes,
                        notify=True,
                        require_pending=True,
                    )
                    approved.append({"id": str(updated.id), "name": updated.name, "status": updated.verification_status})
                except ValidationError as exc:
                    skipped.append({"id": str(org.id), "name": org.name, "reason": _extract_validation_message(exc)})
                except Exception as exc:
                    failed.append({"id": str(org.id), "name": org.name, "reason": str(exc)})
    else:
        effective_search = clean_search if normalized_scope == "filtered_pending" else ""
        pending_ids = list(
            build_employers_queryset(search=effective_search, pending_only=True).values_list("id", flat=True)
        )
        total_pending = len(pending_ids)

        for start in range(0, len(pending_ids), batch_size):
            batch_ids = pending_ids[start : start + batch_size]
            orgs = list(EmployerOrganisation.objects.filter(id__in=batch_ids).order_by("created_at", "id"))
            for org in orgs:
                reasons = get_employer_bulk_approval_eligibility_errors(org)
                if reasons:
                    skipped.append({"id": str(org.id), "name": org.name, "reason": " ".join(reasons)})
                    continue

                eligible_ids_snapshot.append(str(org.id))
                try:
                    updated = moderate_employer_organisation(
                        org.id,
                        EmployerOrganisation.VerificationStatus.VERIFIED,
                        actor,
                        notes=notes,
                        notify=True,
                        require_pending=True,
                    )
                    approved.append({"id": str(updated.id), "name": updated.name, "status": updated.verification_status})
                except ValidationError as exc:
                    skipped.append({"id": str(org.id), "name": org.name, "reason": _extract_validation_message(exc)})
                except Exception as exc:
                    failed.append({"id": str(org.id), "name": org.name, "reason": str(exc)})

    total_eligible = len(eligible_ids_snapshot)
    approved_count = len(approved)
    failed_count = len(failed)
    skipped_count = len(skipped)

    if total_pending == 0 and total_eligible == 0 and failed_count == 0 and skipped_count == 0:
        execution_result = "NO_PENDING_INSTITUTIONS"
        message = "No pending institutions are available for approval."
    elif failed_count > 0 and approved_count > 0:
        execution_result = "PARTIAL_FAILURE"
        message = "Bulk approval completed with some failures."
    elif failed_count > 0 and approved_count == 0:
        execution_result = "FAILED"
        message = "Bulk approval failed for all eligible institutions."
    elif total_eligible == 0 and skipped_count > 0:
        execution_result = "NO_ELIGIBLE_INSTITUTIONS"
        message = "No eligible pending institutions are available for approval."
    else:
        execution_result = "SUCCESS"
        message = "Bulk approval completed successfully."

    audit_log = log_audit_event(
        actor=actor,
        action="BULK_APPROVE_INSTITUTIONS",
        target_type="EmployerOrganisation",
        target_id="bulk",
        ip_address=ip_address,
        metadata={
            "operation_type": "BULK_APPROVE_INSTITUTIONS",
            "scope": normalized_scope,
            "search": clean_search,
            "total_pending": total_pending,
            "eligible_count": total_eligible,
            "approved_count": approved_count,
            "failed_count": failed_count,
            "skipped_count": skipped_count,
            "approved_employer_ids": [item["id"] for item in approved],
            "failed_employer_ids": [item["id"] for item in failed],
            "skipped_employer_ids": [item["id"] for item in skipped],
            "execution_result": execution_result,
            "timestamp": timezone.now().isoformat(),
        },
    )

    return {
        "success": execution_result in ("SUCCESS", "NO_PENDING_INSTITUTIONS", "NO_ELIGIBLE_INSTITUTIONS"),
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
        "results": [
            {"institution_id": item["id"], "name": item["name"], "status": item["status"], "result": "approved"}
            for item in approved
        ]
        + [
            {
                "institution_id": item["id"],
                "name": item["name"],
                "status": "SKIPPED",
                "result": "already_approved" if "already" in item.get("reason", "").lower() else "skipped",
                "reason": item.get("reason", ""),
            }
            for item in skipped
        ]
        + [
            {
                "institution_id": item["id"],
                "name": item["name"],
                "status": "PENDING",
                "result": "failed",
                "reason": item.get("reason", ""),
            }
            for item in failed
        ],
        "audit_log_id": str(audit_log.id),
    }
