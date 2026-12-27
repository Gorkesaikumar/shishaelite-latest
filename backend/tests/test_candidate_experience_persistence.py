import json
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.candidates.models import CandidateExperience, CandidateProfile
from apps.candidates.services import get_completion_details


def _fake_pdf(name="resume.pdf"):
    return SimpleUploadedFile(
        name,
        b"%PDF-1.4\n0000000000\n%%EOF",
        content_type="application/pdf",
    )


@pytest.fixture
def candidate_user(db):
    user = User.objects.create_user(
        email="exp.candidate@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Ginu Test",
        mobile_number="9876500001",
        role=User.Role.CANDIDATE,
        is_email_verified=False,
    )
    CandidateProfile.objects.create(
        user=user,
        primary_category=CandidateProfile.Track.LEADERSHIP,
        candidate_category=CandidateProfile.CandidateCategory.EXPERIENCED,
        current_designation="PGT Teacher",
        total_experience_years=10,
        city="Kollam",
        state="Kerala",
        teaching_subjects=["English"],
        preferred_locations=["Kollam"],
    )
    return user


@pytest.fixture
def other_candidate_user(db):
    user = User.objects.create_user(
        email="other.candidate@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Other Candidate",
        mobile_number="9876500002",
        role=User.Role.CANDIDATE,
    )
    CandidateProfile.objects.create(
        user=user,
        primary_category=CandidateProfile.Track.TEACHING,
        candidate_category=CandidateProfile.CandidateCategory.FRESHER,
    )
    return user


@pytest.fixture
def admin_user(db):
    return User.objects.create_user(
        email="exp.admin@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Super Admin",
        role=User.Role.SUPER_ADMIN,
        is_staff=True,
        is_superuser=True,
    )


@pytest.mark.django_db
def test_experience_crud_validation_ownership_and_completeness(
    candidate_user, other_candidate_user, admin_user
):
    profile = candidate_user.candidate_profile
    client = APIClient()
    client.force_authenticate(user=candidate_user)

    # 1. Having total_experience_years=10 with 0 records MUST remain Incomplete
    initial_completion = get_completion_details(profile)
    exp_section = next(s for s in initial_completion["sections"] if s["key"] == "experience")
    assert exp_section["status"] == "Incomplete"

    # 2. Invalid create: missing start_date
    bad_missing_date = client.post(
        "/api/v1/candidates/experiences/",
        {"employer_name": "St. Joseph School", "role_title": "PGT English"},
        format="json",
    )
    assert bad_missing_date.status_code == 400
    assert "start_date" in bad_missing_date.data.get("errors", bad_missing_date.data)

    # 3. Invalid create: end_date earlier than start_date
    bad_range = client.post(
        "/api/v1/candidates/experiences/",
        {
            "employer_name": "St. Joseph School",
            "role_title": "PGT English",
            "start_date": "2022-06-01",
            "end_date": "2020-05-01",
        },
        format="json",
    )
    assert bad_range.status_code == 400
    assert "end_date" in bad_range.data.get("errors", bad_range.data)

    # 4. Invalid create: blank employer_name / role_title
    bad_blank = client.post(
        "/api/v1/candidates/experiences/",
        {"employer_name": "   ", "role_title": "   ", "start_date": "2020-01-01"},
        format="json",
    )
    assert bad_blank.status_code == 400

    # 5. Create first record (past position)
    create_1 = client.post(
        "/api/v1/candidates/experiences/",
        {
            "employer_name": "Infant Jesus School",
            "role_title": "TGT English",
            "employment_type": "FULL_TIME",
            "location": "Kollam, Kerala",
            "start_date": "2016-06-01",
            "end_date": "2020-05-31",
            "is_current": False,
            "responsibilities": "Taught Classes 6–10 English.",
        },
        format="json",
    )
    assert create_1.status_code == 201, create_1.data
    exp1_id = create_1.data["id"]

    # 6. Create second record with is_current=True (end_date must be cleared)
    create_2 = client.post(
        "/api/v1/candidates/experiences/",
        {
            "employer_name": "Infant Jesus Higher Secondary School",
            "role_title": "PGT Teacher",
            "employment_type": "FULL_TIME",
            "location": "Kollam, Kerala",
            "start_date": "2020-06-01",
            "end_date": "2025-05-31",
            "is_current": True,
            "responsibilities": "Head of Department - English.",
        },
        format="json",
    )
    assert create_2.status_code == 201, create_2.data
    exp2_id = create_2.data["id"]
    assert create_2.data["end_date"] is None
    assert create_2.data["is_current"] is True

    # 7. Verify Candidate Dashboard returns both records & Experience Complete
    dash = client.get("/api/v1/candidates/me/dashboard/")
    assert dash.status_code == 200
    assert len(dash.data["profile"]["experiences"]) == 2
    assert dash.data["profile"]["experiences"][0]["id"] == exp2_id  # current first
    assert next(s for s in dash.data["completion"]["sections"] if s["key"] == "experience")["status"] == "Complete"

    # 8. Update existing record
    upd = client.patch(
        f"/api/v1/candidates/experiences/{exp1_id}/",
        {"location": "Kollam", "responsibilities": "Updated responsibilities"},
        format="json",
    )
    assert upd.status_code == 200
    assert upd.data["location"] == "Kollam"
    assert upd.data["responsibilities"] == "Updated responsibilities"

    # 9. Cross-user ownership enforcement
    other_client = APIClient()
    other_client.force_authenticate(user=other_candidate_user)
    assert other_client.get(f"/api/v1/candidates/experiences/{exp1_id}/").status_code == 404
    assert other_client.patch(
        f"/api/v1/candidates/experiences/{exp1_id}/",
        {"role_title": "Hacked"},
        format="json",
    ).status_code == 404
    assert other_client.delete(f"/api/v1/candidates/experiences/{exp1_id}/").status_code == 404

    # 10. Admin Profile API & Experience endpoint show both records accurately
    admin_client = APIClient()
    admin_client.force_authenticate(user=admin_user)
    admin_prof = admin_client.get(f"/api/v1/candidates/admin-list/{profile.id}/profile/")
    assert admin_prof.status_code == 200
    assert len(admin_prof.data["experiences"]) == 2
    assert float(admin_prof.data["total_experience_years"]) == 10.0
    assert next(s for s in admin_prof.data["completion"]["sections"] if s["key"] == "experience")["status"] == "Complete"

    admin_exp = admin_client.get(f"/api/v1/candidates/admin-list/{profile.id}/experience/")
    assert admin_exp.status_code == 200
    assert len(admin_exp.data) == 2

    # 11. Delete both records -> completeness recalculates back to Incomplete
    assert client.delete(f"/api/v1/candidates/experiences/{exp1_id}/").status_code == 204
    assert client.delete(f"/api/v1/candidates/experiences/{exp2_id}/").status_code == 204
    profile.refresh_from_db()
    assert CandidateExperience.objects.filter(candidate=profile).count() == 0
    recalc = get_completion_details(profile)
    assert next(s for s in recalc["sections"] if s["key"] == "experience")["status"] == "Incomplete"


