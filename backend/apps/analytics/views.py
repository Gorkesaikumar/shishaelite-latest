import csv
from django.db.models import Count
from django.http import HttpResponse
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.applications.models import JobApplication
from apps.audit.models import AuditLog, ReportedJob
from apps.audit.serializers import AuditLogSerializer
from apps.candidates.models import CandidateProfile
from apps.employers.models import EmployerOrganisation
from apps.jobs.models import Job
from apps.notifications.models import NotificationDeliveryLog
from common.permissions import IsEmployerUser, IsPlatformAdmin, has_admin_permission


class AdminOverviewStatsView(APIView):
    """Returns real, database-driven operational metrics for the Admin Dashboard."""

    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        total_candidates = CandidateProfile.objects.count()
        verified_candidates = CandidateProfile.objects.filter(
            user__is_email_verified=True
        ).count()
        total_employers = EmployerOrganisation.objects.count()
        pending_employer_approvals = EmployerOrganisation.objects.filter(
            verification_status=EmployerOrganisation.VerificationStatus.PENDING
        ).count()
        total_jobs = Job.objects.count()
        active_vacancies = Job.objects.filter(status=Job.Status.ACTIVE).count()
        pending_job_approvals = Job.objects.filter(status=Job.Status.PENDING_REVIEW).count()
        rejected_jobs = Job.objects.filter(status=Job.Status.REJECTED).count()
        expired_jobs = Job.objects.filter(status=Job.Status.EXPIRED).count()
        total_applications = JobApplication.objects.count()
        reported_jobs = ReportedJob.objects.filter(status=ReportedJob.Status.OPEN).count()
        failed_notifications = NotificationDeliveryLog.objects.filter(status="FAILED").count()

        jobs_by_track = list(
            Job.objects.filter(status=Job.Status.ACTIVE)
            .values("track")
            .annotate(count=Count("id"))
            .order_by("track")
        )
        applications_by_status = list(
            JobApplication.objects.values("status").annotate(count=Count("id")).order_by("status")
        )
        recent_activities = AuditLogSerializer(AuditLog.objects.all()[:15], many=True).data

        return Response(
            {
                "total_candidates": total_candidates,
                "verified_candidates": verified_candidates,
                "total_employers": total_employers,
                "pending_employer_approvals": pending_employer_approvals,
                "total_jobs": total_jobs,
                "active_vacancies": active_vacancies,
                "pending_job_approvals": pending_job_approvals,
                "rejected_jobs": rejected_jobs,
                "expired_jobs": expired_jobs,
                "total_applications": total_applications,
                "reported_jobs": reported_jobs,
                "failed_notifications": failed_notifications,
                "jobs_by_track": jobs_by_track,
                "applications_by_status": applications_by_status,
                "recent_activities": recent_activities,
            }
        )


class AdminReportExportView(APIView):
    permission_classes = [has_admin_permission("reports.export")]

    def get(self, request):
        report_type = request.query_params.get("type", "jobs")
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = f'attachment; filename="shikshaelite_{report_type}_report.csv"'
        writer = csv.writer(response)

        if report_type == "employers":
            writer.writerow(["Name", "Type", "City", "State", "Status", "Created At"])
            for org in EmployerOrganisation.objects.all():
                writer.writerow([org.name, org.organisation_type, org.city, org.state, org.verification_status, org.created_at])
        elif report_type == "candidates":
            writer.writerow(["Full Name", "Track", "City", "State", "Completeness %", "Email Verified"])
            for prof in CandidateProfile.objects.select_related("user").all():
                writer.writerow([prof.user.full_name, prof.primary_category, prof.city, prof.state, prof.completeness_score, prof.user.is_email_verified])
        elif report_type == "applications":
            writer.writerow(["Candidate", "Job Title", "Institution", "Status", "Applied At"])
            for app in JobApplication.objects.select_related("candidate__user", "job", "job__organisation").all():
                writer.writerow([app.candidate.user.full_name, app.job.title, app.job.organisation.name, app.status, app.applied_at])
        else:
            writer.writerow(["Title", "Organisation", "Track", "Category", "City", "Status", "Published At"])
            for job in Job.objects.select_related("organisation").all():
                writer.writerow([job.title, job.organisation.name, job.track, job.category_name, job.city, job.status, job.published_at])
        return response


class EmployerAnalyticsView(APIView):
    permission_classes = [IsEmployerUser]

    def get(self, request):
        membership = request.user.employer_memberships.select_related("organisation").filter(is_active=True).first()
        if not membership:
            return Response({"active_jobs": 0, "total_applications": 0, "shortlisted": 0, "interviews": 0, "hired": 0})
        org = membership.organisation
        apps = JobApplication.objects.filter(job__organisation=org)
        return Response(
            {
                "active_jobs": Job.objects.filter(organisation=org, status=Job.Status.ACTIVE).count(),
                "total_jobs": Job.objects.filter(organisation=org).count(),
                "total_applications": apps.count(),
                "shortlisted": apps.filter(status=JobApplication.Status.SHORTLISTED).count(),
                "interviews": apps.filter(status=JobApplication.Status.INTERVIEW).count(),
                "hired": apps.filter(status=JobApplication.Status.HIRED).count(),
            }
        )
