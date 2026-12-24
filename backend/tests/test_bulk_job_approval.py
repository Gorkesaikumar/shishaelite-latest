from datetime import timedelta
from unittest.mock import patch

import pytest
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.audit.models import AuditLog
from apps.employers.models import EmployerOrganisation, EmployerUser
from apps.jobs.models import Job
from apps.jobs import services as job_services


@pytest.fixture
def super_admin(db):
    return User.objects.create_user(
        email="bulk_superadmin@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Bulk Super Admin",
        role="SUPER_ADMIN",
    )


@pytest.fixture
def admin_user(db):
    return User.objects.create_user(
        email="bulk_admin@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Bulk Admin",
        role="ADMIN",
    )


@pytest.fixture
def moderator_user(db):
    return User.objects.create_user(
        email="bulk_mod@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Bulk Moderator",
        role="MODERATOR",
    )


@pytest.fixture
def candidate_user(db):
    return User.objects.create_user(
        email="bulk_cand@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Bulk Candidate",
        role="CANDIDATE",
    )


@pytest.fixture
def verified_org_and_recruiter(db):
    org = EmployerOrganisation.objects.create(
        name="Sunrise Public School",
        organisation_type="K-12 School",
        official_email="hr@sunrise.test",
        contact_person="Principal Sunrise",
        contact_mobile="9876543210",
        address="Hyderabad",
        city="Hyderabad",
        state="Telangana",
        verification_status=EmployerOrganisation.VerificationStatus.VERIFIED,
    )
    user = User.objects.create_user(
        email="recruiter@sunrise.test",
        password="StrongPassword123!",
        full_name="Sunrise Recruiter",
        role="EMPLOYER_OWNER",
    )
    EmployerUser.objects.create(organisation=org, user=user, member_role="OWNER", is_active=True)
    return org, user


@pytest.fixture
def suspended_org(db):
    return EmployerOrganisation.objects.create(
        name="Suspended Test School",
        organisation_type="School",
        official_email="bad@suspended.test",
        contact_person="Suspended Contact",
        contact_mobile="9000000001",
        address="Pune",
        city="Pune",
        state="Maharashtra",
        verification_status=EmployerOrganisation.VerificationStatus.SUSPENDED,
    )


def _create_job(org, posted_by=None, **overrides):
    defaults = {
        "organisation": org,
        "posted_by": posted_by,
        "title": "Mathematics Teacher",
        "track": "TEACHING",
        "category_name": "TGT",
        "city": "Hyderabad",
        "state": "Telangana",
        "description": "Teach mathematics.",
        "status": Job.Status.PENDING_REVIEW,
        "closing_date": timezone.localdate() + timedelta(days=30),
    }
    defaults.update(overrides)
    return Job.objects.create(**defaults)


