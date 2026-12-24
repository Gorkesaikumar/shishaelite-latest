from django.db import models


class BaseTaxonomy(models.Model):
    name = models.CharField(max_length=120, unique=True)
    slug = models.SlugField(max_length=140, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        abstract = True
        ordering = ["display_order", "name"]

    def __str__(self):
        return self.name


class TeachingCategory(BaseTaxonomy):
    example_designations = models.TextField(blank=True)


class NonTeachingDepartment(BaseTaxonomy):
    example_designations = models.TextField(blank=True)


class LeadershipCategory(BaseTaxonomy):
    example_designations = models.TextField(blank=True)


class Subject(BaseTaxonomy):
    applicable_track = models.CharField(max_length=32, default="TEACHING")


class Qualification(BaseTaxonomy):
    role_scope = models.CharField(max_length=32, default="ALL")


class CurriculumBoard(BaseTaxonomy):
    pass


class InstitutionType(BaseTaxonomy):
    pass


class Location(models.Model):
    city = models.CharField(max_length=100, db_index=True)
    district = models.CharField(max_length=100, blank=True)
    state = models.CharField(max_length=100, db_index=True)
    country = models.CharField(max_length=80, default="India")
    pin_code = models.CharField(max_length=12, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        unique_together = ("city", "state", "country")
        ordering = ["state", "city"]

    def __str__(self):
        return f"{self.city}, {self.state}"
