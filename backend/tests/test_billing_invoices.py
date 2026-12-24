import io
from decimal import Decimal
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from pypdf import PdfReader
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.audit.models import AuditLog
from apps.billing.calculations import amount_to_indian_words, calculate_invoice_totals
from apps.billing.models import (
    BankAccount,
    BusinessProfile,
    InvoiceClient,
    InvoiceDocument,
)
from apps.billing.pdf_generator import generate_invoice_pdf_bytes


# ---------------------------------------------------------------------------
# Unit tests: Financial Calculation Engine & Indian Currency Words
# ---------------------------------------------------------------------------

def test_amount_to_indian_words_examples():
    assert amount_to_indian_words(Decimal("0.00")) == "Rupees Zero Only."
    assert amount_to_indian_words(Decimal("64000.00")) == "Rupees Sixty-Four Thousand Only."
    assert (
        amount_to_indian_words(Decimal("25333.33"))
        == "Rupees Twenty-Five Thousand Three Hundred Thirty-Three and Thirty-Three Paise Only."
    )
    assert (
        amount_to_indian_words(Decimal("12500000.50"))
        == "Rupees One Crore Twenty-Five Lakh and Fifty Paise Only."
    )


def test_gst_exclusive_intra_state():
    calc = calculate_invoice_totals(
        raw_items=[
            {"quantity": "1", "unit_price": "37000", "tax_rate": "18"},
            {"quantity": "1", "unit_price": "27000", "tax_rate": "18"},
        ],
        tax_treatment="EXCLUSIVE",
        supply_type="INTRA_STATE",
        apply_round_off=True,
    )
    assert calc.subtotal == Decimal("64000.00")
    assert calc.taxable_value == Decimal("64000.00")
    assert calc.cgst_amount == Decimal("5760.00")
    assert calc.sgst_amount == Decimal("5760.00")
    assert calc.igst_amount == Decimal("0.00")
    assert calc.total_tax == Decimal("11520.00")
    assert calc.grand_total == Decimal("75520.00")


def test_gst_exclusive_inter_state():
    calc = calculate_invoice_totals(
        raw_items=[{"quantity": "2", "unit_price": "10000", "tax_rate": "18"}],
        tax_treatment="EXCLUSIVE",
        supply_type="INTER_STATE",
    )
    assert calc.cgst_amount == Decimal("0.00")
    assert calc.sgst_amount == Decimal("0.00")
    assert calc.igst_amount == Decimal("3600.00")
    assert calc.grand_total == Decimal("23600.00")


def test_gst_inclusive_never_double_counts():
    calc = calculate_invoice_totals(
        raw_items=[{"quantity": "1", "unit_price": "11800", "tax_rate": "18"}],
        tax_treatment="INCLUSIVE",
        supply_type="INTRA_STATE",
    )
    assert calc.taxable_value == Decimal("10000.00")
    assert calc.total_tax == Decimal("1800.00")
    assert calc.cgst_amount == Decimal("900.00")
    assert calc.sgst_amount == Decimal("900.00")
    assert calc.grand_total == Decimal("11800.00")


def test_discounts_and_rounding():
    calc = calculate_invoice_totals(
        raw_items=[
            {"quantity": "1", "unit_price": "1000.00", "discount_amount": "100.00", "tax_rate": "18"},
        ],
        tax_treatment="EXCLUSIVE",
        supply_type="INTRA_STATE",
        invoice_discount_type="PERCENT",
        invoice_discount_value="10",
        apply_round_off=True,
        other_charges="0.40",
    )
    assert calc.subtotal == Decimal("1000.00")
    assert calc.item_discount_total == Decimal("100.00")
    assert calc.invoice_discount_amount == Decimal("90.00")
    assert calc.taxable_value == Decimal("810.00")
    assert calc.total_tax == Decimal("145.80")
    # 810 + 145.80 + 0.40 = 956.20 -> rounds to 956.00 (round_off = -0.20)
    assert calc.grand_total == Decimal("956.00")
    assert calc.round_off == Decimal("-0.20")


def test_exempt_consultancy_no_double_counting():
    calc = calculate_invoice_totals(
        raw_items=[
            {"quantity": "1", "unit_price": "14000.00", "standard_salary": "21000.00"},
            {"quantity": "1", "unit_price": "11333.33", "standard_salary": "17000.00"},
        ],
        tax_treatment="EXEMPT",
        apply_round_off=False,
        consultancy_enabled=True,
        consultancy_method="PER_DAY",
        consultancy_applicable_days=20,
        consultancy_billing_period_days=30,
        consultancy_include_in_total=False,
    )
    assert calc.standard_salary_total == Decimal("38000.00")
    assert calc.consultancy_calculated_fee == Decimal("25333.33")
    assert calc.total_tax == Decimal("0.00")
    assert calc.grand_total == Decimal("25333.33")
    assert "Twenty-Five Thousand Three Hundred Thirty-Three" in calc.amount_in_words


