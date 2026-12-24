"""
Dynamic placeholder engine for MOU / SLA / Agreement generation.
Resolves {{variable}} tokens safely and reports any unresolved variables.
"""

from __future__ import annotations

import re
from datetime import date, datetime
from html import escape

PLACEHOLDER_PATTERN = re.compile(r"\{\{\s*([a-zA-Z0-9_]+)\s*\}\}")

AVAILABLE_PLACEHOLDERS = [
    {"key": "agreement_number", "label": "Agreement Number", "group": "Document"},
    {"key": "agreement_title", "label": "Agreement Title", "group": "Document"},
    {"key": "agreement_date", "label": "Document / Execution Date", "group": "Document"},
    {"key": "effective_date", "label": "Effective Date", "group": "Document"},
    {"key": "expiry_date", "label": "Expiry Date", "group": "Document"},
    {"key": "agreement_duration", "label": "Agreement Duration", "group": "Document"},
    {"key": "reference_number", "label": "Reference Number", "group": "Document"},
    {"key": "version_number", "label": "Version Number", "group": "Document"},
    {"key": "governing_state", "label": "Governing State", "group": "Document"},
    {"key": "governing_country", "label": "Governing Country", "group": "Document"},
    {"key": "party_a_name", "label": "Party A Brand Name", "group": "Party A"},
    {"key": "party_a_legal_name", "label": "Party A Legal Name", "group": "Party A"},
    {"key": "party_a_address", "label": "Party A Address", "group": "Party A"},
    {"key": "party_a_representative", "label": "Party A Representative", "group": "Party A"},
    {"key": "party_a_designation", "label": "Party A Designation", "group": "Party A"},
    {"key": "party_a_email", "label": "Party A Email", "group": "Party A"},
    {"key": "party_a_phone", "label": "Party A Phone", "group": "Party A"},
    {"key": "party_b_name", "label": "Party B Organization Name", "group": "Party B"},
    {"key": "party_b_legal_name", "label": "Party B Legal Name", "group": "Party B"},
    {"key": "party_b_affiliation", "label": "Party B Affiliation Number", "group": "Party B"},
    {"key": "party_b_address", "label": "Party B Address", "group": "Party B"},
    {"key": "party_b_representative", "label": "Party B Representative", "group": "Party B"},
    {"key": "party_b_designation", "label": "Party B Designation", "group": "Party B"},
    {"key": "party_b_email", "label": "Party B Email", "group": "Party B"},
    {"key": "party_b_phone", "label": "Party B Phone", "group": "Party B"},
    {"key": "professional_fee", "label": "Professional Fee Term", "group": "Commercials"},
    {"key": "payment_due_days", "label": "Payment Due Days", "group": "Commercials"},
    {"key": "replacement_period", "label": "Replacement Guarantee Period", "group": "Commercials"},
    {"key": "non_solicitation_period", "label": "Non-Solicitation Period", "group": "Commercials"},
    {"key": "confidentiality_period", "label": "Confidentiality Period", "group": "Commercials"},
    {"key": "notice_period", "label": "Termination Notice Period", "group": "Legal"},
]


def _format_date(val) -> str:
    if not val:
        return ""
    if isinstance(val, (date, datetime)):
        return val.strftime("%d-%b-%Y")
    return str(val)


def _format_party_address(party_dict: dict) -> str:
    parts: list[str] = []
    addr = (party_dict.get("address") or party_dict.get("address_line") or party_dict.get("billing_address") or "").strip()
    if addr:
        parts.append(addr.replace("\n", ", "))
    city = (party_dict.get("city") or "").strip()
    district = (party_dict.get("district") or "").strip()
    state = (party_dict.get("state") or "").strip()
    pin = (party_dict.get("pin_code") or "").strip()
    if city and city.lower() not in addr.lower():
        parts.append(city)
    if district and district.lower() not in addr.lower():
        parts.append(f"Dist. {district}")
    if state and state.lower() not in addr.lower():
        parts.append(f"{state} - {pin}" if (pin and pin not in addr) else state)
    elif pin and pin not in addr:
        parts.append(pin)
    return ", ".join(p for p in parts if p)


