from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import CareerArticleViewSet, ContactInquiryView

router = DefaultRouter()
router.register("articles", CareerArticleViewSet, basename="career-articles")

urlpatterns = [
    path("contact/", ContactInquiryView.as_view(), name="contact-inquiries"),
    path("", include(router.urls)),
]
