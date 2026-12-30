from django.urls import path
from django.views.decorators.csrf import csrf_exempt
from .talent_analytics_views import (
    AdminCandidateDeleteAllView,
    AdminCandidateDeleteView,
    CategoryDistributionView,
    ExperienceDistributionView,
    LocationDistributionView,
    QualificationDistributionView,
    RecentRegistrationsView,
    RegistrationTrendsView,
    StatusDistributionView,
    SubjectDistributionView,
    TalentNetworkCandidatesListView,
    TalentNetworkOverviewView,
)
from .teacher_registration_views import (
    AdminCandidateExportView,
    AdminCandidateStatusView,
)
from .views import AdminCandidateViewSet


@csrf_exempt
def _candidate_detail_dispatch(request, pk):
    if request.method == "DELETE":
        return AdminCandidateDeleteView.as_view()(request, pk=pk)
    return AdminCandidateViewSet.as_view({"get": "retrieve"})(request, pk=pk)


urlpatterns = [
    path("overview/", TalentNetworkOverviewView.as_view(), name="tn-overview"),
    path("registration-trends/", RegistrationTrendsView.as_view(), name="tn-trends"),
    path("category-distribution/", CategoryDistributionView.as_view(), name="tn-category-dist"),
    path("status-distribution/", StatusDistributionView.as_view(), name="tn-status-dist"),
    path("location-distribution/", LocationDistributionView.as_view(), name="tn-location-dist"),
    path("subject-distribution/", SubjectDistributionView.as_view(), name="tn-subject-dist"),
    path("qualification-distribution/", QualificationDistributionView.as_view(), name="tn-qual-dist"),
    path("experience-distribution/", ExperienceDistributionView.as_view(), name="tn-exp-dist"),
    path("recent-registrations/", RecentRegistrationsView.as_view(), name="tn-recent"),
    path("candidates/", TalentNetworkCandidatesListView.as_view(), name="tn-candidates"),
    path("candidates/delete-all/", AdminCandidateDeleteAllView.as_view(), name="tn-candidates-delete-all"),
    path("candidates/export/", AdminCandidateExportView.as_view(), name="tn-export"),
    path(
        "candidates/<uuid:pk>/",
        _candidate_detail_dispatch,
        name="tn-candidate-detail",
    ),
    path(
        "candidates/<uuid:pk>/status/",
        AdminCandidateStatusView.as_view(),
        name="tn-candidate-status",
    ),
]
