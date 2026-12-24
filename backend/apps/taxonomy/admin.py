from django.contrib import admin
from .models import (
    CurriculumBoard,
    InstitutionType,
    LeadershipCategory,
    Location,
    NonTeachingDepartment,
    Qualification,
    Subject,
    TeachingCategory,
)

admin.site.register(TeachingCategory)
admin.site.register(NonTeachingDepartment)
admin.site.register(LeadershipCategory)
admin.site.register(Subject)
admin.site.register(Qualification)
admin.site.register(CurriculumBoard)
admin.site.register(InstitutionType)
admin.site.register(Location)
