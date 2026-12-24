import re
import uuid
from django.utils.text import slugify


def generate_unique_slug(model_cls, title: str, slug_field: str = "slug") -> str:
    base = slugify(title)[:70] or "item"
    candidate = f"{base}-{uuid.uuid4().hex[:6]}"
    while model_cls.objects.filter(**{slug_field: candidate}).exists():
        candidate = f"{base}-{uuid.uuid4().hex[:6]}"
    return candidate


def mask_mobile(mobile: str) -> str:
    digits = re.sub(r"\D", "", mobile or "")
    if len(digits) < 4:
        return "****"
    return f"{'*' * (len(digits) - 4)}{digits[-4:]}"