@pytest.mark.django_db
def test_bulk_approve_across_pagination_and_exclusions(
    super_admin, verified_org_and_recruiter, suspended_org
):
    org, recruiter = verified_org_and_recruiter

    # 25 eligible pending jobs (exceeds default page_size=20)
    eligible_jobs = [
        _create_job(org, recruiter, title=f"Eligible Job {i}") for i in range(25)
    ]
    # Excluded pending jobs
    expired_pending = _create_job(
        org,
        recruiter,
        title="Expired Pending Job",
        closing_date=timezone.localdate() - timedelta(days=1),
    )
    suspended_pending = _create_job(
        suspended_org,
        None,
        title="Suspended Org Pending Job",
    )
    # Non-pending jobs that must never be touched
    already_approved = _create_job(org, recruiter, title="Already Approved", status=Job.Status.APPROVED)
    already_active = _create_job(org, recruiter, title="Already Published", status=Job.Status.ACTIVE)
    rejected_job = _create_job(org, recruiter, title="Rejected Job", status=Job.Status.REJECTED)
    expired_job = _create_job(org, recruiter, title="Expired Status Job", status=Job.Status.EXPIRED)

    client = APIClient()
    client.force_authenticate(user=super_admin)

    # 1. Preview returns accurate counts across all pages
    preview = client.get("/api/v1/jobs/admin-moderation/bulk-approve-preview/")
    assert preview.status_code == 200
    assert preview.data["total_pending"] == 27
    assert preview.data["eligible_count"] == 25
    assert preview.data["excluded_count"] == 2
    assert len(preview.data["excluded_reasons"]) == 2

    # 2. Execute bulk approve with notification spy
    with patch("apps.jobs.services.send_job_moderation_notification.delay") as mock_notify:
        res = client.post(
            "/api/v1/jobs/admin-moderation/bulk-approve/",
            {"scope": "all_pending", "job_ids": []},
            format="json",
        )
    assert res.status_code == 200
    assert res.data["execution_result"] == "SUCCESS"
    assert res.data["total_pending"] == 27
    assert res.data["total_eligible"] == 25
    assert res.data["approved_count"] == 25
    assert res.data["failed_count"] == 0
    assert res.data["skipped_count"] == 2
    assert mock_notify.call_count == 25

    # All 25 eligible jobs are APPROVED (NOT ACTIVE/published) with metadata recorded
    for job in eligible_jobs:
        job.refresh_from_db()
        assert job.status == Job.Status.APPROVED
        assert job.approved_by == super_admin
        assert job.approved_at is not None
        assert job.moderated_by == super_admin
        assert AuditLog.objects.filter(action="JOB_APPROVE", target_id=str(job.id)).count() == 1

    # Excluded & non-pending jobs remain untouched
    for untouched, expected_status in [
        (expired_pending, Job.Status.PENDING_REVIEW),
        (suspended_pending, Job.Status.PENDING_REVIEW),
        (already_approved, Job.Status.APPROVED),
        (already_active, Job.Status.ACTIVE),
        (rejected_job, Job.Status.REJECTED),
        (expired_job, Job.Status.EXPIRED),
    ]:
        untouched.refresh_from_db()
        assert untouched.status == expected_status

    # Bulk audit log created with required metadata
    bulk_log = AuditLog.objects.get(id=res.data["audit_log_id"])
    assert bulk_log.action == "BULK_APPROVE"
    assert bulk_log.actor == super_admin
    assert bulk_log.metadata["operation_type"] == "BULK_APPROVE"
    assert bulk_log.metadata["eligible_count"] == 25
    assert bulk_log.metadata["approved_count"] == 25
    assert bulk_log.metadata["skipped_count"] == 2
    assert bulk_log.metadata["failed_count"] == 0
    assert len(bulk_log.metadata["approved_job_ids"]) == 25

    # 3. Re-running bulk approve is idempotent and sends no duplicate notifications
    with patch("apps.jobs.services.send_job_moderation_notification.delay") as mock_notify_2:
        res2 = client.post(
            "/api/admin/jobs/bulk-approve/",
            {"scope": "all_pending", "job_ids": []},
            format="json",
        )
    assert res2.status_code == 200
    assert res2.data["approved_count"] == 0
    assert res2.data["execution_result"] == "NO_ELIGIBLE_JOBS"
    assert mock_notify_2.call_count == 0


@pytest.mark.django_db
def test_bulk_approve_permissions(
    super_admin, admin_user, moderator_user, candidate_user, verified_org_and_recruiter
):
    org, recruiter = verified_org_and_recruiter
    _create_job(org, recruiter, title="Permission Test Job")

    anon = APIClient()
    assert anon.post("/api/v1/jobs/admin-moderation/bulk-approve/", {"scope": "all_pending"}).status_code == 401

    for forbidden_user in (moderator_user, candidate_user, recruiter):
        c = APIClient()
        c.force_authenticate(user=forbidden_user)
        assert c.get("/api/v1/jobs/admin-moderation/bulk-approve-preview/").status_code == 403
        assert c.post("/api/v1/jobs/admin-moderation/bulk-approve/", {"scope": "all_pending"}, format="json").status_code == 403
        assert c.post("/api/admin/jobs/bulk-approve/", {"scope": "all_pending"}, format="json").status_code == 403

    # ADMIN role has settings.manage and is allowed
    adm_client = APIClient()
    adm_client.force_authenticate(user=admin_user)
    r = adm_client.post("/api/v1/jobs/admin-moderation/bulk-approve/", {"scope": "all_pending"}, format="json")
    assert r.status_code == 200
    assert r.data["approved_count"] == 1