@pytest.mark.django_db
def test_experienced_teacher_registration_persists_real_experience_record(admin_user):
    call_command("seed_cities_areas")
    client = APIClient()
    payload = {
        "full_name": "Ginu Joseph Test",
        "date_of_birth": "1988-03-10",
        "gender": "FEMALE",
        "email": "ginu.test@shikshaelite.test",
        "mobile_number": "9778228249",
        "whatsapp_number": "9778228249",
        "current_city": "Kollam",
        "current_state": "Kerala",
        "linkedin_url": "",
        "password": "StrongPassword123!",
        "candidate_category": "EXPERIENCED",
        "total_experience_range": "10+ years",
        "previous_institution": "INFANT JESUS ANGLO INDIAN HIGHER SECONDARY SCHOOL, KOLLAM",
        "previous_designation": "PGT Teacher",
        "classes_previously_taught": ["Classes 11–12"],
        "subjects_previously_taught": ["English"],
        "last_drawn_salary": 60000,
        "reason_for_leaving": "Relocation",
        "highest_qualification": "Master's Degree",
        "university_name": "Kerala University",
        "degree_and_specialization": "M.A. English",
        "passing_year": 2012,
        "marks_value": 78,
        "marks_scale": "PERCENTAGE",
        "teaching_qualification_status": "B.Ed",
        "eligibility_certificates": ["CTET"],
        "opportunities_interested_in": ["Post Graduate Teacher (PGT)"],
        "preferred_subjects": ["English"],
        "preferred_curricula": ["CBSE"],
        "location_preferences": [
            {
                "city_id": None,
                "other_city_name": "Kollam",
                "area_ids": [],
                "any_area": True,
                "other_area_text": "",
            }
        ],
        "willing_to_relocate": "YES",
        "expected_monthly_salary": 65000,
        "joining_availability": "Within 45 days",
        "languages_known": ["English", "Malayalam"],
        "declaration_accepted": True,
        "recruitment_consent_accepted": True,
        "contact_permission_accepted": True,
    }

    res = client.post(
        "/api/v1/candidates/register/",
        {"payload": json.dumps(payload), "resume": _fake_pdf()},
        format="multipart",
    )
    assert res.status_code == 201, res.data

    profile = CandidateProfile.objects.get(user__email="ginu.test@shikshaelite.test")
    exps = list(CandidateExperience.objects.filter(candidate=profile))
    assert len(exps) == 1
    assert exps[0].employer_name == "INFANT JESUS ANGLO INDIAN HIGHER SECONDARY SCHOOL, KOLLAM"
    assert exps[0].role_title == "PGT Teacher"
    assert exps[0].start_date is None  # Never fabricated!
    assert "Classes taught: Classes 11–12" in exps[0].responsibilities
    assert "Subjects taught: English" in exps[0].responsibilities

    # Verify Admin Profile API reflects 1 position, 10.0 years, and Experience Complete
    admin_client = APIClient()
    admin_client.force_authenticate(user=admin_user)
    admin_res = admin_client.get(f"/api/v1/candidates/admin-list/{profile.id}/profile/")
    assert admin_res.status_code == 200
    assert len(admin_res.data["experiences"]) == 1
    assert float(admin_res.data["total_experience_years"]) == 10.0
    assert next(s for s in admin_res.data["completion"]["sections"] if s["key"] == "experience")["status"] == "Complete"
    assert admin_res.data["completion"]["score"] == 90  # Only email verification (+10%) missing


@pytest.mark.django_db
def test_fresher_rule_preserved_without_experience_record():
    user = User.objects.create_user(
        email="fresher.rule@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Fresher User",
        role=User.Role.CANDIDATE,
    )
    profile = CandidateProfile.objects.create(
        user=user,
        candidate_category=CandidateProfile.CandidateCategory.FRESHER,
        total_experience_years=0,
    )
    details = get_completion_details(profile)
    exp_section = next(s for s in details["sections"] if s["key"] == "experience")
    assert exp_section["status"] == "Complete"
