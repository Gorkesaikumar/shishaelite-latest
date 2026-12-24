import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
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


@pytest.mark.django_db
def test_admin_application_details_download_permissions_and_status(settings, tmp_path):
    settings.CELERY_TASK_ALWAYS_EAGER = True
    settings.PRIVATE_MEDIA_ROOT = tmp_path

    admin_user = User.objects.create_superuser(
        email="super@shikshaelite.com",
        password="AdminPassword123!",
        full_name="Super Admin",
    )
    cand_user = User.objects.create_user(
        email="priya@example.com",
        password="CandPassword123!",
        full_name="Priya Saxena",
        role=User.Role.CANDIDATE,
    )
    other_cand_user = User.objects.create_user(
        email="other@example.com",
        password="CandPassword123!",
        full_name="Other Candidate",
        role=User.Role.CANDIDATE,
    )

    cand_profile = CandidateProfile.objects.create(
        user=cand_user,
        city="Hyderabad",
        state="Telangana",
        total_experience_years=4.5,
    )
    other_profile = CandidateProfile.objects.create(user=other_cand_user)

    CandidateEducation.objects.create(
        candidate=cand_profile,
        qualification="M.Sc Mathematics",
        institution="Osmania University",
        completion_year=2020,
    )
    CandidateEducation.objects.create(
        candidate=cand_profile,
        qualification="B.Ed",
        institution="Andhra University",
        completion_year=2021,
        is_teacher_training=True,
    )
    CandidateExperience.objects.create(
        candidate=cand_profile,
        employer_name="Greenwood High",
        role_title="TGT Mathematics",
        start_date="2021-06-01",
        is_current=True,
    )
    CandidateSkill.objects.create(
        candidate=cand_profile,
        skill="CBSE Pedagogy",
        proficiency=CandidateSkill.Proficiency.ADVANCED,
        years_of_experience=4,
    )

    resume_file = SimpleUploadedFile("priya_resume.pdf", b"%PDF-1.4 priya cv bytes", content_type="application/pdf")
    resume_doc = CandidateDocument.objects.create(
        candidate=cand_profile,
        doc_type=CandidateDocument.DocType.RESUME,
        title="Priya Resume",
        file=resume_file,
        original_filename="priya_resume.pdf",
        file_size=resume_file.size,
        is_primary_resume=True,
    )

    cert_file = SimpleUploadedFile("ctet_cert.pdf", b"%PDF-1.4 cert bytes", content_type="application/pdf")
    cert_doc = CandidateDocument.objects.create(
        candidate=cand_profile,
        doc_type=CandidateDocument.DocType.CERTIFICATE,
        title="CTET Certificate",
        file=cert_file,
        original_filename="ctet_cert.pdf",
        file_size=cert_file.size,
    )

    other_doc = CandidateDocument.objects.create(
        candidate=other_profile,
        doc_type=CandidateDocument.DocType.RESUME,
        title="Other Resume",
        file=SimpleUploadedFile("other.pdf", b"%PDF-1.4 other", content_type="application/pdf"),
        original_filename="other.pdf",
        file_size=14,
    )

    org = EmployerOrganisation.objects.create(
        name="Green Valley Academy",
        organisation_type="K-12 School",
        city="Hyderabad",
        state="Telangana",
        verification_status=EmployerOrganisation.VerificationStatus.VERIFIED,
    )
    job = Job.objects.create(
        organisation=org,
        title="PGT Mathematics Teacher",
        track=Job.Track.TEACHING,
        category_name="Senior Secondary (PGT)",
        city="Hyderabad",
        state="Telangana",
        description="Teach grades 11-12.",
        status=Job.Status.ACTIVE,
        application_questions=[
            {"id": "q_exp", "label": "Do you have teaching experience?", "type": "yes_no"},
            {"id": "q_sub", "label": "Subjects you can teach?", "type": "multi_select"},
        ],
    )

    app_with_resume = JobApplication.objects.create(
        job=job,
        candidate=cand_profile,
        resume=resume_doc,
        personal_info={"first_name_legal": "Priya", "last_name": "Saxena", "city": "Hyderabad"},
        screening_answers={"q_exp": "Yes", "q_sub": ["Mathematics", "Physics"]},
        declaration_accepted=True,
    )
    app_without_resume = JobApplication.objects.create(
        job=job,
        candidate=other_profile,
    )

    anon_client = APIClient()
    cand_client = APIClient()
    cand_client.force_authenticate(user=cand_user)
    admin_client = APIClient()
    admin_client.force_authenticate(user=admin_user)

    # Unauthorized checks
    assert anon_client.get(f"/api/v1/applications/admin-list/{app_with_resume.id}/").status_code == 401
    assert cand_client.get(f"/api/v1/applications/admin-list/{app_with_resume.id}/").status_code == 403
    assert cand_client.get(f"/api/v1/applications/admin-list/{app_with_resume.id}/resume/download/").status_code == 403

    # Invalid ID
    assert admin_client.get("/api/v1/applications/admin-list/00000000-0000-0000-0000-000000000000/").status_code == 404

    # Detail fetch
    detail_resp = admin_client.get(f"/api/v1/applications/admin-list/{app_with_resume.id}/")
    assert detail_resp.status_code == 200
    d = detail_resp.data
    assert d["candidate_name"] == "Priya Saxena"
    assert d["job_title"] == "PGT Mathematics Teacher"
    assert d["reference_id"].startswith("SE-APP-")
    assert len(d["candidate_profile"]["educations"]) == 2
    assert len(d["candidate_profile"]["experiences"]) == 1
    assert len(d["candidate_profile"]["skills"]) == 1
    assert d["resolved_questions"][0]["answer"] == "Yes"
    assert d["resolved_questions"][1]["answer"] == ["Mathematics", "Physics"]
    assert d["resume_meta"]["original_filename"] == "priya_resume.pdf"

    # Resume download (actual bytes + Content-Disposition + audit log)
    dl_resp = admin_client.get(f"/api/v1/applications/admin-list/{app_with_resume.id}/resume/download/")
    assert dl_resp.status_code == 200
    assert b"".join(dl_resp.streaming_content) == b"%PDF-1.4 priya cv bytes"
    assert "priya_resume.pdf" in dl_resp["Content-Disposition"]
    assert AuditLog.objects.filter(action="DOCUMENT_DOWNLOADED", target_id=str(resume_doc.id)).exists()

    # Missing resume
    assert admin_client.get(f"/api/v1/applications/admin-list/{app_without_resume.id}/resume/download/").status_code == 404

    # Additional document download (allowed for owner, blocked for cross-candidate doc)
    cert_resp = admin_client.get(
        f"/api/v1/applications/admin-list/{app_with_resume.id}/documents/{cert_doc.id}/download/"
    )
    assert cert_resp.status_code == 200
    assert b"".join(cert_resp.streaming_content) == b"%PDF-1.4 cert bytes"

    cross_resp = admin_client.get(
        f"/api/v1/applications/admin-list/{app_with_resume.id}/documents/{other_doc.id}/download/"
    )
    assert cross_resp.status_code == 404

    # Status transitions + timeline
    invalid_tr = admin_client.post(
        f"/api/v1/applications/admin-list/{app_with_resume.id}/update-status/",
        {"status": "HIRED"},
        format="json",
    )
    assert invalid_tr.status_code == 400

    valid_tr = admin_client.post(
        f"/api/v1/applications/admin-list/{app_with_resume.id}/update-status/",
        {"status": "VIEWED", "remarks": "Reviewed by super admin"},
        format="json",
    )
    assert valid_tr.status_code == 200
    assert valid_tr.data["status"] == "VIEWED"
    assert valid_tr.data["viewed_at"] is not None
    assert valid_tr.data["status_history"][0]["to_status"] == "VIEWED"
    assert valid_tr.data["status_history"][0]["changed_by_name"] == "Super Admin"

    # Internal remark
    rem_resp = admin_client.post(
        f"/api/v1/applications/admin-list/{app_with_resume.id}/remarks/",
        {"remarks": "Strong mathematics demo background."},
        format="json",
    )
    assert rem_resp.status_code == 200
    assert rem_resp.data["employer_notes"] == "Strong mathematics demo background."
    assert len(rem_resp.data["status_history"]) == 2
