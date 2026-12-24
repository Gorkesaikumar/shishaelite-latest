from .models import CandidateProfile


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

    if profile.city and profile.state:
        score += 5
    else:
        missing_fields.append("Add current city & state (+5%)")

    if profile.teaching_subjects or profile.job_skills or profile.skills.exists():
        score += 15
    else:
        missing_fields.append("Add subjects or skills (+15%)")

    if profile.preferred_locations:
        score += 10
    else:
        missing_fields.append("Add preferred job locations (+10%)")

    if profile.educations.exists():
        score += 15
    else:
        missing_fields.append("Add academic qualification (+15%)")

    if profile.experiences.exists() or float(profile.total_experience_years or 0) == 0:
        score += 10
    else:
        missing_fields.append("Add work experience (+10%)")

    if profile.documents.filter(doc_type="RESUME").exists():
        score += 10
    else:
        missing_fields.append("Upload your primary resume (+10%)")

    score = min(score, 100)
    if profile.completeness_score != score:
        profile.completeness_score = score
        profile.save(update_fields=["completeness_score"])

    return {"score": score, "missing_fields": missing_fields}


def recalculate_completeness(profile: CandidateProfile) -> int:
    return get_completion_details(profile)["score"]
