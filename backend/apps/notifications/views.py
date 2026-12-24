from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.permissions import IsPlatformAdmin
from .models import Notification, NotificationDeliveryLog, NotificationTemplate
from .serializers import (
    NotificationDeliveryLogSerializer,
    NotificationSerializer,
    NotificationTemplateSerializer,
)


class MyNotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Notification.objects.filter(recipient=self.request.user)

    @action(detail=True, methods=["post"])
    def mark_read(self, request, pk=None):
        notif = self.get_object()
        notif.is_read = True
        notif.save(update_fields=["is_read"])
        return Response(NotificationSerializer(notif).data)


class AdminNotificationTemplateViewSet(viewsets.ModelViewSet):
    queryset = NotificationTemplate.objects.all()
    serializer_class = NotificationTemplateSerializer
    permission_classes = [IsPlatformAdmin]


class AdminDeliveryLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = NotificationDeliveryLog.objects.all()
    serializer_class = NotificationDeliveryLogSerializer
    permission_classes = [IsPlatformAdmin]
