import mimetypes
from rest_framework import serializers
from apps.candidates.serializers import CandidateDocumentSerializer, CandidateProfileSerializer
from apps.jobs.serializers import JobSerializer
from .models import ApplicationStatusHistory, JobApplication, SavedJob


class ApplicationStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(source="changed_by.full_name", read_only=True, default="")
    changed_by_role = serializers.CharField(source="changed_by.role", read_only=True, default="")

    class Meta:
        model = ApplicationStatusHistory
        fields = ["id", "from_status", "to_status", "changed_by_name", "changed_by_role", "notes", "changed_at"]


class JobApplicationSerializer(serializers.ModelSerializer):
    job_title = serializers.CharField(source="job.title", read_only=True)
    job_slug = serializers.CharField(source="job.slug", read_only=True)
    organisation_name = serializers.CharField(source="job.organisation.name", read_only=True)
    candidate_name = serializers.CharField(source="candidate.user.full_name", read_only=True)
    candidate_email = serializers.EmailField(source="candidate.user.email", read_only=True)
    candidate_mobile = serializers.CharField(source="candidate.user.mobile_number", read_only=True)
    candidate_designation = serializers.CharField(source="candidate.current_designation", read_only=True)
    candidate_experience = serializers.DecimalField(
        source="candidate.total_experience_years", max_digits=4, decimal_places=1, read_only=True
    )
    candidate_city = serializers.CharField(source="candidate.city", read_only=True)
    resume_download_url = serializers.SerializerMethodField()
    photo_download_url = serializers.SerializerMethodField()
    status_history = ApplicationStatusHistorySerializer(many=True, read_only=True)

    class Meta:
        model = JobApplication
        fields = [
            "id",
            "reference_id",
            "job",
            "job_title",
            "job_slug",
            "organisation_name",
            "candidate",
            "candidate_name",
            "candidate_email",
            "candidate_mobile",
            "candidate_designation",
            "candidate_experience",
            "candidate_city",
            "resume",
            "resume_download_url",
            "candidate_photo",
            "photo_download_url",
            "cover_note",
            "personal_info",
            "screening_answers",
            "additional_info",
            "declaration_accepted",
            "status",
            "employer_notes",
            "viewed_at",
            "applied_at",
            "updated_at",
            "status_history",
        ]
        read_only_fields = ["reference_id", "candidate", "status", "viewed_at", "applied_at", "updated_at"]

    def get_resume_download_url(self, obj):
        if obj.resume_id:
            return f"/api/v1/documents/{obj.resume_id}/download/"
        return None

    def get_photo_download_url(self, obj):
        if obj.candidate_photo_id:
            return f"/api/v1/documents/{obj.candidate_photo_id}/download/"
        return None


class EmployerApplicantDetailSerializer(JobApplicationSerializer):
    candidate_profile = CandidateProfileSerializer(source="candidate", read_only=True)

    class Meta(JobApplicationSerializer.Meta):
        fields = JobApplicationSerializer.Meta.fields + ["candidate_profile"]


ADMIN_STATUS_TRANSITIONS = {
    JobApplication.Status.SUBMITTED: [
        JobApplication.Status.VIEWED,
        JobApplication.Status.SHORTLISTED,
        JobApplication.Status.INTERVIEW,
        JobApplication.Status.REJECTED,
    ],
    JobApplication.Status.VIEWED: [
        JobApplication.Status.SHORTLISTED,
        JobApplication.Status.INTERVIEW,
        JobApplication.Status.OFFERED,
        JobApplication.Status.REJECTED,
    ],
    JobApplication.Status.SHORTLISTED: [
        JobApplication.Status.INTERVIEW,
        JobApplication.Status.OFFERED,
        JobApplication.Status.REJECTED,
    ],
    JobApplication.Status.INTERVIEW: [
        JobApplication.Status.OFFERED,
        JobApplication.Status.HIRED,
        JobApplication.Status.REJECTED,
    ],
    JobApplication.Status.OFFERED: [
        JobApplication.Status.HIRED,
        JobApplication.Status.REJECTED,
    ],
    JobApplication.Status.HIRED: [],
    JobApplication.Status.REJECTED: [
        JobApplication.Status.VIEWED,
        JobApplication.Status.SHORTLISTED,
    ],
    JobApplication.Status.WITHDRAWN: [],
}


