import io
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from pypdf import PdfReader
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.agreements.models import (
    Agreement,
    AgreementAuditLog,
    AgreementClauseTemplate,
    AgreementTemplate,
)
from apps.agreements.sanitization import sanitize_clause_html


@pytest.fixture
def admin_user(db):
    return User.objects.create_user(
        email="agreements_admin@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Agreements Admin",
        role="ADMIN",
    )


@pytest.fixture
def candidate_user(db):
    return User.objects.create_user(
        email="candidate_agr@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Candidate User",
        role="CANDIDATE",
    )


@pytest.fixture
def moderator_user(db):
    return User.objects.create_user(
        email="moderator_agr@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Moderator User",
        role="MODERATOR",
    )


def test_html_sanitizer_strips_scripts_and_events():
    dirty = (
        '<p onclick="alert(1)">Hello <strong>World</strong>'
        '<script>evil()</script>'
        '<iframe src="https://evil.test"></iframe>'
        '<span style="color: #102A43; background: url(javascript:alert(1))">Safe</span></p>'
    )
    cleaned = sanitize_clause_html(dirty)
    assert "<script" not in cleaned.lower()
    assert "evil()" not in cleaned
    assert "<iframe" not in cleaned.lower()
    assert "onclick" not in cleaned.lower()
    assert "javascript:" not in cleaned.lower()
    assert "<strong>World</strong>" in cleaned
    assert "color: #102A43" in cleaned


@pytest.mark.django_db
def test_rbac_blocks_unauthorized_users(candidate_user, moderator_user):
    unauth = APIClient()
    assert unauth.get("/api/v1/agreements/documents/").status_code in (401, 403)

    cand = APIClient()
    cand.force_authenticate(user=candidate_user)
    assert cand.get("/api/v1/agreements/documents/").status_code == 403
    assert cand.get("/api/v1/agreements/templates/").status_code == 403

    mod = APIClient()
    mod.force_authenticate(user=moderator_user)
    assert mod.get("/api/v1/agreements/documents/").status_code == 403


