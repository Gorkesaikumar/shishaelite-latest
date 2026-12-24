from rest_framework import serializers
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


class TeachingCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = TeachingCategory
        fields = "__all__"


class NonTeachingDepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = NonTeachingDepartment
        fields = "__all__"


class LeadershipCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = LeadershipCategory
        fields = "__all__"


class SubjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Subject
        fields = "__all__"


class QualificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Qualification
        fields = "__all__"


class CurriculumBoardSerializer(serializers.ModelSerializer):
    class Meta:
        model = CurriculumBoard
        fields = "__all__"


class InstitutionTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = InstitutionType
        fields = "__all__"


class LocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Location
        fields = "__all__"
