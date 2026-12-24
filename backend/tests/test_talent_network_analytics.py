import json
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.candidates.models import CandidateProfile, City


def _fake_pdf():
    return SimpleUploadedFile("resume.pdf", b"%PDF-1.4\n12345\n%%EOF", content_type="application/pdf")


def _register_candidate(client, email, mobile, category, city_ids, subjects):
    payload = {
        "full_name": f"Teacher {email.split('@')[0]}",
        "date_of_birth": "1994-03-10",
        "gender": "FEMALE",
        "email": email,
        "mobile_number": mobile,
        "whatsapp_number": mobile,
        "current_city": "Bengaluru",
        "current_state": "Karnataka",
        "password": "Password123!",
        "candidate_category": category,
        "highest_qualification": "Master's Degree",
        "university_name": "Osmania University",
        "degree_and_specialization": "M.Sc. Physics",
        "passing_year": 2019,
        "marks_value": 80,
        "marks_scale": "PERCENTAGE",
        "teaching_qualification_status": "B.Ed",
        "eligibility_certificates": ["CTET"],
        "opportunities_interested_in": ["Trained Graduate Teacher (TGT)"],
        "preferred_subjects": subjects,
        "preferred_curricula": ["CBSE"],
        "location_preferences": [
            {"city_id": str(cid), "area_ids": [], "any_area": True, "other_area_text": ""}
            for cid in city_ids
        ],
        "willing_to_relocate": "YES",
        "expected_monthly_salary": 45000,
        "joining_availability": "Within 30 days",
        "languages_known": ["English", "Hindi"],
        "declaration_accepted": True,
        "recruitment_consent_accepted": True,
        "contact_permission_accepted": True,
    }
    if category == "EXPERIENCED":
        payload.update(
            {
                "total_experience_range": "3–5 years",
                "previous_institution": "National Public School",
                "previous_designation": "TGT Teacher",
                "classes_previously_taught": ["Classes 6–8"],
                "subjects_previously_taught": subjects,
            }
        )
    res = client.post(
        "/api/v1/candidates/register/",
        {"payload": json.dumps(payload), "resume": _fake_pdf()},
        format="multipart",
    )
    assert res.status_code == 201, res.data
    return res.data


@pytest.mark.django_db
class TestTalentNetworkAnalytics:
    def setup_method(self):
        call_command("seed_cities_areas")
        self.client = APIClient()
        self.admin = User.objects.create_superuser(
            email="sa.analytics@shikshaelite.com",
            password="AdminPassword123!",
            full_name="Analytics Super Admin",
        )

    def test_unauthorized_access_blocked(self):
        assert self.client.get("/api/admin/talent-network/overview/").status_code in (401, 403)

    def test_empty_database_returns_zero_metrics(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.get("/api/admin/talent-network/overview/")
        assert res.status_code == 200
        assert res.data["total_candidates"] == 0
        assert res.data["month_over_month_growth_pct"] == 0.0

    def test_full_registration_to_dashboard_analytics_flow(self):
        blore = City.objects.get(name="Bengaluru")
        hyd = City.objects.get(name="Hyderabad")

        # Register 1 Fresher (2 cities) and 1 Experienced (1 city)
        fresher = _register_candidate(
            self.client, "f1@example.com", "9876543201", "FRESHER", [blore.id, hyd.id], ["Mathematics"]
        )
        exp = _register_candidate(
            self.client, "e1@example.com", "9876543202", "EXPERIENCED", [hyd.id], ["Physics", "Mathematics"]
        )

        self.client.force_authenticate(user=self.admin)

        # KPI reconciliation
        ov = self.client.get("/api/admin/talent-network/overview/").data
        assert ov["total_candidates"] == 2
        assert ov["registered_today"] == 2
        assert ov["fresher_count"] == 1
        assert ov["experienced_count"] == 1
        assert ov["fresher_count"] + ov["experienced_count"] == ov["total_candidates"]

        # Location preference counts: Hyderabad = 2, Bengaluru = 1
        locs = {r["name"]: r["count"] for r in self.client.get("/api/admin/talent-network/location-distribution/").data["results"]}
        assert locs["Hyderabad"] == 2
        assert locs["Bengaluru"] == 1

        # Subject preference counts: Mathematics = 2, Physics = 1
        subs = {r["name"]: r["count"] for r in self.client.get("/api/admin/talent-network/subject-distribution/").data["results"]}
        assert subs["Mathematics"] == 2
        assert subs["Physics"] == 1

        # Experience distribution
        exps = {r["name"]: r["count"] for r in self.client.get("/api/admin/talent-network/experience-distribution/").data["results"]}
        assert exps["Fresher"] == 1
        assert exps["3–5 years"] == 1

        # Search by Candidate ID
        search_res = self.client.get(f"/api/admin/talent-network/candidates/?search={fresher['candidate_id']}")
        assert search_res.status_code == 200
        assert search_res.data["count"] == 1
        assert search_res.data["results"][0]["email"] == "f1@example.com"

        # Status change updates distribution
        exp_profile = CandidateProfile.objects.get(candidate_code=exp["candidate_id"])
        st_res = self.client.patch(
            f"/api/admin/talent-network/candidates/{exp_profile.id}/status/",
            {"status": "SHORTLISTED"},
            format="json",
        )
        # Note: AdminCandidateStatusView supports POST
        if st_res.status_code == 405:
            st_res = self.client.post(
                f"/api/admin/talent-network/candidates/{exp_profile.id}/status/",
                {"status": "SHORTLISTED", "reason": "Great profile"},
                format="json",
            )
        assert st_res.status_code == 200

        st_dist = {r["key"]: r["count"] for r in self.client.get("/api/admin/talent-network/status-distribution/").data["results"]}
        assert st_dist["SHORTLISTED"] == 1
        assert st_dist["REGISTERED"] == 1

        # Combined filter: Experienced + Shortlisted + Hyderabad
        filtered = self.client.get(
            "/api/admin/talent-network/candidates/?candidate_category=EXPERIENCED&status=SHORTLISTED&preferred_city=Hyderabad"
        )
        assert filtered.status_code == 200
        assert filtered.data["count"] == 1

        # Export works
        export = self.client.get("/api/admin/talent-network/candidates/export/?candidate_category=FRESHER")
        assert export.status_code == 200
