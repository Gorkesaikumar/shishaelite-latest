from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.services import log_audit_event
from apps.candidates.models import CandidateProfile
from common.permissions import IsCandidate, IsPlatformAdmin
from .models import TalentPassport, VerificationRecord
from .serializers import TalentPassportSerializer, VerificationRecordSerializer


class MyTalentPassportView(APIView):
    permission_classes = [IsCandidate]

    def get(self, request):
        profile, _ = CandidateProfile.objects.get_or_create(user=request.user)
        passport, _ = TalentPassport.objects.get_or_create(candidate=profile)
        return Response(TalentPassportSerializer(passport).data)

    def patch(self, request):
        profile, _ = CandidateProfile.objects.get_or_create(user=request.user)
        passport, _ = TalentPassport.objects.get_or_create(candidate=profile)
        serializer = TalentPassportSerializer(passport, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(TalentPassportSerializer(passport).data)


class AdminRecordVerificationView(APIView):
    permission_classes = [IsPlatformAdmin]

    def post(self, request, candidate_id):
        profile = CandidateProfile.objects.get(id=candidate_id)
        passport, _ = TalentPassport.objects.get_or_create(candidate=profile)
        check_type = request.data.get("check_type")
        label = dict(VerificationRecord.CheckType.choices).get(check_type)
        if not label:
            return Response({"detail": "Invalid check_type."}, status=status.HTTP_400_BAD_REQUEST)

        rec, _ = VerificationRecord.objects.update_or_create(
            passport=passport,
            check_type=check_type,
            defaults={
                "label": label,
                "verified_by": request.user,
                "notes": request.data.get("notes", ""),
            },
        )
        log_audit_event(
            actor=request.user,
            action="TALENT_PASSPORT_VERIFICATION_RECORDED",
            target_type="CandidateProfile",
            target_id=str(profile.id),
            metadata={"check_type": check_type},
        )
        return Response(VerificationRecordSerializer(rec).data, status=status.HTTP_201_CREATED)
