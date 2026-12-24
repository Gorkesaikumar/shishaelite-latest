from django.contrib import admin
from .models import ApplicationStatusHistory, JobApplication, SavedJob

admin.site.register(JobApplication)
admin.site.register(ApplicationStatusHistory)
admin.site.register(SavedJob)
