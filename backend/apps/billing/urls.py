from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    BankAccountViewSet,
    BusinessProfileViewSet,
    InvoiceClientViewSet,
    InvoiceDocumentViewSet,
    InvoiceTemplateViewSet,
)

router = DefaultRouter()
router.register(r"business-profiles", BusinessProfileViewSet, basename="billing-business-profile")
router.register(r"clients", InvoiceClientViewSet, basename="billing-client")
router.register(r"bank-accounts", BankAccountViewSet, basename="billing-bank-account")
router.register(r"templates", InvoiceTemplateViewSet, basename="billing-template")
router.register(r"invoices", InvoiceDocumentViewSet, basename="billing-invoice")

urlpatterns = [
    path("", include(router.urls)),
]
