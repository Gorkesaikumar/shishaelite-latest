import datetime

import pytest
from django.core.files.base import ContentFile
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.applications.models import JobApplication
from apps.audit.models import AuditLog
from apps.candidates.models import (
    CandidateDocument,
    CandidateEducation,
    CandidateExperience,
    CandidateProfile,
    CandidateSkill,
)
from apps.employers.models import EmployerOrganisation
from apps.jobs.models import Job


@pytest.fixture
def super_admin(db):
    return User.objects.create_user(
        email="cand_superadmin@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Cand Super Admin",
        role="SUPER_ADMIN",
    )


@pytest.fixture
def candidate_a(db):
    user = User.objects.create_user(
        email="aarav@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Aarav Sharma",
        mobile_number="9876543210",
        role="CANDIDATE",
        is_email_verified=True,
    )
    profile = CandidateProfile.objects.create(
        user=user,
        primary_category=CandidateProfile.Track.TEACHING,
        current_designation="PGT Mathematics",
        total_experience_years=5,
        current_employer="Delhi Public School",
        city="Hyderabad",
        state="Telangana",
        teaching_subjects=["Mathematics", "Calculus"],
        languages_known=["English", "Hindi"],
    )
    CandidateEducation.objects.create(
        candidate=profile,
        qualification="M.Sc Mathematics",
        institution="Osmania University",
        completion_year=2019,
        subject_specialisation="Pure Mathematics",
        is_teacher_training=False,
    )
    CandidateExperience.objects.create(
        candidate=profile,
        employer_name="Delhi Public School",
        role_title="PGT Mathematics",
        start_date=datetime.date(2020, 6, 1),
        is_current=True,
        employment_type="FULL_TIME",
        responsibilities="Teaching senior secondary classes.",
    )
    CandidateSkill.objects.create(
        candidate=profile,
        skill="CBSE Curriculum",
        proficiency="EXPERT",
        years_of_experience=5,
    )
    resume = CandidateDocument.objects.create(
        candidate=profile,
        doc_type=CandidateDocument.DocType.RESUME,
        title="Aarav Resume",
        file=ContentFile(b"%PDF-1.4 dummy pdf content", name="aarav_resume.pdf"),
        original_filename="Aarav_Sharma_CV.pdf",
        file_size=26,
        is_primary_resume=True,
    )
    cert = CandidateDocument.objects.create(
        candidate=profile,
        doc_type=CandidateDocument.DocType.CERTIFICATE,
        title="B.Ed Certificate",
        file=ContentFile(b"%PDF-1.4 dummy cert", name="bed_cert.pdf"),
        original_filename="BEd_Certificate.pdf",
        file_size=19,
        is_primary_resume=False,
    )
    return profile, resume, cert


@pytest.fixture
def candidate_b(db):
    user = User.objects.create_user(
        email="priya@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Priya Iyer",
        role="CANDIDATE",
    )
    profile = CandidateProfile.objects.create(
        user=user,
        primary_category=CandidateProfile.Track.NON_TEACHING,
        city="Bengaluru",
        state="Karnataka",
    )
    return profile