def build_placeholder_context(agreement) -> dict[str, str]:
    """Build key->value replacement map from an Agreement instance."""
    party_a_obj = agreement.parties.filter(party_role="PARTY_A").first()
    party_b_obj = agreement.parties.filter(party_role="PARTY_B").first()

    pa = (
        {
            "display_name": party_a_obj.display_name,
            "legal_name": party_a_obj.legal_name,
            "address": party_a_obj.address,
            "city": party_a_obj.city,
            "district": party_a_obj.district,
            "state": party_a_obj.state,
            "pin_code": party_a_obj.pin_code,
            "representative_name": party_a_obj.representative_name,
            "representative_designation": party_a_obj.representative_designation,
            "email": party_a_obj.email,
            "phone": party_a_obj.phone,
        }
        if party_a_obj
        else (agreement.party_a_snapshot or {})
    )

    pb = (
        {
            "display_name": party_b_obj.display_name,
            "legal_name": party_b_obj.legal_name,
            "affiliation_number": party_b_obj.affiliation_number,
            "address": party_b_obj.address,
            "city": party_b_obj.city,
            "district": party_b_obj.district,
            "state": party_b_obj.state,
            "pin_code": party_b_obj.pin_code,
            "representative_name": party_b_obj.representative_name,
            "representative_designation": party_b_obj.representative_designation,
            "email": party_b_obj.email,
            "phone": party_b_obj.phone,
        }
        if party_b_obj
        else (agreement.party_b_snapshot or {})
    )

    terms = agreement.commercial_terms or {}

    return {
        "agreement_number": agreement.agreement_number or "",
        "agreement_title": agreement.title or "",
        "agreement_date": _format_date(agreement.document_date),
        "effective_date": _format_date(agreement.effective_date),
        "expiry_date": _format_date(agreement.expiry_date),
        "agreement_duration": agreement.duration_label or "",
        "reference_number": agreement.reference_number or "",
        "version_number": agreement.version_number or "1.0",
        "governing_state": agreement.governing_state or "",
        "governing_country": agreement.governing_country or "India",
        "party_a_name": pa.get("display_name") or pa.get("brand_name") or "",
        "party_a_legal_name": pa.get("legal_name") or "",
        "party_a_address": _format_party_address(pa),
        "party_a_representative": pa.get("representative_name") or pa.get("signatory_name") or "",
        "party_a_designation": pa.get("representative_designation") or pa.get("signatory_designation") or "Authorized Signatory",
        "party_a_email": pa.get("email") or "",
        "party_a_phone": pa.get("phone") or "",
        "party_b_name": pb.get("display_name") or pb.get("organisation_name") or "",
        "party_b_legal_name": pb.get("legal_name") or "",
        "party_b_affiliation": pb.get("affiliation_number") or "",
        "party_b_address": _format_party_address(pb),
        "party_b_representative": pb.get("representative_name") or pb.get("contact_person") or "",
        "party_b_designation": pb.get("representative_designation") or "Authorized Signatory",
        "party_b_email": pb.get("email") or "",
        "party_b_phone": pb.get("phone") or "",
        "professional_fee": str(terms.get("professional_fee_description") or terms.get("professional_fee") or ""),
        "payment_due_days": str(terms.get("payment_due_days") or ""),
        "replacement_period": str(terms.get("replacement_period") or ""),
        "non_solicitation_period": str(terms.get("non_solicitation_period") or ""),
        "confidentiality_period": str(terms.get("confidentiality_period") or ""),
        "notice_period": str(terms.get("notice_period") or "30 days"),
    }


def resolve_placeholders(text: str, context: dict[str, str], html_escape: bool = False) -> tuple[str, list[str]]:
    """
    Replace {{key}} placeholders in text using context.
    Returns (resolved_text, list_of_unresolved_keys).
    """
    if not text:
        return "", []

    unresolved: list[str] = []

    def _replace(match):
        key = match.group(1)
        val = context.get(key)
        if val is None or str(val).strip() == "":
            if key not in unresolved:
                unresolved.append(key)
            return match.group(0)
        str_val = str(val)
        return escape(str_val) if html_escape else str_val

    resolved = PLACEHOLDER_PATTERN.sub(_replace, text)
    return resolved, unresolved


def find_unresolved_in_agreement(agreement) -> list[dict]:
    """Check intro_statement and all clauses for unresolved placeholders."""
    context = build_placeholder_context(agreement)
    missing: list[dict] = []

    _, intro_missing = resolve_placeholders(agreement.intro_statement or "", context)
    if intro_missing:
        missing.append({"location": "Introduction", "variables": intro_missing})

    for clause in agreement.clauses.all().order_by("display_order"):
        _, title_missing = resolve_placeholders(clause.title or "", context)
        _, content_missing = resolve_placeholders(clause.content or "", context)
        combined = sorted(set(title_missing + content_missing))
        if combined:
            missing.append(
                {
                    "location": f"Clause {clause.clause_number}: {clause.title}",
                    "variables": combined,
                }
            )
    return missing