def test_partial_payment_balance_due():
    calc = calculate_invoice_totals(
        raw_items=[{"quantity": "1", "unit_price": "50000.00"}],
        tax_treatment="EXEMPT",
        amount_paid="20000.00",
    )
    assert calc.grand_total == Decimal("50000.00")
    assert calc.amount_paid == Decimal("20000.00")
    assert calc.balance_due == Decimal("30000.00")


# ---------------------------------------------------------------------------
# Integration tests: API, RBAC, Snapshot Immutability, PDF Generation
# ---------------------------------------------------------------------------

@pytest.fixture
def admin_user(db):
    return User.objects.create_user(
        email="finance@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Finance Admin",
        role=User.Role.ADMIN,
    )


@pytest.fixture
def candidate_user(db):
    return User.objects.create_user(
        email="teacher@shikshaelite.test",
        password="StrongPassword123!",
        full_name="Teacher User",
        role=User.Role.CANDIDATE,
    )


@pytest.mark.django_db
def test_rbac_blocks_unauthenticated_and_candidate(admin_user, candidate_user):
    anon = APIClient()
    assert anon.get("/api/v1/billing/invoices/").status_code == 401

    cand = APIClient()
    cand.force_authenticate(user=candidate_user)
    assert cand.get("/api/v1/billing/invoices/").status_code == 403
    assert cand.get("/api/v1/billing/bank-accounts/").status_code == 403


@pytest.mark.django_db
def test_full_invoice_lifecycle_and_snapshot_immutability(admin_user):
    client = APIClient()
    client.force_authenticate(user=admin_user)

    # 1. Create business profile
    bp_res = client.post(
        "/api/v1/billing/business-profiles/",
        {
            "brand_name": "EduConsult Pro",
            "legal_name": "EDUCONSULT LEGAL",
            "address_line": "12 MG Road",
            "city": "Bengaluru",
            "state": "Karnataka",
            "state_code": "29",
            "pin_code": "560001",
            "default_invoice_prefix": "EC",
            "is_default": True,
        },
        format="json",
    )
    assert bp_res.status_code == 201
    bp_id = bp_res.data["id"]

    # 2. Create client & bank account
    cl_res = client.post(
        "/api/v1/billing/clients/",
        {
            "organisation_name": "Sunrise Public School",
            "contact_person": "Principal",
            "billing_address": "Nagarbhavi, Bengaluru",
            "state": "Karnataka",
            "state_code": "29",
            "affiliation_number": "CBSE-12345",
        },
        format="json",
    )
    assert cl_res.status_code == 201
    cl_id = cl_res.data["id"]

    bank_res = client.post(
        "/api/v1/billing/bank-accounts/",
        {
            "business_profile": bp_id,
            "account_holder_name": "EduConsult Legal",
            "account_number": "999888777666",
            "bank_name": "Test Bank",
            "ifsc_code": "TEST0001234",
            "is_default": True,
        },
        format="json",
    )
    assert bank_res.status_code == 201
    bank_id = bank_res.data["id"]

    # 3. Create draft invoice (tampered grand_total must be ignored by backend)
    inv_res = client.post(
        "/api/v1/billing/invoices/",
        {
            "business_profile": bp_id,
            "client": cl_id,
            "bank_account": bank_id,
            "tax_treatment": "EXEMPT",
            "place_of_supply": "Karnataka (29)",
            "grand_total": "1.00",  # tampered!
            "items": [
                {
                    "sort_order": 1,
                    "service_category": "Teacher Recruitment Service",
                    "description": "Placement for Mathematics Teacher",
                    "candidate_name": "Candidate A",
                    "position": "Mathematics",
                    "experience": "3+ Years",
                    "standard_salary": "37000.00",
                    "sac_hsn_code": "998512",
                    "quantity": "1",
                    "unit_price": "37000.00",
                },
                {
                    "sort_order": 2,
                    "service_category": "Teacher Recruitment Service",
                    "description": "Placement for Hindi Teacher",
                    "candidate_name": "Candidate B",
                    "position": "Hindi",
                    "standard_salary": "27000.00",
                    "sac_hsn_code": "998512",
                    "quantity": "1",
                    "unit_price": "27000.00",
                },
            ],
        },
        format="json",
    )
    assert inv_res.status_code == 201
    inv_id = inv_res.data["id"]
    assert inv_res.data["invoice_number"].startswith("EC/")
    assert inv_res.data["grand_total"] == "64000.00"  # Server is source of truth
    assert inv_res.data["status"] == "DRAFT"

    # 4. Duplicate number prevention
    dup_num_res = client.post(
        "/api/v1/billing/invoices/",
        {
            "invoice_number": inv_res.data["invoice_number"],
            "tax_treatment": "EXEMPT",
            "items": [{"description": "Test", "quantity": "1", "unit_price": "100"}],
        },
        format="json",
    )
    assert dup_num_res.status_code == 400

    # 5. Generate invoice (locks & creates PDF)
    gen_res = client.post(f"/api/v1/billing/invoices/{inv_id}/generate/")
    assert gen_res.status_code == 200
    assert gen_res.data["status"] == "GENERATED"
    assert gen_res.data["is_locked"] is True
    assert gen_res.data["has_pdf"] is True
    assert AuditLog.objects.filter(action="INVOICE_GENERATED", target_id=inv_id).exists()

    # 6. Updating business profile does NOT alter generated invoice snapshot
    client.patch(
        f"/api/v1/billing/business-profiles/{bp_id}/",
        {"brand_name": "Renamed Corp"},
        format="json",
    )
    refetched = client.get(f"/api/v1/billing/invoices/{inv_id}/")
    assert refetched.data["supplier_snapshot"]["brand_name"] == "EduConsult Pro"

    # 7. Generated invoice cannot be edited or deleted
    assert client.patch(f"/api/v1/billing/invoices/{inv_id}/", {"notes": "hack"}, format="json").status_code == 400
    assert client.delete(f"/api/v1/billing/invoices/{inv_id}/").status_code == 400

    # 8. Download PDF & confirm selectable text
    pdf_res = client.get(f"/api/v1/billing/invoices/{inv_id}/download-pdf/")
    assert pdf_res.status_code == 200
    assert pdf_res["Content-Type"] == "application/pdf"
    reader = PdfReader(io.BytesIO(pdf_res.content))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)
    assert inv_res.data["invoice_number"] in text
    assert "Sunrise Public School" in text
    assert "EduConsult Pro" in text
    assert "Sixty-Four Thousand" in text

    # 9. Partial payment -> PARTIALLY_PAID, then Mark Paid -> PAID
    pay_res = client.post(
        f"/api/v1/billing/invoices/{inv_id}/record-payment/",
        {"amount": "24000.00", "payment_method": "UPI", "reference_number": "UPI123"},
        format="json",
    )
    assert pay_res.status_code == 200
    assert pay_res.data["status"] == "PARTIALLY_PAID"
    assert pay_res.data["balance_due"] == "40000.00"

    paid_res = client.post(f"/api/v1/billing/invoices/{inv_id}/mark-paid/", {}, format="json")
    assert paid_res.status_code == 200
    assert paid_res.data["status"] == "PAID"
    assert paid_res.data["balance_due"] == "0.00"

    # 10. Stats endpoint
    stats_res = client.get("/api/v1/billing/invoices/stats/")
    assert stats_res.status_code == 200
    assert stats_res.data["total_invoices"] == 1
    assert stats_res.data["paid_invoices"] == 1
    assert stats_res.data["total_collected_amount"] == "64000.00"

    # 11. Duplicate creates a new unlocked draft with unique number
    dup_res = client.post(f"/api/v1/billing/invoices/{inv_id}/duplicate/")
    assert dup_res.status_code == 201
    assert dup_res.data["status"] == "DRAFT"
    assert dup_res.data["invoice_number"] != inv_res.data["invoice_number"]

    # 12. Cancel draft/generated invoice
    cancel_res = client.post(
        f"/api/v1/billing/invoices/{dup_res.data['id']}/cancel/",
        {"reason": "Duplicate test"},
        format="json",
    )
    assert cancel_res.status_code == 200
    assert cancel_res.data["status"] == "CANCELLED"