class AdminApplicationDetailSerializer(JobApplicationSerializer):
    candidate_profile = CandidateProfileSerializer(source="candidate", read_only=True)
    job_detail = serializers.SerializerMethodField()
    resume_meta = serializers.SerializerMethodField()
    photo_meta = serializers.SerializerMethodField()
    documents = serializers.SerializerMethodField()
    resolved_questions = serializers.SerializerMethodField()
    allowed_status_transitions = serializers.SerializerMethodField()

    class Meta(JobApplicationSerializer.Meta):
        fields = JobApplicationSerializer.Meta.fields + [
            "candidate_profile",
            "job_detail",
            "resume_meta",
            "photo_meta",
            "documents",
            "resolved_questions",
            "allowed_status_transitions",
        ]

    def get_job_detail(self, obj):
        job = obj.job
        return {
            "id": str(job.id),
            "title": job.title,
            "slug": job.slug,
            "track": job.track,
            "category_name": job.category_name,
            "subject_or_department": job.subject_or_department,
            "city": job.city,
            "state": job.state,
            "country": job.country,
            "organisation_name": job.organisation.name if job.organisation else "",
            "employment_type": job.employment_type,
            "work_mode": job.work_mode,
            "min_experience_years": job.min_experience_years,
            "max_experience_years": job.max_experience_years,
            "qualification_required": job.qualification_required,
        }

    def _serialize_doc_meta(self, doc, app_id, is_resume=False):
        if not doc:
            return None
        content_type, _ = mimetypes.guess_type(doc.original_filename or "")
        download_url = (
            f"/api/v1/applications/admin-list/{app_id}/resume/download/"
            if is_resume
            else f"/api/v1/applications/admin-list/{app_id}/documents/{doc.id}/download/"
        )
        return {
            "id": str(doc.id),
            "doc_type": doc.doc_type,
            "title": doc.title,
            "original_filename": doc.original_filename,
            "file_size": doc.file_size,
            "content_type": content_type or "application/octet-stream",
            "is_primary_resume": doc.is_primary_resume,
            "uploaded_at": doc.uploaded_at.isoformat() if doc.uploaded_at else None,
            "download_url": download_url,
            "preview_url": f"{download_url}?preview=1",
        }

    def get_resume_meta(self, obj):
        return self._serialize_doc_meta(obj.resume, obj.id, is_resume=True)

    def get_photo_meta(self, obj):
        return self._serialize_doc_meta(obj.candidate_photo, obj.id, is_resume=False)

    def get_documents(self, obj):
        docs = obj.candidate.documents.all()
        return [
            self._serialize_doc_meta(doc, obj.id, is_resume=(obj.resume_id == doc.id))
            for doc in docs
        ]

    def get_resolved_questions(self, obj):
        raw_questions = obj.job.application_questions or []
        answers = obj.screening_answers or {}
        resolved = []
        used_keys = set()

        for idx, q in enumerate(raw_questions):
            if isinstance(q, str):
                qid = f"q_{idx}"
                label = q
                qtype = "text"
            elif isinstance(q, dict):
                qid = q.get("id") or f"q_{idx}"
                label = q.get("label") or f"Question {idx + 1}"
                qtype = q.get("type") or "text"
            else:
                continue
            used_keys.add(qid)
            used_keys.add(f"{qid}_doc_id")
            val = answers.get(qid)
            doc_id = answers.get(f"{qid}_doc_id")
            resolved.append(
                {
                    "id": qid,
                    "label": label,
                    "type": qtype,
                    "answer": val,
                    "document_id": doc_id,
                    "download_url": (
                        f"/api/v1/applications/admin-list/{obj.id}/documents/{doc_id}/download/"
                        if doc_id
                        else None
                    ),
                }
            )

        # Preserve any orphaned answers even if admin later modified job questions
        for key, val in answers.items():
            if key in used_keys or key.endswith("_doc_id"):
                continue
            doc_id = answers.get(f"{key}_doc_id")
            resolved.append(
                {
                    "id": key,
                    "label": key.replace("_", " ").title(),
                    "type": "file" if doc_id else "text",
                    "answer": val,
                    "document_id": doc_id,
                    "download_url": (
                        f"/api/v1/applications/admin-list/{obj.id}/documents/{doc_id}/download/"
                        if doc_id
                        else None
                    ),
                }
            )

        return resolved

    def get_allowed_status_transitions(self, obj):
        return ADMIN_STATUS_TRANSITIONS.get(obj.status, [])


class SavedJobSerializer(serializers.ModelSerializer):
    job_detail = JobSerializer(source="job", read_only=True)

    class Meta:
        model = SavedJob
        fields = ["id", "job", "job_detail", "saved_at"]
        read_only_fields = ["candidate", "saved_at"]
