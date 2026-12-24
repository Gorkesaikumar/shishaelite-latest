from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AgreementClauseTemplateViewSet,
    AgreementTemplateViewSet,
    AgreementViewSet,
)

router = DefaultRouter()
router.register(r"templates", AgreementTemplateViewSet, basename="agreement-template")
router.register(r"clause-templates", AgreementClauseTemplateViewSet, basename="agreement-clause-template")
router.register(r"documents", AgreementViewSet, basename="agreement-document")

urlpatterns = [
    path("", include(router.urls)),
]
