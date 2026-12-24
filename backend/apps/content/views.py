from rest_framework import serializers, status, viewsets
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from common.permissions import IsPlatformAdmin
from .models import CareerArticle, ContactInquiry


class CareerArticleSerializer(serializers.ModelSerializer):
    class Meta:
        model = CareerArticle
        fields = "__all__"
        read_only_fields = ["slug", "published_at"]


class ContactInquirySerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactInquiry
        fields = "__all__"


class CareerArticleViewSet(viewsets.ModelViewSet):
    serializer_class = CareerArticleSerializer
    lookup_field = "slug"

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsPlatformAdmin()]

    def get_queryset(self):
        if self.request.user.is_authenticated and self.request.user.role in ("SUPER_ADMIN", "ADMIN", "MODERATOR"):
            return CareerArticle.objects.all()
        return CareerArticle.objects.filter(is_published=True)


class ContactInquiryView(APIView):
    def get_permissions(self):
        if self.request.method == "POST":
            return [AllowAny()]
        return [IsPlatformAdmin()]

    def get(self, request):
        return Response(ContactInquirySerializer(ContactInquiry.objects.all()[:100], many=True).data)

    def post(self, request):
        serializer = ContactInquirySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_201_CREATED)
