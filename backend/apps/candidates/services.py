from .models import CandidateDocument, CandidateProfile


def build_registration_experience_responsibilities(
    classes_taught=None,
    subjects_taught=None,
    reason_for_leaving: str = "",
) -> str:
    """Format real registration-submitted teaching summary details without fabricating data."""
    parts = []
    if classes_taught:
        classes = [str(c).strip() for c in classes_taught if str(c).strip()]
        if classes:
            parts.append(f"Classes taught: {', '.join(classes)}")
    if subjects_taught:
        subjects = [str(s).strip() for s in subjects_taught if str(s).strip()]
        if subjects:
            parts.append(f"Subjects taught: {', '.join(subjects)}")
    if reason_for_leaving and reason_for_leaving.strip():
        parts.append(f"Reason for leaving: {reason_for_leaving.strip()}")
    return "\n".join(parts)


def get_completion_details(profile: CandidateProfile) -> dict:
    score = 15  # Account created
    missing_fields = []

    if profile.user.is_email_verified or profile.user.is_mobile_verified:
        score += 10
    else:
        missing_fields.append("Verify email or mobile number (+10%)")

    if profile.current_designation:
        score += 10
    else:
        missing_fields.append("Add current designation (+10%)")

    personal_done = bool(profile.user.full_name and profile.city and profile.state)
    if profile.city and profile.state:
        score += 5
    else:
        missing_fields.append("Add current city & state (+5%)")

    skills_done = bool(
        profile.teaching_subjects or profile.job_skills or profile.skills.exists()
    )
    if skills_done:
        score += 15
    else:
        missing_fields.append("Add subjects or skills (+15%)")

    if profile.preferred_locations:
        score += 10
    else:
        missing_fields.append("Add preferred job locations (+10%)")

    educations_done = profile.educations.exists()
    if educations_done:
        score += 15
    else:
        missing_fields.append("Add academic qualification (+15%)")

    # Experience completeness:
    # - Complete if one or more persisted CandidateExperience records exist.
    # - Also preserve fresher business rule: candidates explicitly marked FRESHER,
    #   or legacy candidates without a category and with 0 experience years, do not
    #   need an employment record.
    # - Never mark Experience Complete merely because total_experience_years > 0.
    has_experience_records = profile.experiences.exists()
    is_fresher = profile.candidate_category == CandidateProfile.CandidateCategory.FRESHER or (
        not profile.candidate_category and float(profile.total_experience_years or 0) == 0
    )
    experiences_done = has_experience_records or is_fresher
    if experiences_done:
        score += 10
    else:
        missing_fields.append("Add work experience (+10%)")

    resume_done = profile.documents.filter(doc_type=CandidateDocument.DocType.RESUME).exists()
    if resume_done:
        score += 10
    else:
        missing_fields.append("Upload your primary resume (+10%)")

    score = min(score, 100)
    if profile.completeness_score != score:
        profile.completeness_score = score
        profile.save(update_fields=["completeness_score"])

    sections = [
        {
            "key": "personal",
            "label": "Personal Information",
            "status": "Complete" if personal_done else "Incomplete",
        },
        {
            "key": "education",
            "label": "Education",
            "status": "Complete" if educations_done else "Missing",
        },
        {
            "key": "experience",
            "label": "Experience",
            "status": "Complete" if experiences_done else "Incomplete",
        },
        {
            "key": "skills",
            "label": "Skills",
            "status": "Complete" if skills_done else "Missing",
        },
        {
            "key": "resume",
            "label": "Resume",
            "status": "Complete" if resume_done else "Missing",
        },
    ]

    return {
        "score": score,
        "missing_fields": missing_fields,
        "sections": sections,
    }


def recalculate_completeness(profile: CandidateProfile) -> int:
    return get_completion_details(profile)["score"]