@pytest.mark.django_db
def test_multipage_pdf_generation(admin_user):
    bp = BusinessProfile.objects.create(
        brand_name="MultiPage Corp",
        legal_name="MultiPage Legal",
        address_line="100 Main St",
        state="Karnataka",
    )
    cl = InvoiceClient.objects.create(
        organisation_name="Large School Network",
        billing_address="200 Campus Rd",
        state="Karnataka",
    )
    inv = InvoiceDocument.objects.create(
        invoice_number="MP/2026-27/001",
        financial_year="2026-27",
        business_profile=bp,
        client=cl,
        supplier_snapshot=bp.to_snapshot(),
        client_snapshot=cl.to_snapshot(),
        tax_treatment="EXCLUSIVE",
    )
    from apps.billing.models import InvoiceLineItem

    items = [
        InvoiceLineItem(
            invoice=inv,
            sort_order=i,
            service_category="Teacher Recruitment Service",
            description=f"Extended placement description for line item {i}. " * 2,
            candidate_name=f"Educator {i}",
            position="Senior Teacher",
            sac_hsn_code="998512",
            quantity=Decimal("1.00"),
            unit_price=Decimal("10000.00"),
            tax_rate=Decimal("18.00"),
            base_value=Decimal("10000.00"),
            tax_amount=Decimal("1800.00"),
            total_amount=Decimal("11800.00"),
        )
        for i in range(1, 26)
    ]
    InvoiceLineItem.objects.bulk_create(items)
    pdf_bytes = generate_invoice_pdf_bytes(inv)
    reader = PdfReader(io.BytesIO(pdf_bytes))
    assert len(reader.pages) >= 2
    assert "Page 1 of" in (reader.pages[0].extract_text() or "")
    # Repeating header check: description header appears on page 2 as well
    assert "DESCRIPTION OF SERVICE" in (reader.pages[1].extract_text() or "")
