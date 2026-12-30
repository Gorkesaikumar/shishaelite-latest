import io
import json
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.candidates.models import (
    Area,
    CandidateConsent,
    CandidateLocationPreference,
    CandidateProfile,
    CandidateStatusHistory,
    City,
    EligibilityCertificate,
    RecruiterNote,
)


def _fake_pdf(name="resume.pdf", size_extra=10):
    return SimpleUploadedFile(
        name,
        b"%PDF-1.4\n" + (b"0" * size_extra) + b"\n%%EOF",
        content_type="application/pdf",
    )


def _base_payload(email, mobile, category="FRESHER", city_id=None, area_ids=None):
    return {
        "full_name": "Priya Nair",
        "date_of_birth": "1995-05-15",
        "gender": "FEMALE",
        "email": email,
        "mobile_number": mobile,
        "whatsapp_number": mobile,
        "current_city": "Bengaluru",
        "current_state": "Karnataka",
        "linkedin_url": "https://linkedin.com/in/priyanair",
        "password": "StrongPassword123!",
        "candidate_category": category,
        "highest_qualification": "Master's Degree",
        "university_name": "Bangalore University",
        "degree_and_specialization": "M.Sc. Mathematics",
        "passing_year": 2020,
        "marks_value": 82.5,
        "marks_scale": "PERCENTAGE",
        "teaching_qualification_status": "B.Ed",
        "eligibility_certificates": ["CTET", "None"],  # tests exclusivity clearing
        "opportunities_interested_in": ["Trained Graduate Teacher (TGT)"],
        "preferred_subjects": ["Mathematics"],
        "preferred_curricula": ["CBSE"],
        "location_preferences": [
            {
                "city_id": str(city_id) if city_id else None,
                "other_city_name": "" if city_id else "Tumakuru",
                "area_ids": [str(a) for a in (area_ids or [])],
                "any_area": not bool(area_ids),
                "other_area_text": "",
            }
        ],
        "willing_to_relocate": "YES",
        "expected_monthly_salary": 45000,
        "joining_availability": "Within 30 days",
        "languages_known": ["English", "Kannada"],
        "declaration_accepted": True,
        "recruitment_consent_accepted": True,
        "contact_permission_accepted": True,
    }


