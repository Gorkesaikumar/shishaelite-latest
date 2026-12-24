from django.urls import path
from .views import ProtectedDocumentDownloadView

urlpatterns = [
    path("<uuid:document_id>/download/", ProtectedDocumentDownloadView.as_view(), name="document-download"),
]
