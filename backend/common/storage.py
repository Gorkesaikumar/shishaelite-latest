import os
from pathlib import Path

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.utils.deconstruct import deconstructible


@deconstructible
class PrivateFileSystemStorage(FileSystemStorage):
    """
    Environment-independent private filesystem storage.

    Resolves the storage directory dynamically from a Django setting
    (defaulting to ``PRIVATE_MEDIA_ROOT``) and an optional ``subdirectory``,
    so absolute Windows or Linux paths are never serialized into migrations.

    Public URL generation is always disabled (``base_url`` is strictly ``None``).
    """

    def __init__(
        self,
        location_setting: str = "PRIVATE_MEDIA_ROOT",
        subdirectory: str = "",
        **kwargs,
    ):
        self.location_setting = location_setting
        self.subdirectory = subdirectory
        super().__init__(location=None, base_url=None, **kwargs)

    @property
    def base_location(self) -> str:
        root = Path(getattr(settings, self.location_setting))
        location = root / self.subdirectory if self.subdirectory else root
        return str(location)

    @property
    def location(self) -> str:
        return os.path.abspath(self.base_location)

    @property
    def base_url(self) -> None:
        # Override FileSystemStorage.base_url because Django's implementation
        # falls back to settings.MEDIA_URL when _base_url is None.
        return None
