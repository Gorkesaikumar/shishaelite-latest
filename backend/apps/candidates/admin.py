from django.contrib import admin
from .models import CandidateDocument, CandidateEducation, CandidateExperience, CandidateProfile, JobAlert

admin.site.register(CandidateProfile)
admin.site.register(CandidateEducation)
admin.site.register(CandidateExperience)
admin.site.register(CandidateDocument)
admin.site.register(JobAlert)
