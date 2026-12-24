from django.contrib import admin
from .models import AuditLog, AuthorizedSignature, PlatformSetting, ReportedEmployer, ReportedJob

admin.site.register(AuditLog)
admin.site.register(AuthorizedSignature)
admin.site.register(ReportedJob)
admin.site.register(ReportedEmployer)
admin.site.register(PlatformSetting)