@pytest.mark.django_db
def test_seed_templates_and_full_lifecycle(admin_user):
    call_command("seed_agreement_templates")
    assert AgreementTemplate.objects.count() >= 5
    assert AgreementClauseTemplate.objects.count() >= 10
    default_tpl = AgreementTemplate.objects.get(code="shikshaelite-educational-sla")
    assert default_tpl.is_default is True
    assert len(default_tpl.default_clauses) == 5

    client = APIClient()
    client.force_authenticate(user=admin_user)

    # Reuse BusinessProfile & InvoiceClient from billing
    bp = client.post(
        "/api/v1/billing/business-profiles/",
        {
            "brand_name": "ShikshaElite",
            "legal_name": "CHIRANJIVI",
            "address_line": "Govind Nivas Vali Layout, Bidar Main Road, Mahagaon",
            "district": "Kalaburagi",
            "state": "Karnataka",
            "pin_code": "585316",
            "signatory_name": "Mr. Chiranjivi",
            "signatory_designation": "Authorized Signatory",
            "tagline": "Complete Educational Solutions | Empowering Education | Elevating Futures",
            "is_default": True,
        },
        format="json",
    )
    assert bp.status_code == 201

    cl = client.post(
        "/api/v1/billing/clients/",
        {
            "organisation_name": "ULL Auremont School",
            "contact_person": "The President",
            "billing_address": "Nagarbhavi, Bengaluru",
            "city": "Bengaluru",
            "state": "Karnataka",
            "affiliation_number": "CBSE (Nursery to Grade 10)",
        },
        format="json",
    )
    assert cl.status_code == 201

    # 1. Create draft SLA using default template
    create_res = client.post(
        "/api/v1/agreements/documents/",
        {
            "title": "SERVICE LEVEL AGREEMENT",
            "agreement_type": "SLA",
            "business_profile": bp.data["id"],
            "client": cl.data["id"],
            "template": default_tpl.id,
            "document_date": "2026-11-02",
            "effective_date": "2026-11-02",
            "expiry_date": "2027-11-01",
            "governing_state": "Karnataka",
            "governing_country": "India",
            "commercial_terms": default_tpl.default_commercial_terms,
            "parties": [
                {
                    "party_role": "PARTY_A",
                    "display_name": "ShikshaElite",
                    "legal_name": "CHIRANJIVI",
                    "address": "Govind Nivas Vali Layout, Bidar Main Road, Mahagaon",
                    "district": "Kalaburagi",
                    "state": "Karnataka",
                    "pin_code": "585316",
                    "representative_name": "Mr. Chiranjivi",
                    "representative_designation": "Authorized Signatory",
                },
                {
                    "party_role": "PARTY_B",
                    "display_name": "ULL Auremont School",
                    "affiliation_number": "CBSE (Nursery to Grade 10)",
                    "address": "Nagarbhavi, Bengaluru",
                    "city": "Bengaluru",
                    "state": "Karnataka",
                    "representative_name": "The President",
                    "representative_designation": "President / Authorized Signatory",
                },
            ],
            "signatures": [
                {"party_role": "PARTY_A", "signatory_name": "Mr. Chiranjivi", "designation": "Authorized Signatory"},
                {"party_role": "PARTY_B", "signatory_name": "The President", "designation": "President / Authorized Signatory"},
            ],
        },
        format="json",
    )
    assert create_res.status_code == 201, create_res.data
    agr_id = create_res.data["id"]
    agr_num = create_res.data["agreement_number"]
    assert agr_num.startswith("SE/SLA/")
    assert len(create_res.data["clauses"]) == 5

    # 2. Preview PDF produces valid selectable text
    preview_res = client.get(f"/api/v1/agreements/documents/{agr_id}/preview-pdf/")
    assert preview_res.status_code == 200
    assert preview_res["Content-Type"] == "application/pdf"
    reader = PdfReader(io.BytesIO(preview_res.content))
    full_text = "\n".join(page.extract_text() or "" for page in reader.pages)
    assert "SERVICE LEVEL AGREEMENT" in full_text
    assert "ShikshaElite" in full_text
    assert "ULL Auremont School" in full_text
    assert "Ninety (90) Days" in full_text
    assert "Thirty (30) Days" in full_text
    assert "12 months" in full_text
    assert "{{" not in full_text

    # 3. Invalid signature upload rejected
    bad_file = SimpleUploadedFile("bad.exe", b"not-an-image", content_type="application/octet-stream")
    bad_res = client.post(
        f"/api/v1/agreements/documents/{agr_id}/upload-signature/",
        {"party_role": "PARTY_A", "signature_image": bad_file},
        format="multipart",
    )
    assert bad_res.status_code == 400

    # 4. Generate final agreement & lock
    gen_res = client.post(f"/api/v1/agreements/documents/{agr_id}/generate/", {}, format="json")
    assert gen_res.status_code == 200, gen_res.data
    assert gen_res.data["status"] == "GENERATED"
    assert gen_res.data["is_locked"] is True
    assert gen_res.data["has_pdf"] is True

    # 5. Generated agreement cannot be silently overwritten
    edit_res = client.patch(
        f"/api/v1/agreements/documents/{agr_id}/",
        {"title": "SILENTLY TAMPERED"},
        format="json",
    )
    assert edit_res.status_code == 400

    # 6. Controlled status transition & explicit signing
    sent_res = client.post(f"/api/v1/agreements/documents/{agr_id}/update-status/", {"status": "SENT"}, format="json")
    assert sent_res.status_code == 200
    assert sent_res.data["status"] == "SENT"

    sign_a = client.post(f"/api/v1/agreements/documents/{agr_id}/record-signature/", {"party_role": "PARTY_A"}, format="json")
    assert sign_a.status_code == 200
    assert sign_a.data["status"] == "PARTIALLY_SIGNED"

    sign_b = client.post(f"/api/v1/agreements/documents/{agr_id}/record-signature/", {"party_role": "PARTY_B"}, format="json")
    assert sign_b.status_code == 200
    assert sign_b.data["status"] == "SIGNED"

    # 7. Version history & audit logs recorded
    assert client.get(f"/api/v1/agreements/documents/{agr_id}/versions/").status_code == 200
    assert AgreementAuditLog.objects.filter(agreement_id=agr_id).count() >= 4

    # 8. Duplicate as amendment creates unlocked draft with bumped version
    amend_res = client.post(f"/api/v1/agreements/documents/{agr_id}/duplicate/", {"as_amendment": True}, format="json")
    assert amend_res.status_code == 201
    assert amend_res.data["status"] == "DRAFT"
    assert amend_res.data["version_number"] == "1.1"
    assert str(amend_res.data["parent_agreement"]) == str(agr_id)


@pytest.mark.django_db
def test_unresolved_placeholders_block_generation(admin_user):
    client = APIClient()
    client.force_authenticate(user=admin_user)

    res = client.post(
        "/api/v1/agreements/documents/",
        {
            "title": "TEST SLA",
            "agreement_type": "SLA",
            "clauses": [
                {
                    "clause_number": "1",
                    "title": "TERMS",
                    "content": "<p>Fee is {{professional_fee}} payable to {{party_a_name}}.</p>",
                    "display_order": 1,
                }
            ],
        },
        format="json",
    )
    assert res.status_code == 201
    agr_id = res.data["id"]

    gen_res = client.post(f"/api/v1/agreements/documents/{agr_id}/generate/", {}, format="json")
    assert gen_res.status_code == 400
    assert gen_res.data["unresolved"]
