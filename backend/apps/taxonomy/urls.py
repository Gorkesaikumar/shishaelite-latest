from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    CurriculumBoardViewSet,
    InstitutionTypeViewSet,
    LeadershipCategoryViewSet,
    LocationViewSet,
    NonTeachingDepartmentViewSet,
    QualificationViewSet,
    SubjectViewSet,
    TaxonomyBundleView,
    TeachingCategoryViewSet,
)

router = DefaultRouter()
router.register("teaching-categories", TeachingCategoryViewSet, basename="teaching-categories")
router.register("non-teaching-departments", NonTeachingDepartmentViewSet, basename="non-teaching-departments")
router.register("leadership-categories", LeadershipCategoryViewSet, basename="leadership-categories")
router.register("subjects", SubjectViewSet, basename="subjects")
router.register("qualifications", QualificationViewSet, basename="qualifications")
router.register("boards", CurriculumBoardViewSet, basename="boards")
router.register("institution-types", InstitutionTypeViewSet, basename="institution-types")
router.register("locations", LocationViewSet, basename="locations")

urlpatterns = [
    path("bundle/", TaxonomyBundleView.as_view(), name="taxonomy-bundle"),
    path("", include(router.urls)),
]
