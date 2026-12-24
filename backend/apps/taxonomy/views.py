from django.core.cache import cache
from rest_framework import viewsets
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsPlatformAdmin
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
from .serializers import (
    CurriculumBoardSerializer,
    InstitutionTypeSerializer,
    LeadershipCategorySerializer,
    LocationSerializer,
    NonTeachingDepartmentSerializer,
    QualificationSerializer,
    SubjectSerializer,
    TeachingCategorySerializer,
)


class TaxonomyBundleView(APIView):
    """Returns all active taxonomy lists in one cached response for filters & forms."""

    permission_classes = [AllowAny]

    def get(self, request):
        cached = cache.get("taxonomy_bundle_v1")
        if cached:
            return Response(cached)

        data = {
            "teaching_categories": TeachingCategorySerializer(
                TeachingCategory.objects.filter(is_active=True), many=True
            ).data,
            "non_teaching_departments": NonTeachingDepartmentSerializer(
                NonTeachingDepartment.objects.filter(is_active=True), many=True
            ).data,
            "leadership_categories": LeadershipCategorySerializer(
                LeadershipCategory.objects.filter(is_active=True), many=True
            ).data,
            "subjects": SubjectSerializer(Subject.objects.filter(is_active=True), many=True).data,
            "qualifications": QualificationSerializer(
                Qualification.objects.filter(is_active=True), many=True
            ).data,
            "boards": CurriculumBoardSerializer(
                CurriculumBoard.objects.filter(is_active=True), many=True
            ).data,
            "institution_types": InstitutionTypeSerializer(
                InstitutionType.objects.filter(is_active=True), many=True
            ).data,
            "locations": LocationSerializer(Location.objects.filter(is_active=True), many=True).data,
        }
        cache.set("taxonomy_bundle_v1", data, timeout=300)
        return Response(data)


class BaseAdminTaxonomyViewSet(viewsets.ModelViewSet):
    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsPlatformAdmin()]

    def perform_create(self, serializer):
        super().perform_create(serializer)
        cache.delete("taxonomy_bundle_v1")

    def perform_update(self, serializer):
        super().perform_update(serializer)
        cache.delete("taxonomy_bundle_v1")

    def perform_destroy(self, instance):
        super().perform_destroy(instance)
        cache.delete("taxonomy_bundle_v1")


class TeachingCategoryViewSet(BaseAdminTaxonomyViewSet):
    queryset = TeachingCategory.objects.all()
    serializer_class = TeachingCategorySerializer


class NonTeachingDepartmentViewSet(BaseAdminTaxonomyViewSet):
    queryset = NonTeachingDepartment.objects.all()
    serializer_class = NonTeachingDepartmentSerializer


class LeadershipCategoryViewSet(BaseAdminTaxonomyViewSet):
    queryset = LeadershipCategory.objects.all()
    serializer_class = LeadershipCategorySerializer


class SubjectViewSet(BaseAdminTaxonomyViewSet):
    queryset = Subject.objects.all()
    serializer_class = SubjectSerializer


class QualificationViewSet(BaseAdminTaxonomyViewSet):
    queryset = Qualification.objects.all()
    serializer_class = QualificationSerializer


class CurriculumBoardViewSet(BaseAdminTaxonomyViewSet):
    queryset = CurriculumBoard.objects.all()
    serializer_class = CurriculumBoardSerializer


class InstitutionTypeViewSet(BaseAdminTaxonomyViewSet):
    queryset = InstitutionType.objects.all()
    serializer_class = InstitutionTypeSerializer


class LocationViewSet(BaseAdminTaxonomyViewSet):
    queryset = Location.objects.all()
    serializer_class = LocationSerializer