@pytest.mark.django_db
def test_bulk_approve_partial_failure_and_retry(super_admin, verified_org_and_recruiter):
    org, recruiter = verified_org_and_recruiter
    job_ok = _create_job(org, recruiter, title="Good Job")
    job_fail = _create_job(org, recruiter, title="Flaky Job")

    real_transition = job_services.transition_job_status

    def flaky_transition(job_id, action, actor, notes="", notify=True, closing_date=None):
        if str(job_id) == str(job_fail.id):
            raise RuntimeError("Transient database error")
        return real_transition(job_id, action, actor, notes=notes, notify=notify, closing_date=closing_date)

    client = APIClient()
    client.force_authenticate(user=super_admin)

    with patch("apps.jobs.services.transition_job_status", side_effect=flaky_transition):
        res = client.post(
            "/api/v1/jobs/admin-moderation/bulk-approve/",
            {"scope": "all_pending"},
            format="json",
        )

    assert res.status_code == 207
    assert res.data["execution_result"] == "PARTIAL_FAILURE"
    assert res.data["approved_count"] == 1
    assert res.data["failed_count"] == 1
    assert res.data["failed"][0]["id"] == str(job_fail.id)
    assert "Transient database error" in res.data["failed"][0]["reason"]

    job_ok.refresh_from_db()
    job_fail.refresh_from_db()
    assert job_ok.status == Job.Status.APPROVED
    assert job_fail.status == Job.Status.PENDING_REVIEW

    # Retry only the failed job -> approves it without touching job_ok
    retry_res = client.post(
        "/api/v1/jobs/admin-moderation/bulk-approve/",
        {"scope": "selected", "job_ids": [str(job_fail.id)]},
        format="json",
    )
    assert retry_res.status_code == 200
    assert retry_res.data["approved_count"] == 1
    assert retry_res.data["failed_count"] == 0
    job_fail.refresh_from_db()
    assert job_fail.status == Job.Status.APPROVED


@pytest.mark.django_db
def test_bulk_approve_handles_concurrent_status_change(super_admin, verified_org_and_recruiter):
    org, recruiter = verified_org_and_recruiter
    job = _create_job(org, recruiter, title="Race Condition Job")
    real_transition = job_services.transition_job_status

    def concurrent_approve(job_id, action, actor, notes="", notify=True, closing_date=None):
        # Simulate another admin approving right before lock acquisition
        Job.objects.filter(pk=job_id).update(status=Job.Status.APPROVED)
        return real_transition(job_id, action, actor, notes=notes, notify=notify, closing_date=closing_date)

    client = APIClient()
    client.force_authenticate(user=super_admin)

    with patch("apps.jobs.services.send_job_moderation_notification.delay") as mock_notify, patch(
        "apps.jobs.services.transition_job_status", side_effect=concurrent_approve
    ):
        res = client.post(
            "/api/v1/jobs/admin-moderation/bulk-approve/",
            {"scope": "all_pending"},
            format="json",
        )

    assert res.status_code == 200
    assert res.data["approved_count"] == 0
    assert res.data["skipped_count"] == 1
    assert "already been approved" in res.data["skipped"][0]["reason"].lower()
    assert mock_notify.call_count == 0


@pytest.mark.django_db
def test_bulk_approve_filtered_scope_and_no_pending(super_admin, verified_org_and_recruiter):
    org, recruiter = verified_org_and_recruiter
    client = APIClient()
    client.force_authenticate(user=super_admin)

    # Empty queue
    empty_res = client.post(
        "/api/v1/jobs/admin-moderation/bulk-approve/",
        {"scope": "all_pending"},
        format="json",
    )
    assert empty_res.status_code == 200
    assert empty_res.data["execution_result"] == "NO_PENDING_JOBS"
    assert "no pending jobs" in empty_res.data["message"].lower()

    # Filtered scope only approves matching jobs
    match_job = _create_job(org, recruiter, title="Music Teacher")
    other_job = _create_job(org, recruiter, title="School Accountant")

    preview = client.get("/api/v1/jobs/admin-moderation/bulk-approve-preview/?search=Music")
    assert preview.status_code == 200
    assert preview.data["scope"] == "filtered_pending"
    assert preview.data["total_pending"] == 1
    assert preview.data["eligible_count"] == 1

    res = client.post(
        "/api/v1/jobs/admin-moderation/bulk-approve/",
        {"scope": "filtered_pending", "search": "Music"},
        format="json",
    )
    assert res.status_code == 200
    assert res.data["approved_count"] == 1

    match_job.refresh_from_db()
    other_job.refresh_from_db()
    assert match_job.status == Job.Status.APPROVED
    assert other_job.status == Job.Status.PENDING_REVIEW
