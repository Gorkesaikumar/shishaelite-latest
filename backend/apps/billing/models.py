import uuid
from decimal import Decimal
from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone


# ---------------------------------------------------------------------------
# Existing MVP package & legacy invoice models (preserved for compatibility)
# ---------------------------------------------------------------------------

class EmployerPackage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    price_inr = models.PositiveIntegerField(default=0)
    job_post_limit = models.PositiveIntegerField(default=5)
    validity_days = models.PositiveIntegerField(default=30)
    is_active = models.BooleanField(default=False)  # Disabled for free MVP launch
    created_at = models.DateTimeField(auto_now_add=True)


class Invoice(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organisation = models.ForeignKey(
        "employers.EmployerOrganisation", on_delete=models.CASCADE, related_name="invoices"
    )
    package = models.ForeignKey(EmployerPackage, on_delete=models.SET_NULL, null=True)
    amount_inr = models.PositiveIntegerField()
    tax_inr = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=20, default="PENDING")
    issued_at = models.DateTimeField(auto_now_add=True)


# ---------------------------------------------------------------------------
# Dynamic ERP Invoice Generator Models
# ---------------------------------------------------------------------------

def business_logo_upload_path(instance, filename: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "png"
    return f"billing/logos/{instance.id or 'new'}/{uuid.uuid4().hex}.{ext}"


def invoice_pdf_upload_path(instance, filename: str) -> str:
    fy = (instance.financial_year or "general").replace("/", "-")
    return f"billing/invoices/{fy}/{instance.id}/{filename}"


class BusinessProfile(models.Model):
    """Reusable supplier / issuing entity profile."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="business_profiles",
    )
    brand_name = models.CharField(max_length=150)
    legal_name = models.CharField(max_length=200)
    gstin = models.CharField(max_length=20, blank=True)
    pan = models.CharField(max_length=15, blank=True)
    address_line = models.TextField()
    city = models.CharField(max_length=100, blank=True)
    district = models.CharField(max_length=100, blank=True)
    state = models.CharField(max_length=100)
    state_code = models.CharField(max_length=10, blank=True)
    pin_code = models.CharField(max_length=15, blank=True)
    country = models.CharField(max_length=80, default="India")
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    website = models.URLField(blank=True)
    logo = models.ImageField(upload_to=business_logo_upload_path, null=True, blank=True)
    signatory_name = models.CharField(max_length=150, blank=True)
    signatory_designation = models.CharField(max_length=120, blank=True)
    tagline = models.CharField(max_length=255, blank=True)
    default_declaration = models.TextField(
        default=(
            "We declare that the particulars stated in this invoice are true "
            "and correct to the best of our knowledge and belief."
        )
    )
    default_invoice_prefix = models.CharField(max_length=20, default="INV")
    is_default = models.BooleanField(default=False, db_index=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_default", "-updated_at"]

    def __str__(self) -> str:
        return f"{self.brand_name} ({self.legal_name})"

    def to_snapshot(self) -> dict:
        logo_path = self.logo.name if self.logo else ""
        return {
            "id": str(self.id),
            "brand_name": self.brand_name,
            "legal_name": self.legal_name,
            "gstin": self.gstin,
            "pan": self.pan,
            "address_line": self.address_line,
            "city": self.city,
            "district": self.district,
            "state": self.state,
            "state_code": self.state_code,
            "pin_code": self.pin_code,
            "country": self.country,
            "email": self.email,
            "phone": self.phone,
            "website": self.website,
            "logo_path": logo_path,
            "signatory_name": self.signatory_name,
            "signatory_designation": self.signatory_designation,
            "tagline": self.tagline,
        }


class InvoiceClient(models.Model):
    """Reusable client / billed-to directory."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organisation_name = models.CharField(max_length=200, db_index=True)
    legal_name = models.CharField(max_length=200, blank=True)
    contact_person = models.CharField(max_length=150, blank=True)
    gstin = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    billing_address = models.TextField()
    city = models.CharField(max_length=100, blank=True)
    district = models.CharField(max_length=100, blank=True)
    state = models.CharField(max_length=100)
    state_code = models.CharField(max_length=10, blank=True)
    pin_code = models.CharField(max_length=15, blank=True)
    country = models.CharField(max_length=80, default="India")
    affiliation_number = models.CharField(max_length=150, blank=True)
    organization_type = models.CharField(max_length=120, blank=True)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_invoice_clients",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["organisation_name", "-updated_at"]

    def __str__(self) -> str:
        return self.organisation_name

    def to_snapshot(self) -> dict:
        return {
            "id": str(self.id),
            "organisation_name": self.organisation_name,
            "legal_name": self.legal_name,
            "contact_person": self.contact_person,
            "gstin": self.gstin,
            "email": self.email,
            "phone": self.phone,
            "billing_address": self.billing_address,
            "city": self.city,
            "district": self.district,
            "state": self.state,
            "state_code": self.state_code,
            "pin_code": self.pin_code,
            "country": self.country,
            "affiliation_number": self.affiliation_number,
            "organization_type": self.organization_type,
        }


class BankAccount(models.Model):
    """Configurable bank accounts for invoice payment details."""

    class AccountType(models.TextChoices):
        CURRENT = "CURRENT", "Current Account"
        SAVINGS = "SAVINGS", "Savings Account"
        OD = "OD", "Overdraft / CC"
        OTHER = "OTHER", "Other"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business_profile = models.ForeignKey(
        BusinessProfile,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="bank_accounts",
    )
    label = models.CharField(max_length=120, blank=True, help_text="Internal label e.g. Primary Current")
    account_holder_name = models.CharField(max_length=180)
    account_number = models.CharField(max_length=60)
    bank_name = models.CharField(max_length=150)
    branch = models.CharField(max_length=150, blank=True)
    ifsc_code = models.CharField(max_length=20)
    account_type = models.CharField(max_length=20, choices=AccountType.choices, default=AccountType.CURRENT)
    upi_id = models.CharField(max_length=120, blank=True)
    payment_instructions = models.TextField(blank=True)
    is_default = models.BooleanField(default=False, db_index=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_default", "bank_name"]

    def __str__(self) -> str:
        return f"{self.bank_name} - {self.account_holder_name}"

    def to_snapshot(self) -> dict:
        return {
            "id": str(self.id),
            "account_holder_name": self.account_holder_name,
            "account_number": self.account_number,
            "bank_name": self.bank_name,
            "branch": self.branch,
            "ifsc_code": self.ifsc_code,
            "account_type": self.account_type,
            "upi_id": self.upi_id,
            "payment_instructions": self.payment_instructions,
        }


class InvoiceSequence(models.Model):
    """Atomic sequence generator ensuring unique invoice numbers per prefix & FY."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    prefix = models.CharField(max_length=20, default="INV")
    financial_year = models.CharField(max_length=12, help_text="e.g. 2026-27")
    padding = models.PositiveSmallIntegerField(default=3)
    next_number = models.PositiveIntegerField(default=1)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("prefix", "financial_year")
        ordering = ["-financial_year", "prefix"]

    def format_number(self, seq_num: int) -> str:
        return f"{self.prefix}/{self.financial_year}/{str(seq_num).zfill(self.padding)}"


class InvoiceTemplate(models.Model):
    """Reusable invoice template storing defaults (tax mode, declaration, notes, prefix)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    invoice_type = models.CharField(max_length=40, default="TAX_INVOICE")
    tax_treatment = models.CharField(max_length=20, default="EXCLUSIVE")
    default_tax_rate = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))
    declaration = models.TextField(blank=True)
    payment_terms = models.TextField(blank=True)
    notes = models.TextField(blank=True)
    default_prefix = models.CharField(max_length=20, default="INV")
    is_default = models.BooleanField(default=False)
    config = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_default", "name"]

    def __str__(self) -> str:
        return self.name


