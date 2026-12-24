import os
import uuid
from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.db import models
from django.utils import timezone


def get_private_agreement_storage() -> FileSystemStorage:
    """Private storage outside public MEDIA_ROOT for confidential agreements & signatures."""
    location = os.path.join(str(settings.PRIVATE_MEDIA_ROOT), "agreements")
    os.makedirs(location, exist_ok=True)
    return FileSystemStorage(location=location, base_url=None)


private_agreement_storage = get_private_agreement_storage()


def agreement_pdf_upload_path(instance, filename: str) -> str:
    fy = (getattr(instance, "financial_year", "") or "general").replace("/", "-")
    return f"pdfs/{fy}/{instance.id}/{filename}"


def agreement_version_pdf_upload_path(instance, filename: str) -> str:
    return f"versions/{instance.agreement_id}/{instance.version_number}/{filename}"


def agreement_signature_upload_path(instance, filename: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "png"
    return f"signatures/{instance.agreement_id}/{uuid.uuid4().hex}.{ext}"


class AgreementSequence(models.Model):
    """Atomic configurable sequence generator for agreement numbers (e.g. SE/AGR/2026-27/001)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    prefix = models.CharField(max_length=30, default="SE/AGR")
    financial_year = models.CharField(max_length=12, help_text="e.g. 2026-27")
    padding = models.PositiveSmallIntegerField(default=3)
    next_number = models.PositiveIntegerField(default=1)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("prefix", "financial_year")
        ordering = ["-financial_year", "prefix"]

    def format_number(self, seq_num: int) -> str:
        clean_prefix = (self.prefix or "SE/AGR").strip().strip("/")
        return f"{clean_prefix}/{self.financial_year}/{str(seq_num).zfill(self.padding)}"

    def __str__(self) -> str:
        return f"{self.prefix}/{self.financial_year} (next: {self.next_number})"


class AgreementType(models.TextChoices):
    MOU = "MOU", "Memorandum of Understanding (MOU)"
    SLA = "SLA", "Service Level Agreement (SLA)"
    SERVICE_AGREEMENT = "SERVICE_AGREEMENT", "Service Agreement"
    RECRUITMENT_AGREEMENT = "RECRUITMENT_AGREEMENT", "Recruitment Agreement"
    CONSULTANCY_AGREEMENT = "CONSULTANCY_AGREEMENT", "Consultancy Agreement"
    PARTNERSHIP_AGREEMENT = "PARTNERSHIP_AGREEMENT", "Business Partnership Agreement"
    VENDOR_AGREEMENT = "VENDOR_AGREEMENT", "Vendor Agreement"
    CUSTOM = "CUSTOM", "Custom Agreement"


class AgreementTemplate(models.Model):
    """Reusable MOU / SLA / Business Agreement template."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=180)
    code = models.SlugField(max_length=100, unique=True)
    description = models.TextField(blank=True)
    agreement_type = models.CharField(
        max_length=32, choices=AgreementType.choices, default=AgreementType.SLA
    )
    default_title = models.CharField(max_length=200, default="SERVICE LEVEL AGREEMENT")
    default_prefix = models.CharField(max_length=30, default="SE/AGR")
    default_governing_state = models.CharField(max_length=100, default="Karnataka")
    default_governing_country = models.CharField(max_length=80, default="India")
    default_language = models.CharField(max_length=40, default="English")
    default_intro_statement = models.TextField(
        default=(
            "This {{agreement_title}} is executed on this {{agreement_date}}, "
            "by and between:"
        )
    )
    default_commercial_terms = models.JSONField(default=dict, blank=True)
    default_signature_config = models.JSONField(default=dict, blank=True)
    default_clauses = models.JSONField(default=list, blank=True)
    is_default = models.BooleanField(default=False, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_agreement_templates",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_default", "name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.agreement_type})"


class AgreementClauseTemplate(models.Model):
    """Reusable individual clause library (optional & custom saved clauses)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=200)
    category = models.CharField(max_length=80, default="General", db_index=True)
    default_clause_number = models.CharField(max_length=20, blank=True)
    content = models.TextField()
    is_mandatory = models.BooleanField(default=False)
    is_suggested = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    display_order = models.PositiveIntegerField(default=100)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_clause_templates",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_order", "title"]

    def __str__(self) -> str:
        return f"{self.title} ({self.category})"


class Agreement(models.Model):
    """Core MOU / SLA / Business Agreement document."""

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        GENERATED = "GENERATED", "Generated"
        SENT = "SENT", "Sent"
        VIEWED = "VIEWED", "Viewed"
        AWAITING_SIGNATURE = "AWAITING_SIGNATURE", "Awaiting Signature"
        PARTIALLY_SIGNED = "PARTIALLY_SIGNED", "Partially Signed"
        SIGNED = "SIGNED", "Signed"
        EXPIRED = "EXPIRED", "Expired"
        TERMINATED = "TERMINATED", "Terminated"
        CANCELLED = "CANCELLED", "Cancelled"
        ARCHIVED = "ARCHIVED", "Archived"

    class SignaturePlacement(models.TextChoices):
        INLINE = "INLINE", "Follow Content Naturally"
        DEDICATED_PAGE = "DEDICATED_PAGE", "Dedicated Signature Page"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    agreement_number = models.CharField(max_length=64, unique=True, db_index=True)
    title = models.CharField(max_length=220, default="SERVICE LEVEL AGREEMENT")
    agreement_type = models.CharField(
        max_length=32, choices=AgreementType.choices, default=AgreementType.SLA, db_index=True
    )
    document_date = models.DateField(default=timezone.localdate, db_index=True)
    effective_date = models.DateField(default=timezone.localdate)
    expiry_date = models.DateField(null=True, blank=True, db_index=True)
    duration_label = models.CharField(max_length=120, blank=True, default="12 Months")
    reference_number = models.CharField(max_length=120, blank=True)
    version_number = models.CharField(max_length=24, default="1.0")
    governing_state = models.CharField(max_length=100, default="Karnataka")
    governing_country = models.CharField(max_length=80, default="India")
    language = models.CharField(max_length=40, default="English")
    financial_year = models.CharField(max_length=12, db_index=True)
    intro_statement = models.TextField(
        default=(
            "This {{agreement_title}} is executed on this {{agreement_date}}, "
            "by and between:"
        )
    )

    # Reused Invoice Generator relationships
    business_profile = models.ForeignKey(
        "billing.BusinessProfile",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="agreements",
    )
    client = models.ForeignKey(
        "billing.InvoiceClient",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="agreements",
    )
    bank_account = models.ForeignKey(
        "billing.BankAccount",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="agreements",
    )
    template = models.ForeignKey(
        AgreementTemplate,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="agreements",
    )
    parent_agreement = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="amendments",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_agreements",
    )

    # Immutable snapshots (frozen upon generation)
    party_a_snapshot = models.JSONField(default=dict, blank=True)
    party_b_snapshot = models.JSONField(default=dict, blank=True)
    bank_snapshot = models.JSONField(default=dict, blank=True)

    # Configurable commercial & legal variables
    commercial_terms = models.JSONField(default=dict, blank=True)

    # Signature layout preference
    signature_placement = models.CharField(
        max_length=20,
        choices=SignaturePlacement.choices,
        default=SignaturePlacement.INLINE,
    )
    legal_disclaimer_acknowledged = models.BooleanField(default=False)

    # Status & lifecycle timestamps
    status = models.CharField(
        max_length=24, choices=Status.choices, default=Status.DRAFT, db_index=True
    )
    is_locked = models.BooleanField(default=False)
    generated_at = models.DateTimeField(null=True, blank=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    viewed_at = models.DateTimeField(null=True, blank=True)
    signed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancellation_reason = models.TextField(blank=True)
    archived_at = models.DateTimeField(null=True, blank=True)

    pdf_file = models.FileField(
        upload_to=agreement_pdf_upload_path,
        storage=private_agreement_storage,
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at", "-created_at"]
        indexes = [
            models.Index(fields=["status", "agreement_type"]),
            models.Index(fields=["financial_year", "status"]),
            models.Index(fields=["expiry_date", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.agreement_number} - {self.title} ({self.status})"


class AgreementParty(models.Model):
    """Structured Party A (Service Provider) or Party B (Client/Institution) details."""

    class Role(models.TextChoices):
        PARTY_A = "PARTY_A", "Party A (Service Provider)"
        PARTY_B = "PARTY_B", "Party B (Client / Institution)"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    agreement = models.ForeignKey(Agreement, on_delete=models.CASCADE, related_name="parties")
    party_role = models.CharField(max_length=16, choices=Role.choices)
    display_name = models.CharField(max_length=200)
    legal_name = models.CharField(max_length=200, blank=True)
    organization_type = models.CharField(max_length=120, blank=True)
    affiliation_number = models.CharField(max_length=150, blank=True)
    address = models.TextField(blank=True)
    city = models.CharField(max_length=100, blank=True)
    district = models.CharField(max_length=100, blank=True)
    state = models.CharField(max_length=100, blank=True)
    pin_code = models.CharField(max_length=15, blank=True)
    country = models.CharField(max_length=80, default="India")
    gstin = models.CharField(max_length=20, blank=True)
    pan = models.CharField(max_length=15, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    website = models.URLField(blank=True)
    representative_name = models.CharField(max_length=150, blank=True)
    representative_designation = models.CharField(max_length=120, blank=True)

    class Meta:
        unique_together = ("agreement", "party_role")
        ordering = ["party_role"]

    def to_snapshot(self) -> dict:
        return {
            "party_role": self.party_role,
            "display_name": self.display_name,
            "legal_name": self.legal_name,
            "organization_type": self.organization_type,
            "affiliation_number": self.affiliation_number,
            "address": self.address,
            "city": self.city,
            "district": self.district,
            "state": self.state,
            "pin_code": self.pin_code,
            "country": self.country,
            "gstin": self.gstin,
            "pan": self.pan,
            "email": self.email,
            "phone": self.phone,
            "website": self.website,
            "representative_name": self.representative_name,
            "representative_designation": self.representative_designation,
        }

    def __str__(self) -> str:
        return f"{self.party_role}: {self.display_name}"


class AgreementClause(models.Model):
    """Dynamic clause within an agreement."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    agreement = models.ForeignKey(Agreement, on_delete=models.CASCADE, related_name="clauses")
    clause_number = models.CharField(max_length=20)
    title = models.CharField(max_length=220)
    content = models.TextField(blank=True)
    is_mandatory = models.BooleanField(default=False)
    is_highlighted = models.BooleanField(default=False)
    display_order = models.PositiveIntegerField(default=1)

    class Meta:
        ordering = ["display_order", "id"]

    def __str__(self) -> str:
        return f"{self.clause_number}. {self.title}"


class AgreementSignature(models.Model):
    """Two-party + optional witness signature block with private image storage."""

    class Role(models.TextChoices):
        PARTY_A = "PARTY_A", "Party A (Service Provider)"
        PARTY_B = "PARTY_B", "Party B (Client / Institution)"
        WITNESS_1 = "WITNESS_1", "Witness 1"
        WITNESS_2 = "WITNESS_2", "Witness 2"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    agreement = models.ForeignKey(Agreement, on_delete=models.CASCADE, related_name="signatures")
    party_role = models.CharField(max_length=16, choices=Role.choices)
    signatory_name = models.CharField(max_length=150, blank=True)
    designation = models.CharField(max_length=150, blank=True)
    signature_date = models.DateField(null=True, blank=True)
    signature_image = models.ImageField(
        upload_to=agreement_signature_upload_path,
        storage=private_agreement_storage,
        null=True,
        blank=True,
    )
    seal_image = models.ImageField(
        upload_to=agreement_signature_upload_path,
        storage=private_agreement_storage,
        null=True,
        blank=True,
    )
    # Explicit auditable signing state (NEVER auto-set when an image is uploaded)
    is_signed = models.BooleanField(default=False)
    signed_at = models.DateTimeField(null=True, blank=True)
    signed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="signed_agreement_blocks",
    )
    signed_ip = models.GenericIPAddressField(null=True, blank=True)

    class Meta:
        unique_together = ("agreement", "party_role")
        ordering = ["party_role"]

    def __str__(self) -> str:
        return f"{self.party_role} - {self.signatory_name or 'Unnamed'}"


class AgreementVersion(models.Model):
    """Immutable version history snapshot saved on generation or revision."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    agreement = models.ForeignKey(Agreement, on_delete=models.CASCADE, related_name="versions")
    version_number = models.CharField(max_length=24)
    snapshot_data = models.JSONField(default=dict)
    pdf_file = models.FileField(
        upload_to=agreement_version_pdf_upload_path,
        storage=private_agreement_storage,
        null=True,
        blank=True,
    )
    change_summary = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_agreement_versions",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.agreement.agreement_number} v{self.version_number}"


class AgreementAuditLog(models.Model):
    """Append-only audit trail specific to an Agreement."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    agreement = models.ForeignKey(Agreement, on_delete=models.CASCADE, related_name="audit_logs")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="agreement_audit_logs",
    )
    actor_email = models.EmailField(blank=True)
    action = models.CharField(max_length=100, db_index=True)
    metadata = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.action} on {self.agreement.agreement_number}"
