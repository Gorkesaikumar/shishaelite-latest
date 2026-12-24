from datetime import timedelta
import django_filters
from django.db.models import Q
from django.utils import timezone
from .models import Job


class PublicJobFilter(django_filters.FilterSet):
    q = django_filters.CharFilter(method="filter_q")
    category = django_filters.CharFilter(method="filter_category")
    location = django_filters.CharFilter(method="filter_location")
    track = django_filters.CharFilter(field_name="track", lookup_expr="iexact")
    category_name = django_filters.CharFilter(field_name="category_name", lookup_expr="icontains")
    subject = django_filters.CharFilter(field_name="subject_or_department", lookup_expr="icontains")
    city = django_filters.CharFilter(field_name="city", lookup_expr="icontains")
    state = django_filters.CharFilter(field_name="state", lookup_expr="icontains")
    institution_type = django_filters.CharFilter(field_name="institution_type", lookup_expr="icontains")
    board = django_filters.CharFilter(field_name="board_curriculum", lookup_expr="icontains")
    qualification = django_filters.CharFilter(field_name="qualification_required", lookup_expr="icontains")
    employment_type = django_filters.CharFilter(field_name="employment_type", lookup_expr="iexact")
    work_mode = django_filters.CharFilter(field_name="work_mode", lookup_expr="iexact")
    salary_period = django_filters.CharFilter(field_name="salary_period", lookup_expr="iexact")
    min_salary = django_filters.NumberFilter(field_name="salary_max", lookup_expr="gte")
    max_salary = django_filters.NumberFilter(field_name="salary_min", lookup_expr="lte")
    min_experience = django_filters.NumberFilter(field_name="min_experience_years", lookup_expr="gte")
    max_experience = django_filters.NumberFilter(field_name="min_experience_years", lookup_expr="lte")
    experience_level = django_filters.CharFilter(method="filter_experience_level")
    department = django_filters.CharFilter(method="filter_department")
    is_immediate_joining = django_filters.BooleanFilter(field_name="is_immediate_joining")
    has_accommodation = django_filters.BooleanFilter(field_name="has_accommodation")
    has_food = django_filters.BooleanFilter(field_name="has_food")
    posted_days = django_filters.NumberFilter(method="filter_posted_days")

    class Meta:
        model = Job
        fields = [
            "track",
            "category_name",
            "subject",
            "city",
            "state",
            "institution_type",
            "board",
            "qualification",
            "employment_type",
            "work_mode",
            "salary_period",
            "is_immediate_joining",
            "has_accommodation",
            "has_food",
        ]

    def filter_q(self, queryset, name, value):
        term = (value or "").strip()
        if not term:
            return queryset
        return queryset.filter(
            Q(title__icontains=term)
            | Q(subject_or_department__icontains=term)
            | Q(category_name__icontains=term)
            | Q(description__icontains=term)
            | Q(city__icontains=term)
            | Q(state__icontains=term)
            | Q(organisation__name__icontains=term)
            | Q(qualification_required__icontains=term)
        )

    def filter_category(self, queryset, name, value):
        raw = (value or "").strip().lower()
        if not raw or raw == "all":
            return queryset
        if raw in ("teaching", "teaching_jobs"):
            return queryset.filter(track__iexact=Job.Track.TEACHING)
        if raw in ("non_teaching", "non-teaching", "non_teaching_jobs"):
            return queryset.filter(track__iexact=Job.Track.NON_TEACHING)
        if raw in ("leadership", "leadership_jobs"):
            return queryset.filter(track__iexact=Job.Track.LEADERSHIP)
        if raw in ("administrative", "administrative_jobs"):
            return queryset.filter(
                Q(category_name__icontains="admin")
                | Q(subject_or_department__icontains="admin")
                | Q(title__icontains="admin")
            )
        if raw in ("school_management", "management"):
            return queryset.filter(
                Q(track__iexact=Job.Track.LEADERSHIP)
                | Q(category_name__icontains="management")
                | Q(subject_or_department__icontains="management")
            )
        if raw in ("academic_research", "academic", "research"):
            return queryset.filter(
                Q(category_name__icontains="research")
                | Q(category_name__icontains="academic")
                | Q(subject_or_department__icontains="research")
                | Q(title__icontains="research")
            )
        return queryset.filter(
            Q(track__iexact=value)
            | Q(category_name__icontains=value)
            | Q(subject_or_department__icontains=value)
        )

    def filter_location(self, queryset, name, value):
        loc = (value or "").strip()
        if not loc:
            return queryset
        if loc.lower() == "remote":
            return queryset.filter(Q(work_mode=Job.WorkMode.REMOTE) | Q(city__icontains="remote"))
        return queryset.filter(Q(city__icontains=loc) | Q(state__icontains=loc))

    def filter_posted_days(self, queryset, name, value):
        if value is not None:
            since = timezone.now() - timedelta(days=int(value))
            return queryset.filter(published_at__gte=since)
        return queryset

    def filter_experience_level(self, queryset, name, value):
        level = (value or "").strip().lower()
        if not level:
            return queryset
        if level in ("entry", "entry_level", "entry-level", "fresher"):
            return queryset.filter(min_experience_years__lte=2)
        if level in ("experienced", "mid", "mid_level", "mid-level"):
            return queryset.filter(min_experience_years__gte=3)
        if level in ("senior", "lead", "executive"):
            return queryset.filter(min_experience_years__gte=7)
        return queryset

    def filter_department(self, queryset, name, value):
        dept = (value or "").strip()
        if not dept:
            return queryset
        return queryset.filter(
            Q(subject_or_department__icontains=dept) | Q(category_name__icontains=dept)
        )
