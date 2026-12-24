import inspect
import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.employers.models import EmployerOrganisation
from apps.jobs.models import Job
from apps.jobs.services import transition_job_status


def _job_payload(**overrides):
    base = {
        "publishing_mode": "ADMIN",
        "organisation_id": None,
        "publish_action": "PUBLISH_NOW",
        "title": "School Principal",
        "description": "Lead a CBSE-affiliated school in Bagalkot, Karnataka.",
        "track": "LEADERSHIP",
        "category_name": "Principal",
        "board_curriculum": "CBSE",
        "country": "India",
        "state": "Karnataka",
        "city": "Bagalkot",
        "work_mode": "ON_SITE",
        "employment_type": "FULL_TIME",
        "number_of_openings": 1,
        "min_experience_years": 2,
        "max_experience_years": 10,
        "salary_min": 60000,
        "salary_max": 80000,
        "salary_period": "MONTHLY",
    }
    base.update(overrides)
    return base


@pytest.mark.django_db
class TestAdminJobPublishing:
    def setup_method(self):
        self.client = APIClient()
        self.super_admin = User.objects.create_superuser(
            email="sa.publish@shikshaelite.com",
            password="StrongPassword123!",
            full_name="Test Super Admin",
        )

    def test_select_for_update_uses_of_self_for_postgres_safety(self):
        src = inspect.getsource(transition_job_status)
        assert 'select_for_update(of=("self",))' in src

    def test_publish_as_shikshaelite_platform(self):
        self.client.force_authenticate(user=self.super_admin)
        res = self.client.post(
            "/api/v1/jobs/admin-moderation/admin-create/",
            _job_payload(),
            format="json",
        )
        assert res.status_code == 201, res.data
        assert res.data["status"] == Job.Status.ACTIVE
        assert res.data["publishing_mode"] == Job.PublishingMode.ADMIN
        assert res.data["organisation_name"] == "ShikshaElite"
        assert res.data["is_platform_org"] is True
        assert res.data["published_at"] is not None

        # Verify visible on public jobs listing
        pub_client = APIClient()
        pub_res = pub_client.get("/api/v1/jobs/")
        assert pub_res.status_code == 200
        titles = [j["title"] for j in pub_res.data.get("results", pub_res.data)]
        assert "School Principal" in titles

    def test_publish_on_behalf_of_verified_recruiter(self):
        org = EmployerOrganisation.objects.create(
            name="Sunrise Public School",
            organisation_type="K-12 School",
            official_email="hr@sunriseschool.example.com",
            contact_person="Anita Rao",
            contact_mobile="9876543210",
            address="MG Road",
            city="Bengaluru",
            state="Karnataka",
            verification_status=EmployerOrganisation.VerificationStatus.VERIFIED,
        )
        self.client.force_authenticate(user=self.super_admin)
        res = self.client.post(
            "/api/v1/jobs/admin-moderation/admin-create/",
            _job_payload(
                title="PGT Physics",
                track="TEACHING",
                category_name="PGT",
                publishing_mode="ON_BEHALF_OF_RECRUITER",
                organisation_id=str(org.id),
            ),
            format="json",
        )
        assert res.status_code == 201, res.data
        assert res.data["status"] == Job.Status.ACTIVE
        assert res.data["organisation_name"] == "Sunrise Public School"
        assert res.data["is_platform_org"] is False

    def test_moderation_workflow_and_duplicate_protection(self):
        self.client.force_authenticate(user=self.super_admin)
        res = self.client.post(
            "/api/v1/jobs/admin-moderation/admin-create/",
            _job_payload(publish_action="SUBMIT_FOR_APPROVAL"),
            format="json",
        )
        assert res.status_code == 201
        job_id = res.data["id"]
        assert res.data["status"] == Job.Status.PENDING_REVIEW

        approve_res = self.client.post(f"/api/v1/jobs/admin-moderation/{job_id}/approve/", {}, format="json")
        assert approve_res.status_code == 200
        assert approve_res.data["status"] == Job.Status.APPROVED

        pub_res = self.client.post(f"/api/v1/jobs/admin-moderation/{job_id}/publish/", {}, format="json")
        assert pub_res.status_code == 200
        assert pub_res.data["status"] == Job.Status.ACTIVE

        # Duplicate publish must be rejected
        dup_pub = self.client.post(f"/api/v1/jobs/admin-moderation/{job_id}/publish/", {}, format="json")
        assert dup_pub.status_code == 400
