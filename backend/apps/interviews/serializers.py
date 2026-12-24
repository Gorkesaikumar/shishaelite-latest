from rest_framework import serializers
from .models import Interview, InterviewFeedback


class InterviewFeedbackSerializer(serializers.ModelSerializer):
    class Meta:
        model = InterviewFeedback
        fields = "__all__"
        read_only_fields = ["interview", "reviewer"]


class InterviewSerializer(serializers.ModelSerializer):
    job_title = serializers.CharField(source="application.job.title", read_only=True)
    organisation_name = serializers.CharField(source="application.job.organisation.name", read_only=True)
    candidate_name = serializers.CharField(source="application.candidate.user.full_name", read_only=True)
    feedback = InterviewFeedbackSerializer(read_only=True)

    class Meta:
        model = Interview
        fields = "__all__"
        read_only_fields = ["scheduled_by", "reminder_sent"]
