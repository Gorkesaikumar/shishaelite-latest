from django.db import migrations


def _build_responsibilities(classes_taught, subjects_taught, reason_for_leaving):
    parts = []
    if classes_taught:
        classes = [str(c).strip() for c in classes_taught if str(c).strip()]
        if classes:
            parts.append(f"Classes taught: {', '.join(classes)}")
    if subjects_taught:
        subjects = [str(s).strip() for s in subjects_taught if str(s).strip()]
        if subjects:
            parts.append(f"Subjects taught: {', '.join(subjects)}")
    if reason_for_leaving and str(reason_for_leaving).strip():
        parts.append(f"Reason for leaving: {str(reason_for_leaving).strip()}")
    return "\n".join(parts)


def backfill_registration_experiences(apps, schema_editor):
    CandidateProfile = apps.get_model("candidates", "CandidateProfile")
    CandidateExperience = apps.get_model("candidates", "CandidateExperience")
    CandidateDocument = apps.get_model("candidates", "CandidateDocument")

    profiles = CandidateProfile.objects.select_related("user").filter(
        candidate_category="EXPERIENCED"
    )
    for profile in profiles:
        if CandidateExperience.objects.filter(candidate_id=profile.id).exists():
            continue
        employer = (profile.previous_institution or "").strip()
        role = (profile.previous_designation or "").strip()
        # Only backfill when real employer and designation exist; never fabricate data.
        if not employer or not role:
            continue

        CandidateExperience.objects.create(
            candidate_id=profile.id,
            employer_name=employer,
            role_title=role,
            start_date=None,
            end_date=None,
            is_current=False,
            employment_type="FULL_TIME",
            responsibilities=_build_responsibilities(
                profile.classes_previously_taught,
                profile.subjects_previously_taught,
                profile.reason_for_leaving,
            ),
        )

        # Recompute completeness score using the exact same rules
        score = 15
        if profile.user.is_email_verified or profile.user.is_mobile_verified:
            score += 10
        if profile.current_designation:
            score += 10
        if profile.city and profile.state:
            score += 5
        if profile.teaching_subjects or profile.job_skills or profile.skills.exists():
            score += 15
        if profile.preferred_locations:
            score += 10
        if profile.educations.exists():
            score += 15
        score += 10  # Valid persisted experience record now exists
        if CandidateDocument.objects.filter(candidate_id=profile.id, doc_type="RESUME").exists():
            score += 10
        score = min(score, 100)
        if profile.completeness_score != score:
            profile.completeness_score = score
            profile.save(update_fields=["completeness_score"])


class Migration(migrations.Migration):

    dependencies = [
        ("candidates", "0006_alter_candidateexperience_options_and_more"),
    ]

    operations = [
        migrations.RunPython(backfill_registration_experiences, migrations.RunPython.noop),
    ]
