from django.urls import path
from .views import AdminOverviewStatsView, AdminReportExportView, EmployerAnalyticsView

urlpatterns = [
    path("overview/", AdminOverviewStatsView.as_view(), name="admin-overview"),
    path("reports/export/", AdminReportExportView.as_view(), name="admin-report-export"),
    path("employer-analytics/", EmployerAnalyticsView.as_view(), name="employer-analytics"),
]