@pytest.mark.django_db
class TestTeacherRegistrationSystem:
    def setup_method(self):
        call_command("seed_cities_areas")
        self.client = APIClient()

    def test_options_and_cities_catalogue(self):
        opt_res = self.client.get("/api/v1/candidates/registration-options/")
        assert opt_res.status_code == 200
        assert opt_res.data["limits"]["max_preferred_cities"] == 5
        assert opt_res.data["limits"]["max_areas_per_city"] == 5

        cities_res = self.client.get("/api/v1/candidates/cities/?search=Bengaluru")
        assert cities_res.status_code == 200
        assert len(cities_res.data) == 1
        blore_id = cities_res.data[0]["id"]

        areas_res = self.client.get(f"/api/v1/candidates/cities/{blore_id}/areas/")
        assert areas_res.status_code == 200
        area_names = {a["name"] for a in areas_res.data}
        assert {"Yelahanka", "Whitefield", "Indiranagar", "Electronic City"}.issubset(area_names)

    def test_fresher_registration_clears_experience_and_generates_unique_id(self):
        blore = City.objects.get(name="Bengaluru")
        areas = list(Area.objects.filter(city=blore)[:2].values_list("id", flat=True))
        payload = _base_payload("fresher1@example.com", "9876543210", "FRESHER", blore.id, areas)
        # Try sneaking experience fields into a Fresher submission
        payload["previous_institution"] = "Should Be Cleared"
        payload["last_drawn_salary"] = 50000

        res = self.client.post(
            "/api/v1/candidates/register/",
            {"payload": json.dumps(payload), "resume": _fake_pdf()},
            format="multipart",
        )
        assert res.status_code == 201, res.data
        assert res.data["candidate_id"].startswith("SE-")

        profile = CandidateProfile.objects.get(user__email="fresher1@example.com")
        assert profile.candidate_category == "FRESHER"
        assert profile.previous_institution == ""
        assert profile.last_drawn_salary is None
        assert profile.status == CandidateProfile.WorkflowStatus.REGISTERED

        # Certificate exclusivity rule: None cleared CTET
        certs = list(EligibilityCertificate.objects.filter(candidate=profile).values_list("certificate_type", flat=True))
        assert certs == ["None"]

        # Location preferences saved relationally
        lp = CandidateLocationPreference.objects.get(candidate=profile)
        assert lp.city == blore
        assert lp.areas.count() == 2

        # 3 consents stored with version & timestamp
        assert CandidateConsent.objects.filter(candidate=profile, accepted=True).count() == 3

        # Duplicate check works
        dup = self.client.get("/api/v1/candidates/check-duplicate/?email=fresher1@example.com&mobile=9876543210")
        assert dup.status_code == 200
        assert dup.data["email_exists"] is True
        assert dup.data["mobile_exists"] is True

    def test_experienced_registration_and_validation_rules(self):
        payload = _base_payload("exp1@example.com", "9876543211", "EXPERIENCED")
        # Missing required experience fields should fail
        bad = self.client.post(
            "/api/v1/candidates/register/",
            {"payload": json.dumps(payload), "resume": _fake_pdf()},
            format="multipart",
        )
        assert bad.status_code == 400

        # Invalid non-PDF resume rejected
        payload.update(
            {
                "total_experience_range": "3–5 years",
                "previous_institution": "DPS Bengaluru",
                "previous_designation": "TGT Teacher",
                "classes_previously_taught": ["Classes 6–8", "Classes 9–10"],
                "subjects_previously_taught": ["Mathematics"],
                "last_drawn_salary": 52000,
                "eligibility_certificates": ["CTET"],
            }
        )
        non_pdf = SimpleUploadedFile("cv.txt", b"not a pdf", content_type="text/plain")
        bad_file = self.client.post(
            "/api/v1/candidates/register/",
            {"payload": json.dumps(payload), "resume": non_pdf},
            format="multipart",
        )
        assert bad_file.status_code == 400

        # Valid Experienced submission succeeds
        ok = self.client.post(
            "/api/v1/candidates/register/",
            {"payload": json.dumps(payload), "resume": _fake_pdf()},
            format="multipart",
        )
        assert ok.status_code == 201, ok.data

        profile = CandidateProfile.objects.get(user__email="exp1@example.com")
        assert profile.previous_institution == "DPS Bengaluru"
        assert profile.last_drawn_salary == 52000

    def test_admin_status_workflow_notes_and_permissions(self):
        payload = _base_payload("cand.admin@example.com", "9876543212", "FRESHER")
        reg = self.client.post(
            "/api/v1/candidates/register/",
            {"payload": json.dumps(payload), "resume": _fake_pdf()},
            format="multipart",
        )
        assert reg.status_code == 201
        profile = CandidateProfile.objects.get(user__email="cand.admin@example.com")

        # Unauthorized anonymous access blocked
        assert self.client.get(f"/api/v1/candidates/admin-list/{profile.id}/resume/download/").status_code in (401, 403)

        admin = User.objects.create_user(
            email="admin.qa@shikshaelite.com",
            password="AdminPassword123!",
            full_name="QA Admin",
            role=User.Role.ADMIN,
            is_staff=True,
        )
        self.client.force_authenticate(user=admin)

        status_res = self.client.post(
            f"/api/v1/candidates/admin-list/{profile.id}/status/",
            {"status": "SHORTLISTED", "reason": "Strong academic fit"},
            format="json",
        )
        assert status_res.status_code == 200
        assert CandidateStatusHistory.objects.filter(candidate=profile, new_status="SHORTLISTED").exists()

        note_res = self.client.post(
            f"/api/v1/candidates/admin-list/{profile.id}/notes/",
            {"note": "Schedule demo class next week"},
            format="json",
        )
        assert note_res.status_code == 201
        assert RecruiterNote.objects.filter(candidate=profile).count() == 1

        export_res = self.client.get("/api/v1/candidates/admin-list/export/")
        assert export_res.status_code == 200

    def test_resume_size_limit_2mb(self):
        opt_res = self.client.get("/api/v1/candidates/registration-options/")
        assert opt_res.status_code == 200
        assert opt_res.data["limits"]["max_resume_size_bytes"] == 2 * 1024 * 1024

        # 2.1 MB PDF must be rejected with HTTP 400
        oversized_payload = _base_payload("oversized@example.com", "9876543211", "FRESHER")
        oversized_pdf = _fake_pdf("big.pdf", size_extra=int(2.1 * 1024 * 1024))
        bad_res = self.client.post(
            "/api/v1/candidates/register/",
            {"payload": json.dumps(oversized_payload), "resume": oversized_pdf},
            format="multipart",
        )
        assert bad_res.status_code == 400
        assert "2 MB" in str(bad_res.data)
        assert not CandidateProfile.objects.filter(user__email="oversized@example.com").exists()

        # 1.9 MB PDF must succeed with HTTP 201
        valid_payload = _base_payload("valid19mb@example.com", "9876543212", "FRESHER")
        valid_pdf = _fake_pdf("valid.pdf", size_extra=int(1.9 * 1024 * 1024))
        ok_res = self.client.post(
            "/api/v1/candidates/register/",
            {"payload": json.dumps(valid_payload), "resume": valid_pdf},
            format="multipart",
        )
        assert ok_res.status_code == 201, ok_res.data
        assert CandidateProfile.objects.filter(user__email="valid19mb@example.com").exists()
