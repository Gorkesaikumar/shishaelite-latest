from unittest.mock import patch

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.audit.models import AuditLog
from apps.employers.models import EmployerOrganisation
from apps.employers import services as employer_services


@pytest.fixture
def super_admin(db):
    return User.objects.create_user(
        email="emp_superadmin@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Employer Super Admin",
        role="SUPER_ADMIN",
    )


@pytest.fixture
def admin_user(db):
    return User.objects.create_user(
        email="emp_admin@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Employer Admin",
        role="ADMIN",
    )


@pytest.fixture
def moderator_user(db):
    return User.objects.create_user(
        email="emp_mod@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Employer Moderator",
        role="MODERATOR",
    )


@pytest.fixture
def candidate_user(db):
    return User.objects.create_user(
        email="emp_cand@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Employer Candidate",
        role="CANDIDATE",
    )


def _create_org(name, **overrides):
    defaults = {
        "name": name,
        "organisation_type": "K-12 School",
        "official_email": f"{name.lower().replace(' ', '_')}@school.test",
        "contact_person": "Principal",
        "contact_mobile": "9876543210",
        "address": "Main Road",
        "city": "Hyderabad",
        "state": "Telangana",
        "verification_status": EmployerOrganisation.VerificationStatus.PENDING,
    }
    defaults.update(overrides)
    return EmployerOrganisation.objects.create(**defaults)


@pytest.mark.django_db
def test_bulk_approve_employers_across_pagination_and_exclusions(super_admin):
    # 25 eligible pending institutions (exceeds default page_size=20)
    pending_orgs = [_create_org(f"Pending School {i}") for i in range(25)]
    verified_org = _create_org(
        "Already Verified School",
        verification_status=EmployerOrganisation.VerificationStatus.VERIFIED,
    )
    suspended_org = _create_org(
        "Suspended School",
        verification_status=EmployerOrganisation.VerificationStatus.SUSPENDED,
    )
    needs_info_org = _create_org(
        "Needs Info School",
        verification_status=EmployerOrganisation.VerificationStatus.NEEDS_INFO,
    )
    rejected_org = _create_org(
        "Rejected School",
        verification_status=EmployerOrganisation.VerificationStatus.REJECTED,
    )
    platform_org = _create_org(
        "ShikshaElite Platform",
        is_platform=True,
        verification_status=EmployerOrganisation.VerificationStatus.PENDING,
    )

    client = APIClient()
    client.force_authenticate(user=super_admin)

    preview = client.get("/api/v1/employers/admin-list/bulk-approve-preview/")
    assert preview.status_code == 200
    assert preview.data["total_institutions"] == 30
    assert preview.data["total_pending"] == 26
    assert preview.data["eligible_count"] == 25
    assert preview.data["excluded_count"] == 5

    with patch("apps.employers.services.send_employer_status_notification.delay") as mock_notify:
        res = client.post(
            "/api/v1/employers/admin-list/bulk-approve/",
            {"scope": "all_pending", "employer_ids": []},
            format="json",
        )
    assert res.status_code == 200
    assert res.data["execution_result"] == "SUCCESS"
    assert res.data["approved_count"] == 25
    assert res.data["failed_count"] == 0
    assert res.data["skipped_count"] == 1  # platform_org in pending query
    assert mock_notify.call_count == 25

    for org in pending_orgs:
        org.refresh_from_db()
        assert org.verification_status == EmployerOrganisation.VerificationStatus.VERIFIED
        assert org.verified_by == super_admin
        assert org.verified_at is not None
        assert AuditLog.objects.filter(action="EMPLOYER_VERIFIED", target_id=str(org.id)).count() == 1

    for untouched, expected in [
        (verified_org, EmployerOrganisation.VerificationStatus.VERIFIED),
        (suspended_org, EmployerOrganisation.VerificationStatus.SUSPENDED),
        (needs_info_org, EmployerOrganisation.VerificationStatus.NEEDS_INFO),
        (rejected_org, EmployerOrganisation.VerificationStatus.REJECTED),
        (platform_org, EmployerOrganisation.VerificationStatus.PENDING),
    ]:
        untouched.refresh_from_db()
        assert untouched.verification_status == expected

    bulk_log = AuditLog.objects.get(id=res.data["audit_log_id"])
    assert bulk_log.action == "BULK_APPROVE_INSTITUTIONS"
    assert bulk_log.actor == super_admin
    assert bulk_log.metadata["approved_count"] == 25
    assert bulk_log.metadata["skipped_count"] == 1
    assert bulk_log.metadata["failed_count"] == 0

    # Re-running is idempotent and sends no duplicate notifications
    with patch("apps.employers.services.send_employer_status_notification.delay") as mock_notify_2:
        res2 = client.post(
            "/api/admin/employers/bulk-approve/",
            {"scope": "all_pending", "employer_ids": []},
            format="json",
        )
    assert res2.status_code == 200
    assert res2.data["approved_count"] == 0
    assert res2.data["execution_result"] == "NO_ELIGIBLE_INSTITUTIONS"
    assert mock_notify_2.call_count == 0


