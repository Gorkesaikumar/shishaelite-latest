from django.contrib import admin
from .models import EmployerOrganisation, EmployerUser, InstitutionBranch

admin.site.register(EmployerOrganisation)
admin.site.register(EmployerUser)
admin.site.register(InstitutionBranch)
