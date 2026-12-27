import csv
import json
from io import BytesIO

from django.db import transaction
from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import User
from apps.accounts.serializers import UserSerializer
from apps.audit.services import log_audit_event
from common.permissions import IsCandidate, IsPlatformStaff, has_admin_permission
from .constants import (
    CLASSES_TAUGHT_OPTIONS,
    COMMON_LANGUAGES,
    CONSENT_TEXTS,
    CONSENT_VERSION,
    CURRICULUM_OPTIONS,
    ELIGIBILITY_CERTIFICATE_OPTIONS,
    EXPERIENCE_RANGE_OPTIONS,
    GENDER_OPTIONS,
    HIGHEST_QUALIFICATION_OPTIONS,
    INDIAN_STATES,
    JOINING_AVAILABILITY_OPTIONS,
    MAX_AREAS_PER_CITY,
    MAX_PREFERRED_CITIES,
    MAX_RESUME_SIZE_BYTES,
    OPPORTUNITY_OPTIONS,
    PREVIOUS_DESIGNATION_OPTIONS,
    RELOCATION_OPTIONS,
    SUBJECT_OPTIONS,
    TEACHING_QUALIFICATION_STATUS_OPTIONS,
)
from .models import (
    Area,
    CandidateActivityLog,
    CandidateConsent,
    CandidateDocument,
    CandidateEducation,
    CandidateExperience,
    CandidateLocationPreference,
    CandidateProfile,
    CandidateSequence,
    CandidateStatusHistory,
    CareerPreference,
    City,
    EligibilityCertificate,
    RecruiterNote,
    TeachingQualification,
)
from .services import build_registration_experience_responsibilities, recalculate_completeness
from .teacher_registration_serializers import (
    AreaSerializer,
    CandidateActivityLogSerializer,
    CandidateConsentSerializer,
    CandidateLocationPreferenceReadSerializer,
    CandidateStatusHistorySerializer,
    CareerPreferenceSerializer,
    CitySerializer,
    EligibilityCertificateSerializer,
    RecruiterNoteSerializer,
    TeacherRegistrationSerializer,
    TeachingQualificationSerializer,
    normalize_indian_mobile,
    validate_pdf_resume,
)


def _client_ip(request) -> str | None:
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    if xff:
        return xff.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def _infer_primary_track(opportunities: list[str]) -> str:
    joined = " ".join(opportunities).lower()
    if any(k in joined for k in ("principal", "vice principal", "hod", "coordinator")):
        return CandidateProfile.Track.LEADERSHIP
    if "administration" in joined or "counsellor" in joined:
        return CandidateProfile.Track.NON_TEACHING
    return CandidateProfile.Track.TEACHING


class RegistrationOptionsView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response(
            {
                "consent_version": CONSENT_VERSION,
                "consent_texts": CONSENT_TEXTS,
                "genders": [{"value": k, "label": v} for k, v in GENDER_OPTIONS],
                "experience_ranges": EXPERIENCE_RANGE_OPTIONS,
                "previous_designations": PREVIOUS_DESIGNATION_OPTIONS,
                "classes_taught": CLASSES_TAUGHT_OPTIONS,
                "highest_qualifications": HIGHEST_QUALIFICATION_OPTIONS,
                "teaching_qualification_statuses": TEACHING_QUALIFICATION_STATUS_OPTIONS,
                "eligibility_certificates": ELIGIBILITY_CERTIFICATE_OPTIONS,
                "opportunities": OPPORTUNITY_OPTIONS,
                "subjects": SUBJECT_OPTIONS,
                "curricula": CURRICULUM_OPTIONS,
                "relocation_options": [{"value": k, "label": v} for k, v in RELOCATION_OPTIONS],
                "joining_availability": JOINING_AVAILABILITY_OPTIONS,
                "languages": COMMON_LANGUAGES,
                "indian_states": INDIAN_STATES,
                "workflow_statuses": [
                    {"value": k, "label": v} for k, v in CandidateProfile.WorkflowStatus.choices
                ],
                "limits": {
                    "max_preferred_cities": MAX_PREFERRED_CITIES,
                    "max_areas_per_city": MAX_AREAS_PER_CITY,
                    "max_resume_size_bytes": MAX_RESUME_SIZE_BYTES,
                },
            }
        )