class InvoiceDocument(models.Model):
    """Enterprise dynamic invoice record with immutable financial snapshots after issuance."""

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        GENERATED = "GENERATED", "Generated"
        SENT = "SENT", "Sent"
        PARTIALLY_PAID = "PARTIALLY_PAID", "Partially Paid"
        PAID = "PAID", "Paid"
        OVERDUE = "OVERDUE", "Overdue"
        CANCELLED = "CANCELLED", "Cancelled"

    class InvoiceType(models.TextChoices):
        TAX_INVOICE = "TAX_INVOICE", "Tax Invoice"
        BILL_OF_SUPPLY = "BILL_OF_SUPPLY", "Bill of Supply"
        PROFORMA = "PROFORMA", "Proforma Invoice"
        CONSULTANCY = "CONSULTANCY", "Consultancy Invoice"
        CREDIT_NOTE = "CREDIT_NOTE", "Credit Note"

    class TaxTreatment(models.TextChoices):
        EXCLUSIVE = "EXCLUSIVE", "GST Exclusive"
        INCLUSIVE = "INCLUSIVE", "GST Inclusive"
        EXEMPT = "EXEMPT", "Tax Exempt"
        ZERO_RATED = "ZERO_RATED", "Zero Rated"

    class SupplyType(models.TextChoices):
        INTRA_STATE = "INTRA_STATE", "Intra-State (CGST + SGST)"
        INTER_STATE = "INTER_STATE", "Inter-State (IGST)"

    class ConsultancyMethod(models.TextChoices):
        FIXED = "FIXED", "Fixed Amount"
        PERCENTAGE = "PERCENTAGE", "Percentage of Salary"
        PER_DAY = "PER_DAY", "Per-Day Calculation"
        CUSTOM = "CUSTOM", "Custom Amount"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invoice_number = models.CharField(max_length=64, unique=True, db_index=True)
    invoice_date = models.DateField(default=timezone.localdate, db_index=True)
    due_date = models.DateField(null=True, blank=True)
    financial_year = models.CharField(max_length=12, db_index=True)
    invoice_type = models.CharField(max_length=30, choices=InvoiceType.choices, default=InvoiceType.CONSULTANCY)
    place_of_supply = models.CharField(max_length=120, blank=True)
    place_of_supply_state_code = models.CharField(max_length=10, blank=True)
    currency = models.CharField(max_length=10, default="INR")
    reverse_charge = models.BooleanField(default=False)
    reference_number = models.CharField(max_length=100, blank=True)

    # Relationships
    business_profile = models.ForeignKey(
        BusinessProfile, on_delete=models.SET_NULL, null=True, blank=True, related_name="invoices"
    )
    client = models.ForeignKey(
        InvoiceClient, on_delete=models.SET_NULL, null=True, blank=True, related_name="invoices"
    )
    bank_account = models.ForeignKey(
        BankAccount, on_delete=models.SET_NULL, null=True, blank=True, related_name="invoices"
    )
    template = models.ForeignKey(
        InvoiceTemplate, on_delete=models.SET_NULL, null=True, blank=True, related_name="invoices"
    )
    amended_from = models.ForeignKey(
        "self", on_delete=models.SET_NULL, null=True, blank=True, related_name="amendments"
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_invoices"
    )

    # Immutable snapshots (frozen on generation)
    supplier_snapshot = models.JSONField(default=dict, blank=True)
    client_snapshot = models.JSONField(default=dict, blank=True)
    bank_snapshot = models.JSONField(default=dict, blank=True)

    # Tax & Discount Configuration
    tax_treatment = models.CharField(max_length=20, choices=TaxTreatment.choices, default=TaxTreatment.EXEMPT)
    supply_type = models.CharField(max_length=20, choices=SupplyType.choices, default=SupplyType.INTRA_STATE)
    invoice_discount_type = models.CharField(
        max_length=12,
        choices=[("FIXED", "Fixed"), ("PERCENT", "Percent")],
        default="FIXED",
    )
    invoice_discount_value = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00"), validators=[MinValueValidator(Decimal("0.00"))]
    )
    other_charges = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00"), validators=[MinValueValidator(Decimal("0.00"))]
    )
    other_charges_label = models.CharField(max_length=120, blank=True, default="Other Charges")
    apply_round_off = models.BooleanField(default=True)

    # Optional Consultancy / Recruitment Charges section
    consultancy_enabled = models.BooleanField(default=False)
    consultancy_label = models.CharField(
        max_length=180, blank=True, default="Consultancy Charges / Recruitment Charges"
    )
    consultancy_method = models.CharField(
        max_length=20, choices=ConsultancyMethod.choices, default=ConsultancyMethod.FIXED
    )
    standard_salary_total = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    consultancy_fee_value = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    consultancy_percentage = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))
    consultancy_applicable_days = models.PositiveIntegerField(null=True, blank=True)
    consultancy_billing_period_days = models.PositiveIntegerField(default=30)
    consultancy_billing_period_label = models.CharField(max_length=80, blank=True)
    consultancy_other_charges = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    consultancy_calculated_fee = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    consultancy_include_in_total = models.BooleanField(
        default=False,
        help_text="False when consultancy fee is already represented by line items (prevents double-counting).",
    )

    # Server-calculated monetary totals (source of truth)
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    item_discount_total = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    invoice_discount_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    total_discount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    taxable_value = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    cgst_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    sgst_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    igst_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    total_tax = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    round_off = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    grand_total = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    amount_paid = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    balance_due = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    amount_in_words = models.CharField(max_length=500, blank=True)

    # Document text
    declaration = models.TextField(
        default=(
            "We declare that the particulars stated in this invoice are true "
            "and correct to the best of our knowledge and belief."
        )
    )
    notes = models.TextField(blank=True)
    terms_and_conditions = models.TextField(blank=True)

    # Workflow & storage
    status = models.CharField(max_length=24, choices=Status.choices, default=Status.DRAFT, db_index=True)
    is_locked = models.BooleanField(default=False)
    generated_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancellation_reason = models.TextField(blank=True)
    pdf_file = models.FileField(upload_to=invoice_pdf_upload_path, null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-invoice_date", "-created_at"]
        indexes = [
            models.Index(fields=["status", "invoice_date"]),
            models.Index(fields=["financial_year", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.invoice_number} ({self.status})"


class InvoiceLineItem(models.Model):
    """Line item belonging to an InvoiceDocument."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invoice = models.ForeignKey(InvoiceDocument, on_delete=models.CASCADE, related_name="items")
    sort_order = models.PositiveIntegerField(default=1)
    service_category = models.CharField(max_length=150, blank=True)
    description = models.TextField()
    candidate_name = models.CharField(max_length=150, blank=True)
    position = models.CharField(max_length=150, blank=True)
    experience = models.CharField(max_length=80, blank=True)
    date_of_joining = models.DateField(null=True, blank=True)
    standard_salary = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    sac_hsn_code = models.CharField(max_length=30, blank=True)
    quantity = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("1.00"), validators=[MinValueValidator(Decimal("0.01"))]
    )
    unit_price = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00"), validators=[MinValueValidator(Decimal("0.00"))]
    )
    discount_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00"), validators=[MinValueValidator(Decimal("0.00"))]
    )
    tax_rate = models.DecimalField(
        max_digits=6, decimal_places=2, default=Decimal("0.00"), validators=[MinValueValidator(Decimal("0.00"))]
    )
    base_value = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    tax_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    total_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))

    class Meta:
        ordering = ["sort_order", "id"]

    def __str__(self) -> str:
        return f"#{self.sort_order} {self.service_category or self.description[:40]}"


class InvoicePayment(models.Model):
    """Partial or full payment record for an InvoiceDocument."""

    class Method(models.TextChoices):
        BANK_TRANSFER = "BANK_TRANSFER", "Bank Transfer (NEFT/RTGS/IMPS)"
        UPI = "UPI", "UPI"
        CHEQUE = "CHEQUE", "Cheque"
        CASH = "CASH", "Cash"
        CARD = "CARD", "Card"
        OTHER = "OTHER", "Other"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invoice = models.ForeignKey(InvoiceDocument, on_delete=models.CASCADE, related_name="payments")
    amount = models.DecimalField(
        max_digits=14, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))]
    )
    payment_date = models.DateField(default=timezone.localdate)
    payment_method = models.CharField(max_length=24, choices=Method.choices, default=Method.BANK_TRANSFER)
    reference_number = models.CharField(max_length=120, blank=True)
    notes = models.TextField(blank=True)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="recorded_payments"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-payment_date", "-created_at"]

    def __str__(self) -> str:
        return f"{self.amount} on {self.payment_date} ({self.invoice.invoice_number})"
