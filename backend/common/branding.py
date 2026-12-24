"""
Centralized official ShikshaElite branding configuration used by document generators
(Invoice Generator, SLA Generator, and future document modules).
"""

from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
OFFICIAL_LOGO_FILENAME = "shikshaelite-official-logo.png"
OFFICIAL_LOGO_PATH = BASE_DIR / "common" / "assets" / "branding" / OFFICIAL_LOGO_FILENAME

OFFICIAL_BRANDING = {
    "organization_name": "ShikshaElite",
    "legal_entity_name": "ShikshaElite",
    "organization_logo_path": str(OFFICIAL_LOGO_PATH),
    "organization_logo_filename": OFFICIAL_LOGO_FILENAME,
    "primary_brand_color": "#102A43",   # Navy
    "secondary_brand_color": "#D6A84F", # Gold
    "tagline": "COMPLETE EDUCATIONAL SOLUTIONS",
}


def get_official_logo_path() -> str | None:
    """Return the absolute path to the centralized official ShikshaElite logo PNG if available."""
    path = str(OFFICIAL_LOGO_PATH)
    return path if os.path.exists(path) else None


def is_shikshaelite_brand(name: str | None) -> bool:
    """Return True when the issuing entity name represents ShikshaElite."""
    if not name:
        return True
    normalized = "".join(ch for ch in name.lower() if ch.isalnum())
    return "shikshaelite" in normalized
