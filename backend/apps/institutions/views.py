from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from common.permissions import IsPlatformAdmin
from .models import InstitutionalInquiry


class InstitutionalInquirySerializer(serializers.ModelSerializer):
    class Meta:
        model = InstitutionalInquiry
        fields = "__all__"


class InstitutionalInquiryView(APIView):
    def get_permissions(self):
        if self.request.method == "POST":
            return [AllowAny()]
        return [IsPlatformAdmin()]

    def get(self, request):
        qs = InstitutionalInquiry.objects.all()[:100]
        return Response(InstitutionalInquirySerializer(qs, many=True).data)

    def post(self, request):
        serializer = InstitutionalInquirySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_201_CREATED)
