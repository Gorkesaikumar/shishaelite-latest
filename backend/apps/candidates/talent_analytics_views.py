import logging
from collections import Counter
from datetime import datetime, timedelta

from django.db import transaction
from django.db.models import Count, Q
from django.db.models.functions import TruncDay, TruncMonth, TruncWeek, TruncYear
from django.utils import timezone
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.audit.services import log_audit_event
from common.permissions import has_admin_permission
from .models import (
    CandidateDocument,
    CandidateEducation,
    CandidateLocationPreference,
    CandidateProfile,
    CareerPreference,
)

logger = logging.getLogger(__name__)


def _client_ip(request) -> str | None:
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    if xff:
        return xff.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def _cleanup_stored_files(file_refs: list[tuple]) -> None:
    """Safely delete stored candidate document files without failing on missing files."""
    for storage, name in file_refs:
        if not name:
            continue
        try:
            storage.delete(name)
        except Exception as exc:
            logger.warning("Failed to delete candidate file '%s': %s", name, exc)


def _perform_delete_all_candidates(request) -> Response:
    confirm_text = str(request.data.get("confirmText") or request.data.get("confirm_text") or "").strip()
    if confirm_text != "DELETE ALL":
        return Response(
            {"detail": 'Confirmation failed. Please type "DELETE ALL" to delete all candidates.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    with transaction.atomic():
        # Strictly target candidate profiles; never touch Admin, Super Admin, Moderator, Recruiter, or Employer accounts.
        profiles = list(
            CandidateProfile.objects.select_related("user")
            .filter(
                user__role=User.Role.CANDIDATE,
                user__is_superuser=False,
                user__is_staff=False,
            )
        )
        profile_ids = [p.id for p in profiles]
        user_ids = [p.user_id for p in profiles]
        deleted_count = len(profile_ids)

        file_refs = [
            (doc.file.storage, doc.file.name)
            for doc in CandidateDocument.objects.filter(candidate_id__in=profile_ids)
            if doc.file and doc.file.name
        ]

        if profile_ids:
            # Deleting CandidateProfile cascades to applications, saved jobs, educations, experiences,
            # documents, skills, consents, notes, activity logs, status history, job alerts, and talent passport.
            CandidateProfile.objects.filter(id__in=profile_ids).delete()
            # Remove only candidate user accounts (already filtered by role=CANDIDATE, non-staff, non-superuser).
            User.objects.filter(
                id__in=user_ids,
                role=User.Role.CANDIDATE,
                is_superuser=False,
                is_staff=False,
            ).delete()

        log_audit_event(
            actor=request.user,
            action="CANDIDATES_DELETED_ALL",
            target_type="CandidateProfile",
            target_id="ALL",
            metadata={
                "deleted_count": deleted_count,
                "deleted_by_email": getattr(request.user, "email", ""),
                "deleted_by_role": getattr(request.user, "role", ""),
            },
            ip_address=_client_ip(request),
        )

    _cleanup_stored_files(file_refs)
    return Response(
        {
            "deletedCount": deleted_count,
            "deleted_count": deleted_count,
            "message": f"Deleted {deleted_count} candidate record(s).",
        },
        status=status.HTTP_200_OK,
    )


def _date_bounds(request):
    """Parse date_from / date_to query params safely as YYYY-MM-DD."""
    tz = timezone.get_current_timezone()
    raw_from = (request.query_params.get("date_from") or "").strip()
    raw_to = (request.query_params.get("date_to") or "").strip()
    dt_from = None
    dt_to = None
    if raw_from:
        try:
            d = datetime.strptime(raw_from, "%Y-%m-%d").date()
            dt_from = timezone.make_aware(datetime(d.year, d.month, d.day, 0, 0, 0), tz)
        except ValueError:
            pass
    if raw_to:
        try:
            d = datetime.strptime(raw_to, "%Y-%m-%d").date()
            dt_to = timezone.make_aware(datetime(d.year, d.month, d.day, 23, 59, 59), tz)
        except ValueError:
            pass
    return dt_from, dt_to


def _serialize_candidate_row(c: CandidateProfile) -> dict:
    pref_cities = list(c.preferred_locations or [])
    if not pref_cities:
        pref_cities = [
            lp.city.name if lp.city else lp.other_city_name
            for lp in c.location_preferences.all()
            if lp.city or lp.other_city_name
        ]
    return {
        "id": str(c.id),
        "candidate_code": c.candidate_code or "—",
        "full_name": c.user.full_name,
        "email": c.user.email,
        "mobile_number": c.user.mobile_number,
        "whatsapp_number": c.whatsapp_number,
        "candidate_category": c.candidate_category or "UNSPECIFIED",
        "teaching_subjects": c.teaching_subjects or [],
        "city": c.city,
        "state": c.state,
        "preferred_locations": pref_cities,
        "total_experience_range": c.total_experience_range or (
            "Fresher" if c.candidate_category == "FRESHER" else f"{c.total_experience_years} yrs"
        ),
        "expected_salary_amount": c.expected_salary_amount,
        "availability_status": c.availability_status,
        "status": c.status,
        "completeness_score": c.completeness_score,
        "is_active": c.user.is_active,
        "registered_at": c.user.date_joined.isoformat(),
    }


def _apply_candidate_filters(qs, params):
    search = (params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(candidate_code__icontains=search)
            | Q(user__full_name__icontains=search)
            | Q(user__email__icontains=search)
            | Q(user__mobile_number__icontains=search)
            | Q(whatsapp_number__icontains=search)
            | Q(previous_institution__icontains=search)
            | Q(current_employer__icontains=search)
        )

    cat = (params.get("candidate_category") or "").strip().upper()
    if cat in ("FRESHER", "EXPERIENCED"):
        qs = qs.filter(candidate_category=cat)

    st = (params.get("status") or "").strip().upper()
    if st:
        qs = qs.filter(status=st)

    exp_range = (params.get("experience_range") or "").strip()
    if exp_range:
        if exp_range.lower() == "fresher":
            qs = qs.filter(candidate_category="FRESHER")
        else:
            qs = qs.filter(total_experience_range=exp_range)

    city = (params.get("city") or "").strip()
    if city:
        qs = qs.filter(city__icontains=city)

    state = (params.get("state") or "").strip()
    if state:
        qs = qs.filter(state__icontains=state)

    pref_city = (params.get("preferred_city") or "").strip()
    if pref_city:
        qs = qs.filter(
            Q(location_preferences__city__name__icontains=pref_city)
            | Q(location_preferences__other_city_name__icontains=pref_city)
        ).distinct()

    subject = (params.get("subject") or "").strip()
    if subject:
        qs = qs.filter(
            Q(teaching_subjects__icontains=subject)
            | Q(career_preference__preferred_subjects__icontains=subject)
        ).distinct()

    qualification = (params.get("qualification") or "").strip()
    if qualification:
        qs = qs.filter(educations__highest_qualification__icontains=qualification).distinct()

    availability = (params.get("joining_availability") or "").strip()
    if availability:
        qs = qs.filter(
            Q(availability_status__iexact=availability)
            | Q(career_preference__joining_availability__iexact=availability)
        ).distinct()

    relocate = (params.get("willing_to_relocate") or "").strip().lower()
    if relocate in ("true", "yes"):
        qs = qs.filter(willing_to_relocate=True)
    elif relocate in ("false", "no"):
        qs = qs.filter(willing_to_relocate=False)

    min_sal = (params.get("min_salary") or "").strip()
    if min_sal.isdigit():
        qs = qs.filter(expected_salary_amount__gte=int(min_sal))
    max_sal = (params.get("max_salary") or "").strip()
    if max_sal.isdigit():
        qs = qs.filter(expected_salary_amount__lte=int(max_sal))

    return qs


class TalentNetworkOverviewView(APIView):
    permission_classes = [has_admin_permission("candidates.view")]

    def get(self, request):
        now = timezone.localtime(timezone.now())
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        week_start = today_start - timedelta(days=now.weekday())
        month_start = today_start.replace(day=1)
        prev_month_end = month_start - timedelta(seconds=1)
        prev_month_start = prev_month_end.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

        qs = CandidateProfile.objects.select_related("user")
        dt_from, dt_to = _date_bounds(request)
        if dt_from:
            qs = qs.filter(user__date_joined__gte=dt_from)
        if dt_to:
            qs = qs.filter(user__date_joined__lte=dt_to)

        agg = qs.aggregate(
            total=Count("id"),
            today=Count("id", filter=Q(user__date_joined__gte=today_start)),
            this_week=Count("id", filter=Q(user__date_joined__gte=week_start)),
            this_month=Count("id", filter=Q(user__date_joined__gte=month_start)),
            prev_month=Count(
                "id",
                filter=Q(
                    user__date_joined__gte=prev_month_start,
                    user__date_joined__lte=prev_month_end,
                ),
            ),
            fresher=Count("id", filter=Q(candidate_category="FRESHER")),
            experienced=Count("id", filter=Q(candidate_category="EXPERIENCED")),
            verification_pending=Count("id", filter=Q(status="VERIFICATION_PENDING")),
            verified=Count("id", filter=Q(status="VERIFIED")),
            shortlisted=Count("id", filter=Q(status="SHORTLISTED")),
            interview_scheduled=Count("id", filter=Q(status="INTERVIEW_SCHEDULED")),
            selected=Count("id", filter=Q(status="SELECTED")),
            placed=Count("id", filter=Q(status="PLACED")),
        )

        this_m = agg["this_month"]
        prev_m = agg["prev_month"]
        if prev_m == 0:
            mom_growth = 100.0 if this_m > 0 else 0.0
        else:
            mom_growth = round(((this_m - prev_m) / prev_m) * 100.0, 1)

        return Response(
            {
                "total_candidates": agg["total"],
                "registered_today": agg["today"],
                "registered_this_week": agg["this_week"],
                "registered_this_month": this_m,
                "previous_month_registrations": prev_m,
                "month_over_month_growth_pct": mom_growth,
                "fresher_count": agg["fresher"],
                "experienced_count": agg["experienced"],
                "verification_pending_count": agg["verification_pending"],
                "verified_count": agg["verified"],
                "shortlisted_count": agg["shortlisted"],
                "interview_scheduled_count": agg["interview_scheduled"],
                "selected_count": agg["selected"],
                "placed_count": agg["placed"],
                "last_updated": timezone.now().isoformat(),
            }
        )


class RegistrationTrendsView(APIView):
    permission_classes = [has_admin_permission("candidates.view")]

    def get(self, request):
        rng = (request.query_params.get("range") or "30d").lower()
        granularity = (request.query_params.get("granularity") or "").lower()
        now = timezone.localtime(timezone.now())

        range_days = {
            "7d": 7,
            "30d": 30,
            "90d": 90,
            "6m": 180,
            "12m": 365,
        }
        dt_from, dt_to = _date_bounds(request)
        if not dt_from:
            days = range_days.get(rng, 30)
            dt_from = now - timedelta(days=days)
        if not dt_to:
            dt_to = now

        if not granularity:
            if rng in ("7d", "30d"):
                granularity = "day"
            elif rng == "90d":
                granularity = "week"
            else:
                granularity = "month"

        trunc_map = {
            "day": (TruncDay, "%d %b"),
            "week": (TruncWeek, "%d %b"),
            "month": (TruncMonth, "%b %Y"),
            "year": (TruncYear, "%Y"),
        }
        trunc_fn, fmt = trunc_map.get(granularity, (TruncDay, "%d %b"))

        rows = (
            CandidateProfile.objects.filter(
                user__date_joined__gte=dt_from, user__date_joined__lte=dt_to
            )
            .annotate(period=trunc_fn("user__date_joined"))
            .values("period")
            .annotate(count=Count("id"))
            .order_by("period")
        )
        return Response(
            {
                "range": rng,
                "granularity": granularity,
                "results": [
                    {
                        "period": r["period"].strftime(fmt) if r["period"] else "",
                        "date": r["period"].isoformat() if r["period"] else "",
                        "count": r["count"],
                    }
                    for r in rows
                ],
            }
        )


class CategoryDistributionView(APIView):
    permission_classes = [has_admin_permission("candidates.view")]

    def get(self, request):
        qs = CandidateProfile.objects.all()
        total = qs.count()
        fresher = qs.filter(candidate_category="FRESHER").count()
        experienced = qs.filter(candidate_category="EXPERIENCED").count()
        unspecified = max(total - fresher - experienced, 0)
        denom = total or 1
        data = [
            {
                "name": "Fresher",
                "key": "FRESHER",
                "count": fresher,
                "percentage": round((fresher / denom) * 100, 1),
            },
            {
                "name": "Experienced",
                "key": "EXPERIENCED",
                "count": experienced,
                "percentage": round((experienced / denom) * 100, 1),
            },
        ]
        if unspecified:
            data.append(
                {
                    "name": "Not Specified",
                    "key": "UNSPECIFIED",
                    "count": unspecified,
                    "percentage": round((unspecified / denom) * 100, 1),
                }
            )
        return Response({"total": total, "results": data})


class StatusDistributionView(APIView):
    permission_classes = [has_admin_permission("candidates.view")]

    def get(self, request):
        counts = dict(
            CandidateProfile.objects.values_list("status").annotate(c=Count("id"))
        )
        results = [
            {"key": code, "name": label, "count": counts.get(code, 0)}
            for code, label in CandidateProfile.WorkflowStatus.choices
        ]
        return Response({"results": results})


class LocationDistributionView(APIView):
    permission_classes = [has_admin_permission("candidates.view")]

    def get(self, request):
        city_counts = Counter()
        for lp in CandidateLocationPreference.objects.select_related("city").only(
            "other_city_name", "city__name"
        ):
            name = lp.city.name if lp.city else (lp.other_city_name or "").strip()
            if name:
                city_counts[name] += 1

        results = [
            {"name": city, "count": count}
            for city, count in city_counts.most_common(12)
        ]
        return Response(
            {
                "note": "Preference counts (candidates selecting multiple cities appear in each city).",
                "results": results,
            }
        )


class SubjectDistributionView(APIView):
    permission_classes = [has_admin_permission("candidates.view")]

    def get(self, request):
        counter = Counter()
        for prefs in CareerPreference.objects.values_list("preferred_subjects", flat=True):
            for subj in prefs or []:
                s = str(subj).strip()
                if s:
                    counter[s] += 1
        # Fallback for legacy profiles without CareerPreference
        if not counter:
            for subs in CandidateProfile.objects.values_list("teaching_subjects", flat=True):
                for subj in subs or []:
                    s = str(subj).strip()
                    if s:
                        counter[s] += 1

        return Response(
            {"results": [{"name": k, "count": v} for k, v in counter.most_common(12)]}
        )


class QualificationDistributionView(APIView):
    permission_classes = [has_admin_permission("candidates.view")]

    def get(self, request):
        rows = (
            CandidateEducation.objects.exclude(highest_qualification="")
            .values("highest_qualification")
            .annotate(count=Count("candidate_id", distinct=True))
            .order_by("-count")[:10]
        )
        return Response(
            {
                "results": [
                    {"name": r["highest_qualification"], "count": r["count"]}
                    for r in rows
                ]
            }
        )


class ExperienceDistributionView(APIView):
    permission_classes = [has_admin_permission("candidates.view")]

    def get(self, request):
        buckets = [
            "Fresher",
            "Less than 1 year",
            "1–2 years",
            "3–5 years",
            "6–10 years",
            "10+ years",
        ]
        fresher_count = CandidateProfile.objects.filter(candidate_category="FRESHER").count()
        range_counts = dict(
            CandidateProfile.objects.filter(candidate_category="EXPERIENCED")
            .exclude(total_experience_range="")
            .values_list("total_experience_range")
            .annotate(c=Count("id"))
        )
        results = [
            {
                "name": b,
                "count": fresher_count if b == "Fresher" else range_counts.get(b, 0),
            }
            for b in buckets
        ]
        return Response({"results": results})


class RecentRegistrationsView(APIView):
    permission_classes = [has_admin_permission("candidates.view")]

    def get(self, request):
        limit = min(max(int(request.query_params.get("limit", 15) or 15), 1), 50)
        qs = (
            CandidateProfile.objects.select_related("user")
            .prefetch_related("location_preferences__city")
            .order_by("-user__date_joined")[:limit]
        )
        return Response({"results": [_serialize_candidate_row(c) for c in qs]})


class TalentNetworkPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class TalentNetworkCandidatesListView(APIView):
    def get_permissions(self):
        if self.request.method == "DELETE":
            return [has_admin_permission("candidates.manage")()]
        return [has_admin_permission("candidates.view")()]

    def get(self, request):
        qs = (
            CandidateProfile.objects.select_related("user")
            .prefetch_related("location_preferences__city")
            .order_by("-user__date_joined")
        )
        qs = _apply_candidate_filters(qs, request.query_params)
        dt_from, dt_to = _date_bounds(request)
        if dt_from:
            qs = qs.filter(user__date_joined__gte=dt_from)
        if dt_to:
            qs = qs.filter(user__date_joined__lte=dt_to)

        paginator = TalentNetworkPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(
            [_serialize_candidate_row(c) for c in page]
        )

    def delete(self, request):
        return _perform_delete_all_candidates(request)


class AdminCandidateDeleteAllView(APIView):
    permission_classes = [has_admin_permission("candidates.manage")]

    def post(self, request):
        return _perform_delete_all_candidates(request)


class AdminCandidateDeleteView(APIView):
    permission_classes = [has_admin_permission("candidates.manage")]

    def delete(self, request, pk):
        with transaction.atomic():
            profile = (
                CandidateProfile.objects.select_related("user")
                .filter(id=pk)
                .first()
            )
            if not profile:
                return Response(
                    {"detail": "Candidate not found."},
                    status=status.HTTP_404_NOT_FOUND,
                )

            user = profile.user
            candidate_id = str(profile.id)
            candidate_code = profile.candidate_code or ""
            full_name = user.full_name
            email = user.email
            should_delete_user = (
                user.role == User.Role.CANDIDATE
                and not user.is_superuser
                and not user.is_staff
            )

            file_refs = [
                (doc.file.storage, doc.file.name)
                for doc in CandidateDocument.objects.filter(candidate=profile)
                if doc.file and doc.file.name
            ]

            profile.delete()
            if should_delete_user:
                user.delete()

            log_audit_event(
                actor=request.user,
                action="CANDIDATE_DELETED",
                target_type="CandidateProfile",
                target_id=candidate_id,
                metadata={
                    "candidate_code": candidate_code,
                    "candidate_name": full_name,
                    "candidate_email": email,
                    "user_deleted": should_delete_user,
                    "deleted_by_email": getattr(request.user, "email", ""),
                    "deleted_by_role": getattr(request.user, "role", ""),
                },
                ip_address=_client_ip(request),
            )

        _cleanup_stored_files(file_refs)
        return Response(
            {
                "deleted": True,
                "id": candidate_id,
                "candidate_code": candidate_code,
                "full_name": full_name,
                "message": f"Candidate {full_name} deleted successfully.",
            },
            status=status.HTTP_200_OK,
        )
