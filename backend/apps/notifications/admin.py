from django.contrib import admin
from .models import Notification, NotificationDeliveryLog, NotificationTemplate

admin.site.register(Notification)
admin.site.register(NotificationTemplate)
admin.site.register(NotificationDeliveryLog)
