from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.agreements.models import Agreement, AgreementClause, AgreementParty
from apps.audit.models import AuditLog, AuthorizedSignature
from apps.billing.models import (
    BusinessProfile,
    InvoiceClient,
    InvoiceDocument,
    InvoiceLineItem,
)


def _make_png_bytes(width=320, height=120, color=(20, 25, 60, 255)) -> bytes:
    img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    for x in range(20, width - 20):
        y = int(height / 2 + (x % 15) - 7)
        for dy in range(-2, 3):
            if 0 <= y + dy < height:
                img.putpixel((x, y + dy), color)
    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _make_user(email: str, role: str) -> User:
    return User.objects.create_user(
        email=email,
        password="StrongPassword!123",
        full_name=f"{role.title()} User",
        role=role,
        is_superuser=(role == "SUPER_ADMIN"),
        is_staff=(role in ("SUPER_ADMIN", "ADMIN", "MODERATOR")),
    )


@pytest.mark.django_db
class TestAuthorizedSignatureManagement:
    def setup_method(self):
        self.super_admin = _make_user("sig_super@example.com", "SUPER_ADMIN")
        self.admin = _make_user("sig_admin@example.com", "ADMIN")
        self.moderator = _make_user("sig_mod@example.com", "MODERATOR")
        self.employer = _make_user("sig_emp@example.com", "EMPLOYER_OWNER")
        self.candidate = _make_user("sig_cand@example.com", "CANDIDATE")

    def _client(self, user=None):
        client = APIClient()
        if user is not None:
            client.force_authenticate(user=user)
        return client

    def test_super_admin_upload_preview_and_replace_with_audit_logs(self):
        c = self._client(self.super_admin)

        # Initially empty
        r0 = c.get("/api/admin/settings/signature/")
        assert r0.status_code == 200
        assert r0.data["has_active_signature"] is False
        assert r0.data["status"] == "Not Uploaded"

        # Upload first signature
        png1 = _make_png_bytes(320, 120)
        f1 = SimpleUploadedFile("sig_v1.png", png1, content_type="image/png")
        r1 = c.post("/api/admin/settings/signature/upload/", {"signature_image": f1}, format="multipart")
        assert r1.status_code == 201
        assert r1.data["has_active_signature"] is True
        assert r1.data["signature"]["original_filename"] == "sig_v1.png"
        assert r1.data["signature"]["width_px"] == 320
        assert r1.data["signature"]["height_px"] == 120
        first_id = r1.data["signature"]["id"]

        # Preview returns image bytes
        rp = c.get("/api/admin/settings/signature/preview/")
        assert rp.status_code == 200
        assert rp["Content-Type"] == "image/png"
        assert rp["X-Content-Type-Options"] == "nosniff"
        body = b"".join(rp.streaming_content)
        assert body == png1

        # Replace signature -> archives previous, keeps history
        png2 = _make_png_bytes(400, 150, color=(10, 15, 45, 255))
        f2 = SimpleUploadedFile("sig_v2.png", png2, content_type="image/png")
        r2 = c.put("/api/admin/settings/signature/update/", {"signature_image": f2}, format="multipart")
        assert r2.status_code == 200
        assert r2.data["signature"]["id"] != first_id
        assert r2.data["signature"]["original_filename"] == "sig_v2.png"
        assert len(r2.data["history"]) == 2
        assert AuthorizedSignature.objects.filter(is_active=True).count() == 1
        assert AuthorizedSignature.objects.get(id=first_id).is_active is False

        # Audit logs recorded
        assert AuditLog.objects.filter(action="AUTHORIZED_SIGNATURE_UPLOADED", target_id=first_id).exists()
        assert AuditLog.objects.filter(action="AUTHORIZED_SIGNATURE_REPLACED").exists()

    def test_permissions_block_unauthorized_users(self):
        # Anonymous
        assert self._client().get("/api/admin/settings/signature/").status_code == 401

        # Candidate, Employer, Moderator cannot view or upload
        for user in (self.candidate, self.employer, self.moderator):
            c = self._client(user)
            assert c.get("/api/admin/settings/signature/").status_code == 403
            f = SimpleUploadedFile("x.png", _make_png_bytes(), content_type="image/png")
            assert c.post("/api/admin/settings/signature/upload/", {"signature_image": f}, format="multipart").status_code == 403
            assert c.get("/api/admin/settings/signature/preview/").status_code == 403

        # Regular ADMIN cannot upload/replace or open management detail
        ac = self._client(self.admin)
        assert ac.get("/api/admin/settings/signature/").status_code == 403
        f = SimpleUploadedFile("y.png", _make_png_bytes(), content_type="image/png")
        assert ac.post("/api/admin/settings/signature/upload/", {"signature_image": f}, format="multipart").status_code == 403

        # Regular ADMIN can read status (for invoice/agreement preview)
        assert ac.get("/api/admin/settings/signature/status/").status_code == 200

    def test_file_validations(self):
        c = self._client(self.super_admin)

        # SVG rejected
        svg = SimpleUploadedFile("bad.svg", b"<svg xmlns='http://www.w3.org/2000/svg'></svg>", content_type="image/svg+xml")
        assert c.post("/api/admin/settings/signature/upload/", {"signature_image": svg}, format="multipart").status_code == 400

        # Executable renamed to .png rejected
        exe = SimpleUploadedFile("evil.png", b"MZ\x90\x00\x03\x00\x00\x00", content_type="image/png")
        assert c.post("/api/admin/settings/signature/upload/", {"signature_image": exe}, format="multipart").status_code == 400

        # Empty file rejected
        empty = SimpleUploadedFile("empty.png", b"", content_type="image/png")
        assert c.post("/api/admin/settings/signature/upload/", {"signature_image": empty}, format="multipart").status_code == 400

        # Tiny dimensions rejected
        tiny = SimpleUploadedFile("tiny.png", _make_png_bytes(20, 10), content_type="image/png")
        assert c.post("/api/admin/settings/signature/upload/", {"signature_image": tiny}, format="multipart").status_code == 400

        # Over 5 MB rejected
        big = SimpleUploadedFile("big.png", _make_png_bytes() + b"\x00" * (5 * 1024 * 1024 + 100), content_type="image/png")
        assert c.post("/api/admin/settings/signature/upload/", {"signature_image": big}, format="multipart").status_code == 400

    def test_pdf_embedding_and_issued_document_immutability(self):
        c = self._client(self.super_admin)

        # Upload signature v1
        f1 = SimpleUploadedFile("v1.png", _make_png_bytes(320, 120, (25, 25, 112, 255)), content_type="image/png")
        r_up = c.post("/api/admin/settings/signature/upload/", {"signature_image": f1}, format="multipart")
        assert r_up.status_code == 201
        sig1_id = r_up.data["signature"]["id"]

        bp = BusinessProfile.objects.create(
            brand_name="ShikshaElite",
            legal_name="ShikshaElite Pvt Ltd",
            address_line="123 Main Rd",
            state="Karnataka",
            signatory_name="Mr. Authorized",
            signatory_designation="Director",
            is_default=True,
        )
        client_org = InvoiceClient.objects.create(
            organisation_name="Test School",
            billing_address="45 School Rd",
            state="Maharashtra",
        )

        # Create & generate invoice
        inv = InvoiceDocument.objects.create(
            invoice_number="SIG-TEST/2026-27/001",
            financial_year="2026-27",
            business_profile=bp,
            client=client_org,
            supplier_snapshot=bp.to_snapshot(),
            client_snapshot=client_org.to_snapshot(),
            subtotal=10000,
            grand_total=10000,
            balance_due=10000,
            created_by=self.super_admin,
        )
        InvoiceLineItem.objects.create(
            invoice=inv,
            description="Placement Fee",
            quantity=1,
            unit_price=10000,
            base_value=10000,
            total_amount=10000,
        )
        r_gen_inv = c.post(f"/api/v1/billing/invoices/{inv.id}/generate/")
        assert r_gen_inv.status_code == 200
        inv.refresh_from_db()
        assert inv.supplier_snapshot.get("authorized_signature_id") == sig1_id
        inv_pdf_v1 = c.get(f"/api/v1/billing/invoices/{inv.id}/download-pdf/").content
        assert b"/Subtype /Image" in inv_pdf_v1

        # Create & generate MOU
        mou = Agreement.objects.create(
            agreement_number="SE-TEST/MOU/2026-27/001",
            title="MEMORANDUM OF UNDERSTANDING",
            agreement_type="MOU",
            financial_year="2026-27",
            business_profile=bp,
            client=client_org,
            party_a_snapshot={"display_name": "ShikshaElite"},
            party_b_snapshot={"display_name": "Test School"},
            created_by=self.super_admin,
        )
        AgreementParty.objects.create(agreement=mou, party_role="PARTY_A", display_name="ShikshaElite", representative_name="Mr. A")
        AgreementParty.objects.create(agreement=mou, party_role="PARTY_B", display_name="Test School", representative_name="Ms. B")
        AgreementClause.objects.create(agreement=mou, clause_number="1", title="Scope", content="<p>Test scope clause.</p>", display_order=1)
        r_gen_mou = c.post(f"/api/v1/agreements/documents/{mou.id}/generate/")
        assert r_gen_mou.status_code == 200
        mou.refresh_from_db()
        assert mou.party_a_snapshot.get("authorized_signature_id") == sig1_id
        r_mou_dl = c.get(f"/api/v1/agreements/documents/{mou.id}/download-pdf/")
        mou_pdf_v1 = b"".join(r_mou_dl.streaming_content) if getattr(r_mou_dl, "streaming", False) else r_mou_dl.content
        assert b"/Subtype /Image" in mou_pdf_v1

        # Replace official signature with v2
        f2 = SimpleUploadedFile("v2.png", _make_png_bytes(450, 160, (120, 0, 0, 255)), content_type="image/png")
        r_rep = c.put("/api/admin/settings/signature/update/", {"signature_image": f2}, format="multipart")
        assert r_rep.status_code == 200

        # Previously issued Invoice & MOU PDFs remain BYTE-FOR-BYTE UNCHANGED
        inv_pdf_after = c.get(f"/api/v1/billing/invoices/{inv.id}/download-pdf/").content
        r_mou_after = c.get(f"/api/v1/agreements/documents/{mou.id}/download-pdf/")
        mou_pdf_after = b"".join(r_mou_after.streaming_content) if getattr(r_mou_after, "streaming", False) else r_mou_after.content
        assert inv_pdf_after == inv_pdf_v1
        assert mou_pdf_after == mou_pdf_v1