@pytest.mark.django_db
def test_bulk_approve_employers_permissions_and_individual_actions(
    super_admin, admin_user, moderator_user, candidate_user
):
    org = _create_org("Perm School")

    anon = APIClient()
    assert anon.post("/api/v1/employers/admin-list/bulk-approve/", {"scope": "all_pending"}).status_code == 401

    for user in (moderator_user, candidate_user):
        c = APIClient()
        c.force_authenticate(user=user)
        assert c.get("/api/v1/employers/admin-list/bulk-approve-preview/").status_code == 403
        assert c.post("/api/v1/employers/admin-list/bulk-approve/", {"scope": "all_pending"}, format="json").status_code == 403
        assert c.post("/api/admin/employers/bulk-approve/", {"scope": "all_pending"}, format="json").status_code == 403

    adm = APIClient()
    adm.force_authenticate(user=admin_user)
    r = adm.post("/api/v1/employers/admin-list/bulk-approve/", {"scope": "all_pending"}, format="json")
    assert r.status_code == 200
    assert r.data["approved_count"] == 1

    # Individual duplicate approve rejected cleanly (no duplicate notification)
    with patch("apps.employers.services.send_employer_status_notification.delay") as mock_dup_notify:
        dup_approve = adm.post(
            f"/api/v1/employers/admin-list/{org.id}/moderate/",
            {"verification_status": "VERIFIED"},
            format="json",
        )
    assert dup_approve.status_code == 400
    assert "already approved" in str(dup_approve.data).lower()
    assert mock_dup_notify.call_count == 0

    # Individual suspend & direct re-approve of suspended rejected
    susp = adm.post(
        f"/api/v1/employers/admin-list/{org.id}/moderate/",
        {"verification_status": "SUSPENDED"},
        format="json",
    )
    assert susp.status_code == 200
    assert susp.data["verification_status"] == "SUSPENDED"

    susp_approve = adm.post(
        f"/api/v1/employers/admin-list/{org.id}/moderate/",
        {"verification_status": "VERIFIED"},
        format="json",
    )
    assert susp_approve.status_code == 400
    assert "suspended" in str(susp_approve.data).lower()


@pytest.mark.django_db
def test_bulk_approve_employers_partial_failure_and_concurrent_suspend(super_admin):
    org_ok = _create_org("Good School")
    org_fail = _create_org("Flaky School")
    org_race = _create_org("Race School")

    real_mod = employer_services.moderate_employer_organisation

    def patched_mod(org_id, new_status, actor, notes="", notify=True, require_pending=False):
        if str(org_id) == str(org_fail.id):
            raise RuntimeError("Transient verification error")
        if str(org_id) == str(org_race.id):
            EmployerOrganisation.objects.filter(pk=org_id).update(
                verification_status=EmployerOrganisation.VerificationStatus.SUSPENDED
            )
        return real_mod(org_id, new_status, actor, notes=notes, notify=notify, require_pending=require_pending)

    client = APIClient()
    client.force_authenticate(user=super_admin)

    with patch("apps.employers.services.send_employer_status_notification.delay") as mock_notify, patch(
        "apps.employers.services.moderate_employer_organisation", side_effect=patched_mod
    ):
        res = client.post(
            "/api/v1/employers/admin-list/bulk-approve/",
            {"scope": "all_pending"},
            format="json",
        )

    assert res.status_code == 207
    assert res.data["success"] is False
    assert res.data["execution_result"] == "PARTIAL_FAILURE"
    assert res.data["approved_count"] == 1
    assert res.data["failed_count"] == 1
    assert res.data["skipped_count"] == 1
    assert len(res.data["results"]) == 3
    assert mock_notify.call_count == 1  # Only org_ok notified

    org_ok.refresh_from_db()
    org_fail.refresh_from_db()
    org_race.refresh_from_db()
    assert org_ok.verification_status == EmployerOrganisation.VerificationStatus.VERIFIED
    assert org_fail.verification_status == EmployerOrganisation.VerificationStatus.PENDING
    assert org_race.verification_status == EmployerOrganisation.VerificationStatus.SUSPENDED

    # Retry only the failed institution
    retry_res = client.post(
        "/api/v1/employers/admin-list/bulk-approve/",
        {"scope": "selected", "employer_ids": [str(org_fail.id)]},
        format="json",
    )
    assert retry_res.status_code == 200
    assert retry_res.data["approved_count"] == 1
    org_fail.refresh_from_db()
    assert org_fail.verification_status == EmployerOrganisation.VerificationStatus.VERIFIED
