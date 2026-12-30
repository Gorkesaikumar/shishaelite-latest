import uuid
import pytest
from django.core.files.base import ContentFile
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.applications.models import JobApplication
from apps.audit.models import AuditLog
from apps.candidates.models import CandidateDocument, CandidateProfile
from apps.employers.models import EmployerOrganisation
from apps.jobs.models import Job


@pytest.mark.django_db
class TestAdminCandidateDeletion:
    def _create_user(self, email: str, role: str, *, is_superuser=False, is_staff=False, full_name="Test User"):
        return User.objects.create_user(
            email=email,
            password="StrongPassword123!",
            full_name=full_name,
            role=role,
            is_superuser=is_superuser,
            is_staff=is_staff,
            is_email_verified=True,
        )

    def _create_candidate(self, email: str, full_name: str, code: str | None = None, with_missing_file: bool = False):
        user = self._create_user(email, User.Role.CANDIDATE, full_name=full_name)
        profile = CandidateProfile.objects.create(
            user=user,
            candidate_code=code,
            candidate_category="FRESHER",
        )
        if with_missing_file:
            doc = CandidateDocument.objects.create(
                candidate=profile,
                doc_type=CandidateDocument.DocType.RESUME,
                title="Missing Resume",
                file=ContentFile(b"%PDF-1.4\n%fake", name="missing_resume.pdf"),
                original_filename="missing_resume.pdf",
                file_size=13,
                is_primary_resume=True,
            )
            # Simulate an already-missing file on disk so deletion must not crash.
            try:
                doc.file.storage.delete(doc.file.name)
            except Exception:
                pass
        return user, profile

    def _create_org_and_job(self, employer_user: User):
        org = EmployerOrganisation.objects.create(
            name="Demo School",
            organisation_type="K-12 School",
            official_email="school@example.com",
            contact_person="Principal Demo",
            contact_mobile="9876543210",
            address="123 Main Road",
            city="Hyderabad",
            state="Telangana",
            verification_status="VERIFIED",
        )
        job = Job.objects.create(
            organisation=org,
            posted_by=employer_user,
            title="PGT Physics Teacher",
            slug=f"pgt-physics-{uuid.uuid4().hex[:6]}",
            track="TEACHING",
            category_name="PGT",
            subject_or_department="Physics",
            city="Hyderabad",
            state="Telangana",
            status=Job.Status.ACTIVE,
        )
        return org, job

    def test_permissions_block_unauthorized_and_non_managing_roles(self):
        client = APIClient()
        _, profile = self._create_candidate("cand.perm@example.com", "Perm Candidate", "SE-2027-90001")

        # Unauthenticated
        assert client.delete(f"/api/admin/talent-network/candidates/{profile.id}/").status_code == 401
        assert client.post("/api/admin/talent-network/candidates/delete-all/", {"confirmText": "DELETE ALL"}, format="json").status_code == 401

        # Candidate, Employer, Moderator, Recruiter must all be denied
        for idx, role in enumerate([
            User.Role.CANDIDATE,
            User.Role.EMPLOYER_OWNER,
            User.Role.MODERATOR,
            User.Role.RECRUITER,
        ]):
            actor = self._create_user(f"deny.{idx}@example.com", role)
            client.force_authenticate(user=actor)
            assert client.delete(f"/api/admin/talent-network/candidates/{profile.id}/").status_code == 403
            assert client.post("/api/admin/talent-network/candidates/delete-all/", {"confirmText": "DELETE ALL"}, format="json").status_code == 403
            assert client.delete("/api/admin/talent-network/candidates/", {"confirmText": "DELETE ALL"}, format="json").status_code == 403

        assert CandidateProfile.objects.filter(id=profile.id).exists()

    def test_single_delete_404_and_atomic_cascade_with_audit_log(self):
        admin = self._create_user("admin.single@example.com", User.Role.SUPER_ADMIN, is_superuser=True, is_staff=True)
        employer = self._create_user("emp.single@example.com", User.Role.EMPLOYER_OWNER)
        _, job = self._create_org_and_job(employer)
        cand_user, profile = self._create_candidate(
            "cand.del@example.com",
            "Gorke Saikumar",
            "SE-2027-00002",
            with_missing_file=True,
        )
        JobApplication.objects.create(job=job, candidate=profile)

        client = APIClient()
        client.force_authenticate(user=admin)

        # Non-existent ID returns 404
        assert client.delete(f"/api/admin/talent-network/candidates/{uuid.uuid4()}/").status_code == 404

        # Enforce CSRF checks (like a real browser JWT request without a CSRF cookie)
        csrf_client = APIClient(enforce_csrf_checks=True)
        csrf_client.force_authenticate(user=admin)
        res = csrf_client.delete(f"/api/admin/talent-network/candidates/{profile.id}/")
        assert res.status_code == 200
        assert res.data["deleted"] is True
        assert res.data["id"] == str(profile.id)

        assert not CandidateProfile.objects.filter(id=profile.id).exists()
        assert not User.objects.filter(id=cand_user.id).exists()
        assert not JobApplication.objects.filter(candidate_id=profile.id).exists()
        assert Job.objects.filter(id=job.id).exists()
        assert User.objects.filter(id=employer.id).exists()

        log = AuditLog.objects.filter(action="CANDIDATE_DELETED", target_id=str(profile.id)).first()
        assert log is not None
        assert log.actor_id == admin.id
        assert log.metadata["candidate_code"] == "SE-2027-00002"

    def test_delete_all_requires_confirmation_and_preserves_admins_employers_jobs(self):
        super_admin = self._create_user("superadmin@example.com", User.Role.SUPER_ADMIN, is_superuser=True, is_staff=True)
        admin = self._create_user("admin@example.com", User.Role.ADMIN, is_staff=True)
        employer = self._create_user("employer@example.com", User.Role.EMPLOYER_OWNER)
        _, job = self._create_org_and_job(employer)

        c1_user, c1_profile = self._create_candidate("c1@example.com", "Candidate One", "SE-2027-00010")
        c2_user, c2_profile = self._create_candidate("c2@example.com", "Candidate Two", "SE-2027-00011")
        JobApplication.objects.create(job=job, candidate=c1_profile)

        client = APIClient()
        client.force_authenticate(user=admin)

        # Missing or invalid confirmation text rejected
        assert client.post("/api/admin/talent-network/candidates/delete-all/", {}, format="json").status_code == 400
        assert client.post("/api/admin/talent-network/candidates/delete-all/", {"confirmText": "delete all"}, format="json").status_code == 400
        assert CandidateProfile.objects.count() == 2

        # Valid Delete All removes only candidates and their dependent data
        res = client.post(
            "/api/admin/talent-network/candidates/delete-all/",
            {"confirmText": "DELETE ALL"},
            format="json",
        )
        assert res.status_code == 200
        assert res.data["deletedCount"] == 2

        assert CandidateProfile.objects.count() == 0
        assert JobApplication.objects.count() == 0
        assert not User.objects.filter(id__in=[c1_user.id, c2_user.id]).exists()

        # Admin, Super Admin, Employer, and Job listings are completely untouched
        assert User.objects.filter(id=super_admin.id).exists()
        assert User.objects.filter(id=admin.id).exists()
        assert User.objects.filter(id=employer.id).exists()
        assert Job.objects.filter(id=job.id).exists()

        log = AuditLog.objects.filter(action="CANDIDATES_DELETED_ALL").first()
        assert log is not None
        assert log.actor_id == admin.id
        assert log.metadata["deleted_count"] == 2
