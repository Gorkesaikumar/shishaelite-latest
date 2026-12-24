from django.urls import path
from .views import AdminRecordVerificationView, MyTalentPassportView

urlpatterns = [
    path("me/", MyTalentPassportView.as_view(), name="my-talent-passport"),
    path("verify/<uuid:candidate_id>/", AdminRecordVerificationView.as_view(), name="admin-verify-passport"),
]
