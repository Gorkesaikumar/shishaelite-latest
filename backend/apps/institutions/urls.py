from django.urls import path
from .views import InstitutionalInquiryView

urlpatterns = [
    path("inquiries/", InstitutionalInquiryView.as_view(), name="institutional-inquiries"),
]