class CityListView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        search = (request.query_params.get("search") or "").strip()
        qs = City.objects.filter(is_active=True).annotate(
            areas_count=Count("areas", filter=Q(areas__is_active=True))
        )
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(state__icontains=search))
        return Response(CitySerializer(qs, many=True).data)


class CityAreasView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, city_id):
        city = City.objects.filter(id=city_id, is_active=True).first()
        if not city:
            return Response({"detail": "City not found."}, status=status.HTTP_404_NOT_FOUND)
        search = (request.query_params.get("search") or "").strip()
        qs = city.areas.filter(is_active=True)
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(zone__icontains=search))
        return Response(AreaSerializer(qs, many=True).data)


class CheckDuplicateView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        email = (request.query_params.get("email") or "").strip().lower()
        mobile = normalize_indian_mobile(request.query_params.get("mobile") or "")

        email_exists = bool(email and User.objects.filter(email__iexact=email).exists())
        mobile_exists = bool(
            mobile and len(mobile) == 10 and User.objects.filter(mobile_number=mobile).exists()
        )
        return Response(
            {
                "email_exists": email_exists,
                "mobile_exists": mobile_exists,
                "duplicate": email_exists or mobile_exists,
            }
        )


class TeacherRegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        raw_payload = request.data.get("payload")
        if raw_payload and isinstance(raw_payload, str):
            try:
                data = json.loads(raw_payload)
            except json.JSONDecodeError:
                return Response(
                    {"detail": "Invalid JSON payload."}, status=status.HTTP_400_BAD_REQUEST
                )
        else:
            data = dict(request.data)

        serializer = TeacherRegistrationSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        v = serializer.validated_data

        resume_file = request.FILES.get("resume")
        validate_pdf_resume(resume_file)

        ip_address = _client_ip(request)
        now = timezone.now()

        with transaction.atomic():
            candidate_code = CandidateSequence.next_candidate_code()

            user = User.objects.create_user(
                email=v["email"],
                password=v["password"],
                full_name=v["full_name"].strip(),
                mobile_number=v["mobile_number"],
                role=User.Role.CANDIDATE,
                consent_accepted=True,
                consent_accepted_at=now,
            )

            opportunities = v["opportunities_interested_in"]
            primary_track = _infer_primary_track(opportunities)

            exp_years = 0
            if v["candidate_category"] == CandidateProfile.CandidateCategory.EXPERIENCED:
                exp_map = {
                    "Less than 1 year": 0.5,
                    "1–2 years": 1.5,
                    "3–5 years": 4.0,
                    "6–10 years": 8.0,
                    "10+ years": 10.0,
                }
                exp_years = exp_map.get(v["total_experience_range"], 1.0)

            selected_city_names = []
            for loc in v["location_preferences"]:
                if loc.get("city_id"):
                    c = City.objects.filter(id=loc["city_id"]).first()
                    if c:
                        selected_city_names.append(c.name)
                elif (loc.get("other_city_name") or "").strip():
                    selected_city_names.append(loc["other_city_name"].strip())

            profile = CandidateProfile.objects.create(
                user=user,
                candidate_code=candidate_code,
                primary_category=primary_track,
                candidate_category=v["candidate_category"],
                date_of_birth=v["date_of_birth"],
                gender=v["gender"],
                whatsapp_number=v["whatsapp_number"],
                linkedin_url=v.get("linkedin_url") or "",
                city=v["current_city"].strip(),
                state=v["current_state"].strip(),
                status=CandidateProfile.WorkflowStatus.REGISTERED,
                total_experience_years=exp_years,
                total_experience_range=v.get("total_experience_range") or "",
                previous_institution=v.get("previous_institution") or "",
                previous_designation=v.get("previous_designation") or "",
                current_designation=v.get("previous_designation") or "",
                current_employer=v.get("previous_institution") or "",
                classes_previously_taught=v.get("classes_previously_taught") or [],
                subjects_previously_taught=v.get("subjects_previously_taught") or [],
                last_drawn_salary=v.get("last_drawn_salary"),
                reason_for_leaving=v.get("reason_for_leaving") or "",
                teaching_subjects=v["preferred_subjects"],
                grade_levels=v.get("classes_previously_taught") or [],
                curriculum_boards=v["preferred_curricula"],
                languages_known=v["languages_known"],
                preferred_locations=selected_city_names,
                preferred_role=opportunities[0] if opportunities else "",
                willing_to_relocate=v["willing_to_relocate"] in ("YES", "DEPENDS"),
                expected_salary_amount=v["expected_monthly_salary"],
                availability_status=v["joining_availability"],
                consent_employer_access=True,
            )

            # Persist real previous experience record for Experienced candidates (without fabricating dates)
            if (
                v["candidate_category"] == CandidateProfile.CandidateCategory.EXPERIENCED
                and (v.get("previous_institution") or "").strip()
                and (v.get("previous_designation") or "").strip()
            ):
                CandidateExperience.objects.create(
                    candidate=profile,
                    employer_name=v["previous_institution"].strip(),
                    role_title=v["previous_designation"].strip(),
                    start_date=None,
                    end_date=None,
                    is_current=False,
                    employment_type="FULL_TIME",
                    responsibilities=build_registration_experience_responsibilities(
                        classes_taught=v.get("classes_previously_taught") or [],
                        subjects_taught=v.get("subjects_previously_taught") or [],
                        reason_for_leaving=v.get("reason_for_leaving") or "",
                    ),
                )

            # Shared Education Record
            CandidateEducation.objects.create(
                candidate=profile,
                highest_qualification=v["highest_qualification"],
                qualification=v["degree_and_specialization"],
                institution=v["university_name"],
                completion_year=v["passing_year"],
                subject_specialisation=v["degree_and_specialization"],
                marks_value=v["marks_value"],
                marks_scale=v["marks_scale"],
                pg_degree=v.get("pg_degree") or "",
                pg_specialization=v.get("pg_specialization") or "",
                pg_institution=v.get("pg_institution") or "",
                pg_year=v.get("pg_year"),
                additional_certifications=v.get("additional_certifications") or "",
                is_teacher_training=False,
            )

            # Consolidated Teaching Qualification
            TeachingQualification.objects.create(
                candidate=profile,
                qualification_status=v["teaching_qualification_status"],
                qualification_name=v.get("teaching_qualification_name") or "",
                institution=v.get("teaching_qualification_institution") or "",
                completion_year=v.get("teaching_qualification_year"),
            )

            # Eligibility Certificates
            cert_details = v.get("eligibility_certificate_details") or {}
            for cert_type in v["eligibility_certificates"]:
                detail = cert_details.get(cert_type, {}) if isinstance(cert_details, dict) else {}
                EligibilityCertificate.objects.create(
                    candidate=profile,
                    certificate_type=cert_type,
                    subject=str(detail.get("subject", ""))[:120],
                    year=int(detail["year"]) if str(detail.get("year", "")).isdigit() else None,
                    score_or_validity=str(detail.get("score_or_validity", ""))[:120],
                    other_details=str(detail.get("other_details", "")),
                )

            # Career Preferences (shared once)
            CareerPreference.objects.create(
                candidate=profile,
                opportunities_interested_in=opportunities,
                preferred_subjects=v["preferred_subjects"],
                preferred_curricula=v["preferred_curricula"],
                willing_to_relocate=v["willing_to_relocate"],
                expected_monthly_salary=v["expected_monthly_salary"],
                joining_availability=v["joining_availability"],
                languages_known=v["languages_known"],
                additional_info=v.get("additional_info") or "",
            )

            # Structured City + Area Location Preferences
            for order, loc in enumerate(v["location_preferences"], start=1):
                city_obj = City.objects.filter(id=loc["city_id"]).first() if loc.get("city_id") else None
                lp = CandidateLocationPreference.objects.create(
                    candidate=profile,
                    city=city_obj,
                    other_city_name=(loc.get("other_city_name") or "").strip(),
                    any_area=bool(loc.get("any_area")),
                    other_area_text=(loc.get("other_area_text") or "").strip(),
                    priority_order=order,
                )
                if not lp.any_area and loc.get("area_ids") and city_obj:
                    valid_areas = Area.objects.filter(
                        id__in=loc["area_ids"], city=city_obj, is_active=True
                    )
                    lp.areas.set(valid_areas)

            # Secure Resume Upload (private storage, PDF only)
            CandidateDocument.objects.create(
                candidate=profile,
                doc_type=CandidateDocument.DocType.RESUME,
                title=f"Resume - {user.full_name}",
                file=resume_file,
                original_filename=resume_file.name,
                file_size=resume_file.size,
                content_type="application/pdf",
                version=1,
                is_primary_resume=True,
            )

            # Consent Records with exact text, version, timestamp & IP
            for consent_type in ("DECLARATION", "RECRUITMENT_PROCESSING", "CONTACT_PERMISSION"):
                CandidateConsent.objects.create(
                    candidate=profile,
                    consent_type=consent_type,
                    consent_text=CONSENT_TEXTS[consent_type],
                    consent_version=CONSENT_VERSION,
                    accepted=True,
                    accepted_at=now,
                    ip_address=ip_address,
                )

            # Initial Status History + Activity Log
            CandidateStatusHistory.objects.create(
                candidate=profile,
                previous_status="",
                new_status=CandidateProfile.WorkflowStatus.REGISTERED,
                changed_by=user,
                reason="Initial Teacher Talent Network registration submitted.",
            )
            CandidateActivityLog.objects.create(
                candidate=profile,
                actor=user,
                action="REGISTRATION_SUBMITTED",
                summary=f"Registered as {v['candidate_category'].title()} candidate ({candidate_code}).",
            )

            recalculate_completeness(profile)

        log_audit_event(
            actor=user,
            action="TEACHER_REGISTERED",
            target_type="CandidateProfile",
            target_id=str(profile.id),
            metadata={"candidate_code": candidate_code, "category": v["candidate_category"]},
        )

        # Issue portal JWT tokens so the candidate is seamlessly signed in
        refresh = RefreshToken.for_user(user)
        refresh["portal"] = "candidate"
        access = refresh.access_token
        access["portal"] = "candidate"

        return Response(
            {
                "message": (
                    "Your registration has been successfully submitted to the ShikshaElite "
                    "Teacher Talent Network. Your profile will be reviewed by our recruitment "
                    "team, and we may contact you regarding suitable opportunities."
                ),
                "candidate_id": candidate_code,
                "candidate_uuid": str(profile.id),
                "full_name": user.full_name,
                "registered_at": now.isoformat(),
                "access": str(access),
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


class MyTalentProfileView(APIView):
    permission_classes = [IsCandidate]

    def get(self, request):
        profile = CandidateProfile.objects.select_related("user").filter(user=request.user).first()
        if not profile:
            return Response({"detail": "Profile not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(
            {
                "candidate_code": profile.candidate_code,
                "candidate_category": profile.candidate_category,
                "status": profile.status,
                "teaching_qualification": TeachingQualificationSerializer(
                    profile.teaching_qualification
                ).data
                if hasattr(profile, "teaching_qualification")
                else None,
                "eligibility_certificates": EligibilityCertificateSerializer(
                    profile.eligibility_certificates.all(), many=True
                ).data,
                "career_preference": CareerPreferenceSerializer(profile.career_preference).data
                if hasattr(profile, "career_preference")
                else None,
                "location_preferences": CandidateLocationPreferenceReadSerializer(
                    profile.location_preferences.prefetch_related("areas").select_related("city"),
                    many=True,
                ).data,
                "consents": CandidateConsentSerializer(profile.consents.all(), many=True).data,
            }
        )


class WithdrawConsentView(APIView):
    permission_classes = [IsCandidate]

    def post(self, request):
        consent_type = request.data.get("consent_type")
        if consent_type not in dict(CandidateConsent.ConsentType.choices):
            return Response({"detail": "Invalid consent type."}, status=status.HTTP_400_BAD_REQUEST)
        profile = CandidateProfile.objects.filter(user=request.user).first()
        if not profile:
            return Response({"detail": "Profile not found."}, status=status.HTTP_404_NOT_FOUND)
        consent = profile.consents.filter(consent_type=consent_type, withdrawn_at__isnull=True).first()
        if not consent:
            return Response({"detail": "No active consent found."}, status=status.HTTP_404_NOT_FOUND)
        consent.withdrawn_at = timezone.now()
        consent.accepted = False
        consent.save(update_fields=["withdrawn_at", "accepted"])
        CandidateActivityLog.objects.create(
            candidate=profile,
            actor=request.user,
            action="CONSENT_WITHDRAWN",
            summary=f"Withdrew consent: {consent_type}.",
        )
        return Response(CandidateConsentSerializer(consent).data)


# -------------------- ADMIN / RECRUITER MANAGEMENT --------------------


class AdminCityViewSet(viewsets.ModelViewSet):
    queryset = City.objects.annotate(areas_count=Count("areas")).all()
    serializer_class = CitySerializer
    permission_classes = [has_admin_permission("candidates.manage")]
    search_fields = ["name", "state"]
    filterset_fields = ["is_active", "is_featured", "state"]


class AdminAreaViewSet(viewsets.ModelViewSet):
    queryset = Area.objects.select_related("city").all()
    serializer_class = AreaSerializer
    permission_classes = [has_admin_permission("candidates.manage")]
    search_fields = ["name", "zone", "city__name"]
    filterset_fields = ["city", "is_active"]


class AdminCandidateStatusView(APIView):
    permission_classes = [has_admin_permission("candidates.manage")]

    def post(self, request, pk):
        profile = CandidateProfile.objects.filter(id=pk).first()
        if not profile:
            return Response({"detail": "Candidate not found."}, status=status.HTTP_404_NOT_FOUND)
        new_status = request.data.get("status")
        reason = (request.data.get("reason") or "").strip()
        if new_status not in dict(CandidateProfile.WorkflowStatus.choices):
            return Response({"detail": "Invalid status value."}, status=status.HTTP_400_BAD_REQUEST)
        previous_status = profile.status
        profile.status = new_status
        profile.save(update_fields=["status", "updated_at"])
        history = CandidateStatusHistory.objects.create(
            candidate=profile,
            previous_status=previous_status,
            new_status=new_status,
            changed_by=request.user,
            reason=reason,
        )
        CandidateActivityLog.objects.create(
            candidate=profile,
            actor=request.user,
            action="STATUS_CHANGED",
            summary=f"Status changed from {previous_status} to {new_status}.",
            metadata={"reason": reason},
        )
        log_audit_event(
            actor=request.user,
            action="CANDIDATE_STATUS_CHANGED",
            target_type="CandidateProfile",
            target_id=str(profile.id),
            metadata={"from": previous_status, "to": new_status, "reason": reason},
        )
        return Response(CandidateStatusHistorySerializer(history).data)


class AdminCandidateNotesView(APIView):
    permission_classes = [IsPlatformStaff]

    def get(self, request, pk):
        profile = CandidateProfile.objects.filter(id=pk).first()
        if not profile:
            return Response({"detail": "Candidate not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(
            {
                "notes": RecruiterNoteSerializer(profile.recruiter_notes.all(), many=True).data,
                "status_history": CandidateStatusHistorySerializer(
                    profile.status_history.all(), many=True
                ).data,
                "activity_logs": CandidateActivityLogSerializer(
                    profile.activity_logs.all()[:50], many=True
                ).data,
            }
        )

    def post(self, request, pk):
        profile = CandidateProfile.objects.filter(id=pk).first()
        if not profile:
            return Response({"detail": "Candidate not found."}, status=status.HTTP_404_NOT_FOUND)
        serializer = RecruiterNoteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        note = serializer.save(candidate=profile, author=request.user)
        CandidateActivityLog.objects.create(
            candidate=profile,
            actor=request.user,
            action="RECRUITER_NOTE_ADDED",
            summary="Added internal recruiter note.",
        )
        return Response(RecruiterNoteSerializer(note).data, status=status.HTTP_201_CREATED)


class AdminCandidateCommunicationLogView(APIView):
    permission_classes = [IsPlatformStaff]

    def post(self, request, pk):
        profile = CandidateProfile.objects.filter(id=pk).first()
        if not profile:
            return Response({"detail": "Candidate not found."}, status=status.HTTP_404_NOT_FOUND)
        channel = (request.data.get("channel") or "").upper()
        if channel not in ("CALL", "WHATSAPP", "EMAIL"):
            return Response({"detail": "Invalid channel."}, status=status.HTTP_400_BAD_REQUEST)
        summary = request.data.get("summary") or f"Initiated {channel.title()} outreach."
        log = CandidateActivityLog.objects.create(
            candidate=profile,
            actor=request.user,
            action=f"COMMUNICATION_{channel}",
            summary=summary[:255],
        )
        return Response(CandidateActivityLogSerializer(log).data, status=status.HTTP_201_CREATED)


class AdminCandidateExportView(APIView):
    permission_classes = [has_admin_permission("reports.export")]

    def get(self, request):
        qs = (
            CandidateProfile.objects.select_related("user")
            .prefetch_related("educations", "location_preferences__city")
            .order_by("-updated_at")
        )
        category = request.query_params.get("candidate_category")
        status_filter = request.query_params.get("status")
        if category:
            qs = qs.filter(candidate_category=category)
        if status_filter:
            qs = qs.filter(status=status_filter)

        headers = [
            "Candidate ID",
            "Full Name",
            "Category",
            "Email",
            "Mobile",
            "WhatsApp",
            "Current City",
            "Current State",
            "Experience Range",
            "Preferred Subjects",
            "Preferred Locations",
            "Expected Salary (INR)",
            "Joining Availability",
            "Status",
            "Registered At",
        ]

        rows = []
        for c in qs:
            rows.append(
                [
                    c.candidate_code or "",
                    c.user.full_name,
                    c.candidate_category or "",
                    c.user.email,
                    c.user.mobile_number,
                    c.whatsapp_number,
                    c.city,
                    c.state,
                    c.total_experience_range or str(c.total_experience_years),
                    ", ".join(c.teaching_subjects or []),
                    ", ".join(c.preferred_locations or []),
                    c.expected_salary_amount or "",
                    c.availability_status,
                    c.status,
                    c.user.date_joined.strftime("%Y-%m-%d %H:%M"),
                ]
            )

        log_audit_event(
            actor=request.user,
            action="CANDIDATES_EXPORTED",
            target_type="CandidateProfile",
            target_id="bulk",
            metadata={"count": len(rows)},
        )

        # Prefer Excel (.xlsx) via openpyxl if available; fallback to CSV
        try:
            import openpyxl

            wb = openpyxl.Workbook()
            ws = wb.active
            ws.title = "Candidates"
            ws.append(headers)
            for row in rows:
                ws.append(row)
            buf = BytesIO()
            wb.save(buf)
            buf.seek(0)
            resp = HttpResponse(
                buf.getvalue(),
                content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
            resp["Content-Disposition"] = 'attachment; filename="shikshaelite-candidates.xlsx"'
            return resp
        except ImportError:
            resp = HttpResponse(content_type="text/csv")
            resp["Content-Disposition"] = 'attachment; filename="shikshaelite-candidates.csv"'
            writer = csv.writer(resp)
            writer.writerow(headers)
            writer.writerows(rows)
            return resp
