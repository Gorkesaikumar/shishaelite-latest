from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    AdminDeliveryLogViewSet,
    AdminNotificationTemplateViewSet,
    MyNotificationViewSet,
)

router = DefaultRouter()
router.register("my", MyNotificationViewSet, basename="my-notifications")
router.register("templates", AdminNotificationTemplateViewSet, basename="notification-templates")
router.register("delivery-logs", AdminDeliveryLogViewSet, basename="notification-delivery-logs")

urlpatterns = [path("", include(router.urls))]
