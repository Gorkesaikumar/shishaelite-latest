from decimal import Decimal
from django.db import transaction
from rest_framework import serializers

from .calculations import (
    calculate_invoice_totals,
    current_financial_year,
    to_decimal,
)
from .models import (
    BankAccount,
    BusinessProfile,
    InvoiceClient,
    InvoiceDocument,
    InvoiceLineItem,
    InvoicePayment,
    InvoiceSequence,
    InvoiceTemplate,
)

ALLOWED_LOGO_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}
MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024  # 2 MB


def validate_logo_file(file_obj):
    if not file_obj:
        return file_obj
    if file_obj.size > MAX_LOGO_SIZE_BYTES:
        raise serializers.ValidationError("Logo file must be 2 MB or smaller.")
    ext = file_obj.name.rsplit(".", 1)[-1].lower() if "." in file_obj.name else ""
    if ext not in ALLOWED_LOGO_EXTENSIONS:
        raise serializers.ValidationError(
            f"Unsupported logo format '.{ext}'. Allowed: PNG, JPG, JPEG, WEBP."
        )
    content_type = getattr(file_obj, "content_type", "") or ""
    if content_type and not content_type.startswith("image/"):
        raise serializers.ValidationError("Uploaded file must be a valid image.")
    return file_obj


class BusinessProfileSerializer(serializers.ModelSerializer):
    logo_url = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = BusinessProfile
        fields = [
            "id",
            "brand_name",
            "legal_name",
            "gstin",
            "pan",
            "address_line",
            "city",
            "district",
            "state",
            "state_code",
            "pin_code",
            "country",
            "email",
            "phone",
            "website",
            "logo",
            "logo_url",
            "signatory_name",
            "signatory_designation",
            "tagline",
            "default_declaration",
            "default_invoice_prefix",
            "is_default",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "logo_url", "created_at", "updated_at"]

    def get_logo_url(self, obj):
        if obj.logo:
            request = self.context.get("request")
            return request.build_absolute_uri(obj.logo.url) if request else obj.logo.url
        return None

    def validate_logo(self, value):
        return validate_logo_file(value)

    def create(self, validated_data):
        if validated_data.get("is_default"):
            BusinessProfile.objects.filter(is_default=True).update(is_default=False)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        if validated_data.get("is_default"):
            BusinessProfile.objects.exclude(pk=instance.pk).filter(is_default=True).update(is_default=False)
        return super().update(instance, validated_data)


class InvoiceClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = InvoiceClient
        fields = [
            "id",
            "organisation_name",
            "legal_name",
            "contact_person",
            "gstin",
            "email",
            "phone",
            "billing_address",
            "city",
            "district",
            "state",
            "state_code",
            "pin_code",
            "country",
            "affiliation_number",
            "organization_type",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class BankAccountSerializer(serializers.ModelSerializer):
    class Meta:
        model = BankAccount
        fields = [
            "id",
            "business_profile",
            "label",
            "account_holder_name",
            "account_number",
            "bank_name",
            "branch",
            "ifsc_code",
            "account_type",
            "upi_id",
            "payment_instructions",
            "is_default",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def create(self, validated_data):
        if validated_data.get("is_default"):
            BankAccount.objects.filter(is_default=True).update(is_default=False)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        if validated_data.get("is_default"):
            BankAccount.objects.exclude(pk=instance.pk).filter(is_default=True).update(is_default=False)
        return super().update(instance, validated_data)


class InvoiceTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = InvoiceTemplate
        fields = [
            "id",
            "name",
            "description",
            "invoice_type",
            "tax_treatment",
            "default_tax_rate",
            "declaration",
            "payment_terms",
            "notes",
            "default_prefix",
            "is_default",
            "config",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class InvoiceLineItemSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(required=False)

    class Meta:
        model = InvoiceLineItem
        fields = [
            "id",
            "sort_order",
            "service_category",
            "description",
            "candidate_name",
            "position",
            "experience",
            "date_of_joining",
            "standard_salary",
            "sac_hsn_code",
            "quantity",
            "unit_price",
            "discount_amount",
            "tax_rate",
            "base_value",
            "tax_amount",
            "total_amount",
        ]
        read_only_fields = ["base_value", "tax_amount", "total_amount"]


class InvoicePaymentSerializer(serializers.ModelSerializer):
    recorded_by_name = serializers.CharField(source="recorded_by.full_name", read_only=True, default="")

    class Meta:
        model = InvoicePayment
        fields = [
            "id",
            "invoice",
            "amount",
            "payment_date",
            "payment_method",
            "reference_number",
            "notes",
            "recorded_by",
            "recorded_by_name",
            "created_at",
        ]
        read_only_fields = ["id", "invoice", "recorded_by", "recorded_by_name", "created_at"]


class InvoiceDocumentListSerializer(serializers.ModelSerializer):
    client_name = serializers.SerializerMethodField()
    client_organisation = serializers.SerializerMethodField()
    has_pdf = serializers.SerializerMethodField()

    class Meta:
        model = InvoiceDocument
        fields = [
            "id",
            "invoice_number",
            "invoice_date",
            "due_date",
            "financial_year",
            "invoice_type",
            "currency",
            "client_name",
            "client_organisation",
            "subtotal",
            "total_discount",
            "taxable_value",
            "total_tax",
            "grand_total",
            "amount_paid",
            "balance_due",
            "status",
            "is_locked",
            "has_pdf",
            "created_at",
            "updated_at",
        ]

    def get_client_name(self, obj):
        snap = obj.client_snapshot or {}
        return snap.get("contact_person") or snap.get("organisation_name") or (
            obj.client.contact_person if obj.client else ""
        )

    def get_client_organisation(self, obj):
        snap = obj.client_snapshot or {}
        return snap.get("organisation_name") or (obj.client.organisation_name if obj.client else "")

    def get_has_pdf(self, obj):
        return bool(obj.pdf_file)


class InvoiceDocumentDetailSerializer(serializers.ModelSerializer):
    items = InvoiceLineItemSerializer(many=True)
    payments = InvoicePaymentSerializer(many=True, read_only=True)
    supplier_logo_url = serializers.SerializerMethodField(read_only=True)
    invoice_number = serializers.CharField(required=False, allow_blank=True, max_length=64)
    financial_year = serializers.CharField(required=False, allow_blank=True, max_length=12)
    prefix = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=20)
    save_as_draft = serializers.BooleanField(write_only=True, required=False, default=True)
    has_pdf = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = InvoiceDocument
        fields = [
            "id",
            "invoice_number",
            "prefix",
            "invoice_date",
            "due_date",
            "financial_year",
            "invoice_type",
            "place_of_supply",
            "place_of_supply_state_code",
            "currency",
            "reverse_charge",
            "reference_number",
            "business_profile",
            "client",
            "bank_account",
            "template",
            "amended_from",
            "supplier_snapshot",
            "client_snapshot",
            "bank_snapshot",
            "supplier_logo_url",
            "tax_treatment",
            "supply_type",
            "invoice_discount_type",
            "invoice_discount_value",
            "other_charges",
            "other_charges_label",
            "apply_round_off",
            "consultancy_enabled",
            "consultancy_label",
            "consultancy_method",
            "standard_salary_total",
            "consultancy_fee_value",
            "consultancy_percentage",
            "consultancy_applicable_days",
            "consultancy_billing_period_days",
            "consultancy_billing_period_label",
            "consultancy_other_charges",
            "consultancy_calculated_fee",
            "consultancy_include_in_total",
            "subtotal",
            "item_discount_total",
            "invoice_discount_amount",
            "total_discount",
            "taxable_value",
            "cgst_amount",
            "sgst_amount",
            "igst_amount",
            "total_tax",
            "round_off",
            "grand_total",
            "amount_paid",
            "balance_due",
            "amount_in_words",
            "declaration",
            "notes",
            "terms_and_conditions",
            "status",
            "is_locked",
            "has_pdf",
            "generated_at",
            "cancelled_at",
            "cancellation_reason",
            "items",
            "payments",
            "save_as_draft",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "supplier_logo_url",
            "consultancy_calculated_fee",
            "subtotal",
            "item_discount_total",
            "invoice_discount_amount",
            "total_discount",
            "taxable_value",
            "cgst_amount",
            "sgst_amount",
            "igst_amount",
            "total_tax",
            "round_off",
            "grand_total",
            "amount_paid",
            "balance_due",
            "amount_in_words",
            "status",
            "is_locked",
            "has_pdf",
            "generated_at",
            "cancelled_at",
            "cancellation_reason",
            "payments",
            "created_at",
            "updated_at",
        ]

    def get_has_pdf(self, obj):
        return bool(obj.pdf_file)

    def get_supplier_logo_url(self, obj):
        if obj.business_profile and obj.business_profile.logo:
            request = self.context.get("request")
            url = obj.business_profile.logo.url
            return request.build_absolute_uri(url) if request else url
        return None

    def _next_invoice_number(self, prefix: str, fy: str) -> str:
        clean_prefix = (prefix or "INV").strip().upper().replace("/", "")[:20] or "INV"
        with transaction.atomic():
            seq, _ = InvoiceSequence.objects.select_for_update().get_or_create(
                prefix=clean_prefix,
                financial_year=fy,
                defaults={"padding": 3, "next_number": 1},
            )
            num = seq.next_number
            candidate = seq.format_number(num)
            while InvoiceDocument.objects.filter(invoice_number=candidate).exists():
                num += 1
                candidate = seq.format_number(num)
            seq.next_number = num + 1
            seq.save(update_fields=["next_number", "updated_at"])
            return candidate

    def _build_snapshots(self, validated_data, instance=None):
        bp = validated_data.get("business_profile", getattr(instance, "business_profile", None))
        client = validated_data.get("client", getattr(instance, "client", None))
        bank = validated_data.get("bank_account", getattr(instance, "bank_account", None))

        sup_snap = validated_data.get("supplier_snapshot")
        if not sup_snap and bp:
            sup_snap = bp.to_snapshot()
        elif sup_snap is None and instance:
            sup_snap = instance.supplier_snapshot
        elif bp and bp.logo and not (sup_snap or {}).get("logo_path"):
            sup_snap = {**(sup_snap or {}), "logo_path": bp.logo.name}

        cli_snap = validated_data.get("client_snapshot")
        if not cli_snap and client:
            cli_snap = client.to_snapshot()
        elif cli_snap is None and instance:
            cli_snap = instance.client_snapshot

        bank_snap = validated_data.get("bank_snapshot")
        if not bank_snap and bank:
            bank_snap = bank.to_snapshot()
        elif bank_snap is None and instance:
            bank_snap = instance.bank_snapshot

        return sup_snap or {}, cli_snap or {}, bank_snap or {}

    def _apply_totals_and_items(self, invoice: InvoiceDocument, items_data: list[dict]):
        calc = calculate_invoice_totals(
            raw_items=items_data,
            tax_treatment=invoice.tax_treatment,
            supply_type=invoice.supply_type,
            invoice_discount_type=invoice.invoice_discount_type,
            invoice_discount_value=invoice.invoice_discount_value,
            other_charges=invoice.other_charges,
            apply_round_off=invoice.apply_round_off,
            currency=invoice.currency,
            amount_paid=invoice.amount_paid,
            consultancy_enabled=invoice.consultancy_enabled,
            consultancy_method=invoice.consultancy_method,
            standard_salary_total=invoice.standard_salary_total,
            consultancy_fee_value=invoice.consultancy_fee_value,
            consultancy_percentage=invoice.consultancy_percentage,
            consultancy_applicable_days=invoice.consultancy_applicable_days,
            consultancy_billing_period_days=invoice.consultancy_billing_period_days,
            consultancy_other_charges=invoice.consultancy_other_charges,
            consultancy_include_in_total=invoice.consultancy_include_in_total,
        )

        # Replace line items cleanly inside transaction
        invoice.items.all().delete()
        line_objs = []
        for raw, comp in zip(items_data, calc.items):
            line_objs.append(
                InvoiceLineItem(
                    invoice=invoice,
                    sort_order=comp.sort_order,
                    service_category=raw.get("service_category", ""),
                    description=raw.get("description", ""),
                    candidate_name=raw.get("candidate_name", ""),
                    position=raw.get("position", ""),
                    experience=raw.get("experience", ""),
                    date_of_joining=raw.get("date_of_joining"),
                    standard_salary=(
                        to_decimal(raw["standard_salary"])
                        if raw.get("standard_salary") not in (None, "")
                        else None
                    ),
                    sac_hsn_code=raw.get("sac_hsn_code", ""),
                    quantity=comp.quantity,
                    unit_price=comp.unit_price,
                    discount_amount=comp.discount_amount,
                    tax_rate=comp.tax_rate,
                    base_value=comp.base_value,
                    tax_amount=comp.tax_amount,
                    total_amount=comp.total_amount,
                )
            )
        if line_objs:
            InvoiceLineItem.objects.bulk_create(line_objs)

        invoice.standard_salary_total = calc.standard_salary_total
        invoice.consultancy_calculated_fee = calc.consultancy_calculated_fee
        invoice.subtotal = calc.subtotal
        invoice.item_discount_total = calc.item_discount_total
        invoice.invoice_discount_amount = calc.invoice_discount_amount
        invoice.total_discount = calc.total_discount
        invoice.taxable_value = calc.taxable_value
        invoice.cgst_amount = calc.cgst_amount
        invoice.sgst_amount = calc.sgst_amount
        invoice.igst_amount = calc.igst_amount
        invoice.total_tax = calc.total_tax
        invoice.round_off = calc.round_off
        invoice.grand_total = calc.grand_total
        invoice.balance_due = calc.balance_due
        invoice.amount_in_words = calc.amount_in_words
        invoice.save()

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop("items", [])
        prefix = validated_data.pop("prefix", "")
        validated_data.pop("save_as_draft", True)

        inv_date = validated_data.get("invoice_date")
        fy = validated_data.get("financial_year") or current_financial_year(inv_date)
        validated_data["financial_year"] = fy

        inv_number = (validated_data.get("invoice_number") or "").strip()
        if not inv_number:
            bp = validated_data.get("business_profile")
            eff_prefix = prefix or (bp.default_invoice_prefix if bp else "INV")
            inv_number = self._next_invoice_number(eff_prefix, fy)
        elif InvoiceDocument.objects.filter(invoice_number=inv_number).exists():
            raise serializers.ValidationError(
                {"invoice_number": f"Invoice number '{inv_number}' already exists."}
            )
        validated_data["invoice_number"] = inv_number

        sup_snap, cli_snap, bank_snap = self._build_snapshots(validated_data)
        validated_data["supplier_snapshot"] = sup_snap
        validated_data["client_snapshot"] = cli_snap
        validated_data["bank_snapshot"] = bank_snap

        request = self.context.get("request")
        if request and request.user.is_authenticated:
            validated_data["created_by"] = request.user

        invoice = InvoiceDocument.objects.create(**validated_data)
        self._apply_totals_and_items(invoice, items_data)
        return invoice

    @transaction.atomic
    def update(self, instance, validated_data):
        if instance.is_locked or instance.status != InvoiceDocument.Status.DRAFT:
            raise serializers.ValidationError(
                "Generated or issued invoices are immutable. Create an amendment or duplicate instead."
            )

        items_data = validated_data.pop("items", None)
        validated_data.pop("prefix", None)
        validated_data.pop("save_as_draft", None)

        new_num = (validated_data.get("invoice_number") or "").strip()
        if new_num and new_num != instance.invoice_number:
            if InvoiceDocument.objects.filter(invoice_number=new_num).exclude(pk=instance.pk).exists():
                raise serializers.ValidationError(
                    {"invoice_number": f"Invoice number '{new_num}' already exists."}
                )

        sup_snap, cli_snap, bank_snap = self._build_snapshots(validated_data, instance=instance)
        validated_data["supplier_snapshot"] = sup_snap
        validated_data["client_snapshot"] = cli_snap
        validated_data["bank_snapshot"] = bank_snap

        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()

        if items_data is not None:
            self._apply_totals_and_items(instance, items_data)
        else:
            existing_items = [
                {
                    "sort_order": it.sort_order,
                    "service_category": it.service_category,
                    "description": it.description,
                    "candidate_name": it.candidate_name,
                    "position": it.position,
                    "experience": it.experience,
                    "date_of_joining": it.date_of_joining,
                    "standard_salary": it.standard_salary,
                    "sac_hsn_code": it.sac_hsn_code,
                    "quantity": it.quantity,
                    "unit_price": it.unit_price,
                    "discount_amount": it.discount_amount,
                    "tax_rate": it.tax_rate,
                }
                for it in instance.items.all()
            ]
            self._apply_totals_and_items(instance, existing_items)

        return instance