@pytest.mark.django_db
def test_admin_candidate_profile_and_subendpoints(super_admin, candidate_a, candidate_b):
    profile_a, resume_a, cert_a = candidate_a

    org = EmployerOrganisation.objects.create(
        name="Sunrise School",
        organisation_type="K-12 School",
        official_email="hr@sunrise.test",
        contact_person="Principal",
        contact_mobile="9000000002",
        address="Hyd",
        city="Hyderabad",
        state="Telangana",
        verification_status=EmployerOrganisation.VerificationStatus.VERIFIED,
    )
    job = Job.objects.create(
        organisation=org,
        title="Senior Maths Teacher",
        track="TEACHING",
        category_name="PGT",
        city="Hyderabad",
        state="Telangana",
        description="Teach math.",
        status=Job.Status.ACTIVE,
    )
    app_a = JobApplication.objects.create(job=job, candidate=profile_a, resume=resume_a)
    JobApplication.objects.create(job=job, candidate=candidate_b)

    client = APIClient()
    client.force_authenticate(user=super_admin)

    # Profile detail endpoint
    res = client.get(f"/api/v1/candidates/admin-list/{profile_a.id}/profile/")
    assert res.status_code == 200
    assert res.data["full_name"] == "Aarav Sharma"
    assert res.data["email"] == "aarav@shikshaelite.test"
    assert len(res.data["educations"]) == 1
    assert len(res.data["experiences"]) == 1
    assert len(res.data["skills"]) == 1
    assert res.data["resume"]["original_filename"] == "Aarav_Sharma_CV.pdf"
    assert res.data["resume"]["is_previewable"] is True
    assert "file" not in res.data["resume"]  # Never leak raw filesystem path
    assert res.data["applications_count"] == 1
    assert res.data["completion"]["score"] > 15
    assert len(res.data["completion"]["sections"]) == 5

    # Sub-endpoints
    assert len(client.get(f"/api/v1/candidates/admin-list/{profile_a.id}/education/").data) == 1
    assert len(client.get(f"/api/v1/candidates/admin-list/{profile_a.id}/experience/").data) == 1
    skills_res = client.get(f"/api/v1/candidates/admin-list/{profile_a.id}/skills/")
    assert skills_res.status_code == 200
    assert skills_res.data["teaching_subjects"] == ["Mathematics", "Calculus"]
    assert len(client.get(f"/api/v1/candidates/admin-list/{profile_a.id}/certifications/").data) == 1
    assert len(client.get(f"/api/v1/candidates/admin-list/{profile_a.id}/documents/").data) == 2

    # Applications strictly scoped to candidate_a
    apps_res = client.get(f"/api/v1/candidates/admin-list/{profile_a.id}/applications/")
    assert apps_res.status_code == 200
    assert len(apps_res.data["results"]) == 1
    assert apps_res.data["results"][0]["id"] == str(app_a.id)


@pytest.mark.django_db
def test_admin_candidate_resume_download_preview_and_audit(super_admin, candidate_a, candidate_b):
    profile_a, resume_a, _cert_a = candidate_a
    client = APIClient()
    client.force_authenticate(user=super_admin)

    # Download resume (attachment)
    dl = client.get(f"/api/v1/candidates/admin-list/{profile_a.id}/resume/download/")
    assert dl.status_code == 200
    assert "attachment" in dl["Content-Disposition"]
    assert "Aarav_Sharma_CV.pdf" in dl["Content-Disposition"]
    assert dl["Content-Type"] == "application/pdf"
    assert dl["X-Content-Type-Options"] == "nosniff"
    assert b"%PDF-1.4" in b"".join(dl.streaming_content)
    assert AuditLog.objects.filter(action="DOCUMENT_DOWNLOADED", target_id=str(resume_a.id)).exists()

    # Preview resume (inline)
    prev = client.get(f"/api/v1/candidates/admin-list/{profile_a.id}/resume/download/?preview=true")
    assert prev.status_code == 200
    assert "inline" in prev["Content-Disposition"]
    assert AuditLog.objects.filter(action="DOCUMENT_PREVIEWED", target_id=str(resume_a.id)).exists()

    # Missing resume handled gracefully
    missing = client.get(f"/api/v1/candidates/admin-list/{candidate_b.id}/resume/download/")
    assert missing.status_code == 404
    assert "no resume" in str(missing.data).lower()

    # Cross-candidate document access denied
    cross = client.get(f"/api/v1/candidates/admin-list/{candidate_b.id}/documents/{resume_a.id}/download/")
    assert cross.status_code == 404


@pytest.mark.django_db
def test_admin_candidate_permissions_and_toggle_active_preserved(super_admin, candidate_a, candidate_b):
    profile_a, resume_a, _cert_a = candidate_a

    # Anonymous rejected
    anon = APIClient()
    assert anon.get(f"/api/v1/candidates/admin-list/{profile_a.id}/profile/").status_code == 401
    assert anon.get(f"/api/v1/candidates/admin-list/{profile_a.id}/resume/download/").status_code == 401

    # Candidate cannot access admin candidate profile or resume endpoints
    cand_client = APIClient()
    cand_client.force_authenticate(user=candidate_b.user)
    assert cand_client.get(f"/api/v1/candidates/admin-list/{profile_a.id}/profile/").status_code == 403
    assert cand_client.get(f"/api/v1/candidates/admin-list/{profile_a.id}/documents/{resume_a.id}/download/").status_code == 403

    # Existing toggle-active API remains intact
    adm_client = APIClient()
    adm_client.force_authenticate(user=super_admin)
    toggle = adm_client.post(f"/api/v1/candidates/admin-list/{profile_a.id}/toggle-active/")
    assert toggle.status_code == 200
    assert toggle.data["is_active"] is False
