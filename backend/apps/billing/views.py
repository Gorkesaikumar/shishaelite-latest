from decimal import Decimal
from django.core.files.base import ContentFile
from django.db import transaction
from django.db.models import DecimalField, Q, Sum, Value
from django.db.models.functions import Coalesce
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.audit.models import AuditLog, AuthorizedSignature
from common.permissions import has_admin_permission

from .calculations import ZERO, calculate_invoice_totals, current_financial_year, to_decimal
from .models import (
    BankAccount,
    BusinessProfile,
    InvoiceClient,
    InvoiceDocument,
    InvoicePayment,
    InvoiceSequence,
    InvoiceTemplate,
)
from .pdf_generator import generate_invoice_pdf_bytes
from .serializers import (
    BankAccountSerializer,
    BusinessProfileSerializer,
    InvoiceClientSerializer,
    InvoiceDocumentDetailSerializer,
    InvoiceDocumentListSerializer,
    InvoicePaymentSerializer,
    InvoiceTemplateSerializer,
)


def _client_ip(request) -> str | None:
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    if xff:
        return xff.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def _log_billing_audit(request, action_name: str, target_type: str, target_id, metadata=None):
    user = request.user if request.user.is_authenticated else None
    AuditLog.objects.create(
        actor=user,
        actor_email=getattr(user, "email", "") or "",
        action=action_name,
        target_type=target_type,
        target_id=str(target_id),
        metadata=metadata or {},
        ip_address=_client_ip(request),
    )


def _get_next_number_atomic(prefix: str, fy: str) -> str:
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


class BusinessProfileViewSet(viewsets.ModelViewSet):
    queryset = BusinessProfile.objects.filter(is_active=True)
    serializer_class = BusinessProfileSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    permission_classes = [has_admin_permission("billing.manage")]
    pagination_class = None

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [has_admin_permission("billing.view")()]
        return [has_admin_permission("billing.manage")()]

    def perform_create(self, serializer):
        obj = serializer.save(owner=self.request.user)
        _log_billing_audit(
            self.request,
            "BILLING_BUSINESS_PROFILE_CREATED",
            "BusinessProfile",
            obj.id,
            {"brand_name": obj.brand_name},
        )

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save(update_fields=["is_active", "updated_at"])


class InvoiceClientViewSet(viewsets.ModelViewSet):
    queryset = InvoiceClient.objects.filter(is_active=True)
    serializer_class = InvoiceClientSerializer
    permission_classes = [has_admin_permission("billing.manage")]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["organisation_name", "legal_name", "contact_person", "email", "city", "gstin"]
    ordering_fields = ["organisation_name", "created_at", "updated_at"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [has_admin_permission("billing.view")()]
        return [has_admin_permission("billing.manage")()]

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save(update_fields=["is_active", "updated_at"])


class BankAccountViewSet(viewsets.ModelViewSet):
    queryset = BankAccount.objects.filter(is_active=True)
    serializer_class = BankAccountSerializer
    permission_classes = [has_admin_permission("billing.manage")]
    pagination_class = None

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [has_admin_permission("billing.view")()]
        return [has_admin_permission("billing.manage")()]

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save(update_fields=["is_active", "updated_at"])


class InvoiceTemplateViewSet(viewsets.ModelViewSet):
    queryset = InvoiceTemplate.objects.all()
    serializer_class = InvoiceTemplateSerializer
    permission_classes = [has_admin_permission("billing.manage")]
    pagination_class = None

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [has_admin_permission("billing.view")()]
        return [has_admin_permission("billing.manage")()]


class InvoiceDocumentViewSet(viewsets.ModelViewSet):
    queryset = (
        InvoiceDocument.objects.select_related("business_profile", "client", "bank_account", "created_by")
        .prefetch_related("items", "payments")
        .all()
    )
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ["invoice_date", "created_at", "grand_total", "invoice_number", "status"]
    ordering = ["-invoice_date", "-created_at"]

    def get_permissions(self):
        if self.action in ("list", "retrieve", "stats", "download_pdf", "next_number", "preview_calculate"):
            return [has_admin_permission("billing.view")()]
        return [has_admin_permission("billing.manage")()]

    def get_serializer_class(self):
        if self.action == "list":
            return InvoiceDocumentListSerializer
        return InvoiceDocumentDetailSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params

        search = (params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(invoice_number__icontains=search)
                | Q(reference_number__icontains=search)
                | Q(client__organisation_name__icontains=search)
                | Q(client__contact_person__icontains=search)
                | Q(client_snapshot__organisation_name__icontains=search)
                | Q(client_snapshot__contact_person__icontains=search)
            )

        status_filter = (params.get("status") or "").strip().upper()
        if status_filter and status_filter != "ALL":
            qs = qs.filter(status=status_filter)

        date_from = params.get("date_from")
        if date_from:
            qs = qs.filter(invoice_date__gte=date_from)

        date_to = params.get("date_to")
        if date_to:
            qs = qs.filter(invoice_date__lte=date_to)

        fy = params.get("financial_year")
        if fy:
            qs = qs.filter(financial_year=fy)

        return qs

    def perform_create(self, serializer):
        inv = serializer.save()
        _log_billing_audit(
            self.request,
            "INVOICE_DRAFT_CREATED",
            "InvoiceDocument",
            inv.id,
            {"invoice_number": inv.invoice_number, "grand_total": str(inv.grand_total)},
        )

    def destroy(self, request, *args, **kwargs):
        invoice = self.get_object()
        if invoice.is_locked or invoice.status != InvoiceDocument.Status.DRAFT:
            return Response(
                {"detail": "Only draft invoices can be deleted. Cancel issued invoices instead."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        inv_num = invoice.invoice_number
        inv_id = str(invoice.id)
        invoice.delete()
        _log_billing_audit(
            request,
            "INVOICE_DRAFT_DELETED",
            "InvoiceDocument",
            inv_id,
            {"invoice_number": inv_num},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["get"])
    def stats(self, request):
        qs = InvoiceDocument.objects.all()
        zero_val = Value(ZERO, output_field=DecimalField(max_digits=14, decimal_places=2))
        non_cancelled = qs.exclude(status=InvoiceDocument.Status.CANCELLED)

        total_invoiced = non_cancelled.aggregate(t=Coalesce(Sum("grand_total"), zero_val))["t"]
        total_collected = non_cancelled.aggregate(t=Coalesce(Sum("amount_paid"), zero_val))["t"]
        total_outstanding = non_cancelled.exclude(status=InvoiceDocument.Status.DRAFT).aggregate(
            t=Coalesce(Sum("balance_due"), zero_val)
        )["t"]

        return Response(
            {
                "total_invoices": qs.count(),
                "draft_invoices": qs.filter(status=InvoiceDocument.Status.DRAFT).count(),
                "generated_invoices": qs.filter(
                    status__in=[
                        InvoiceDocument.Status.GENERATED,
                        InvoiceDocument.Status.SENT,
                    ]
                ).count(),
                "paid_invoices": qs.filter(status=InvoiceDocument.Status.PAID).count(),
                "pending_invoices": qs.filter(
                    status__in=[
                        InvoiceDocument.Status.GENERATED,
                        InvoiceDocument.Status.SENT,
                        InvoiceDocument.Status.PARTIALLY_PAID,
                        InvoiceDocument.Status.OVERDUE,
                    ]
                ).count(),
                "overdue_invoices": qs.filter(status=InvoiceDocument.Status.OVERDUE).count(),
                "cancelled_invoices": qs.filter(status=InvoiceDocument.Status.CANCELLED).count(),
                "total_invoiced_amount": f"{total_invoiced:.2f}",
                "total_collected_amount": f"{total_collected:.2f}",
                "total_outstanding_amount": f"{total_outstanding:.2f}",
            }
        )

    @action(detail=False, methods=["get"], url_path="next-number")
    def next_number(self, request):
        prefix = (request.query_params.get("prefix") or "INV").strip().upper().replace("/", "")[:20] or "INV"
        fy = request.query_params.get("financial_year") or current_financial_year()
        seq = InvoiceSequence.objects.filter(prefix=prefix, financial_year=fy).first()
        num = seq.next_number if seq else 1
        candidate = f"{prefix}/{fy}/{str(num).zfill(seq.padding if seq else 3)}"
        while InvoiceDocument.objects.filter(invoice_number=candidate).exists():
            num += 1
            candidate = f"{prefix}/{fy}/{str(num).zfill(seq.padding if seq else 3)}"
        return Response({"invoice_number": candidate, "prefix": prefix, "financial_year": fy})

    @action(detail=False, methods=["post"], url_path="preview-calculate")
    def preview_calculate(self, request):
        data = request.data
        calc = calculate_invoice_totals(
            raw_items=data.get("items") or [],
            tax_treatment=data.get("tax_treatment", "EXEMPT"),
            supply_type=data.get("supply_type", "INTRA_STATE"),
            invoice_discount_type=data.get("invoice_discount_type", "FIXED"),
            invoice_discount_value=data.get("invoice_discount_value", 0),
            other_charges=data.get("other_charges", 0),
            apply_round_off=bool(data.get("apply_round_off", True)),
            currency=data.get("currency", "INR"),
            amount_paid=data.get("amount_paid", 0),
            consultancy_enabled=bool(data.get("consultancy_enabled", False)),
            consultancy_method=data.get("consultancy_method", "FIXED"),
            standard_salary_total=data.get("standard_salary_total", 0),
            consultancy_fee_value=data.get("consultancy_fee_value", 0),
            consultancy_percentage=data.get("consultancy_percentage", 0),
            consultancy_applicable_days=data.get("consultancy_applicable_days"),
            consultancy_billing_period_days=data.get("consultancy_billing_period_days", 30),
            consultancy_other_charges=data.get("consultancy_other_charges", 0),
            consultancy_include_in_total=bool(data.get("consultancy_include_in_total", False)),
        )
        return Response(
            {
                "standard_salary_total": str(calc.standard_salary_total),
                "consultancy_calculated_fee": str(calc.consultancy_calculated_fee),
                "subtotal": str(calc.subtotal),
                "item_discount_total": str(calc.item_discount_total),
                "invoice_discount_amount": str(calc.invoice_discount_amount),
                "total_discount": str(calc.total_discount),
                "taxable_value": str(calc.taxable_value),
                "cgst_amount": str(calc.cgst_amount),
                "sgst_amount": str(calc.sgst_amount),
                "igst_amount": str(calc.igst_amount),
                "total_tax": str(calc.total_tax),
                "other_charges": str(calc.other_charges),
                "round_off": str(calc.round_off),
                "grand_total": str(calc.grand_total),
                "amount_paid": str(calc.amount_paid),
                "balance_due": str(calc.balance_due),
                "amount_in_words": calc.amount_in_words,
                "items": [
                    {
                        "sort_order": it.sort_order,
                        "base_value": str(it.base_value),
                        "tax_amount": str(it.tax_amount),
                        "total_amount": str(it.total_amount),
                    }
                    for it in calc.items
                ],
            }
        )

    @action(detail=True, methods=["post"])
    def generate(self, request, pk=None):
        """Issue/generate an invoice: lock financial fields, freeze snapshots, render & store PDF."""
        invoice = self.get_object()
        if invoice.status == InvoiceDocument.Status.CANCELLED:
            return Response(
                {"detail": "Cancelled invoices cannot be generated."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if invoice.items.count() == 0:
            return Response(
                {"detail": "Add at least one service item before generating an invoice."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            if not invoice.is_locked:
                # Freeze snapshots at issuance time
                if not invoice.supplier_snapshot and invoice.business_profile:
                    invoice.supplier_snapshot = invoice.business_profile.to_snapshot()
                elif invoice.business_profile and invoice.business_profile.logo and not invoice.supplier_snapshot.get("logo_path"):
                    invoice.supplier_snapshot = {
                        **invoice.supplier_snapshot,
                        "logo_path": invoice.business_profile.logo.name,
                    }
                if not invoice.client_snapshot and invoice.client:
                    invoice.client_snapshot = invoice.client.to_snapshot()
                if not invoice.bank_snapshot and invoice.bank_account:
                    invoice.bank_snapshot = invoice.bank_account.to_snapshot()

                # Freeze active official signature reference into supplier_snapshot at issuance
                if "authorized_signature_id" not in (invoice.supplier_snapshot or {}):
                    active_sig = AuthorizedSignature.get_active()
                    invoice.supplier_snapshot = {
                        **(invoice.supplier_snapshot or {}),
                        "authorized_signature_id": str(active_sig.id) if active_sig else None,
                    }

                invoice.status = InvoiceDocument.Status.GENERATED
                invoice.is_locked = True
                invoice.generated_at = timezone.now()

            pdf_bytes = generate_invoice_pdf_bytes(invoice)
            safe_num = invoice.invoice_number.replace("/", "-").replace(" ", "_")
            filename = f"Invoice_{safe_num}.pdf"
            invoice.pdf_file.save(filename, ContentFile(pdf_bytes), save=False)
            invoice.save()

        _log_billing_audit(
            request,
            "INVOICE_GENERATED",
            "InvoiceDocument",
            invoice.id,
            {"invoice_number": invoice.invoice_number, "grand_total": str(invoice.grand_total)},
        )
        return Response(InvoiceDocumentDetailSerializer(invoice, context={"request": request}).data)

    @action(detail=True, methods=["get"], url_path="download-pdf")
    def download_pdf(self, request, pk=None):
        invoice = self.get_object()
        has_frozen_signature_state = "authorized_signature_id" in (invoice.supplier_snapshot or {})

        # Serve persisted PDF verbatim when the invoice was generated with a frozen signature
        # snapshot (guarantees byte-for-byte immutability when the official signature is replaced).
        if invoice.pdf_file and invoice.is_locked and has_frozen_signature_state:
            try:
                pdf_bytes = invoice.pdf_file.read()
            except Exception:
                pdf_bytes = generate_invoice_pdf_bytes(invoice)
        else:
            # For drafts or legacy pre-feature invoices whose cached PDF predates official
            # logo/signature embedding, render fresh so Download PDF matches Live Preview
            # without overwriting the stored historical file on disk.
            pdf_bytes = generate_invoice_pdf_bytes(invoice, allow_active_signature_fallback=True)

        safe_num = invoice.invoice_number.replace("/", "-").replace(" ", "_")
        response = HttpResponse(pdf_bytes, content_type="application/pdf")
        disposition = "inline" if request.query_params.get("inline") == "1" else "attachment"
        response["Content-Disposition"] = f'{disposition}; filename="Invoice_{safe_num}.pdf"'
        return response

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        source = self.get_object()
        fy = current_financial_year()
        prefix = source.invoice_number.split("/")[0] if "/" in source.invoice_number else (
            source.business_profile.default_invoice_prefix if source.business_profile else "INV"
        )
        new_number = _get_next_number_atomic(prefix, fy)

        with transaction.atomic():
            clone = InvoiceDocument.objects.create(
                invoice_number=new_number,
                invoice_date=timezone.localdate(),
                due_date=None,
                financial_year=fy,
                invoice_type=source.invoice_type,
                place_of_supply=source.place_of_supply,
                place_of_supply_state_code=source.place_of_supply_state_code,
                currency=source.currency,
                reverse_charge=source.reverse_charge,
                reference_number="",
                business_profile=source.business_profile,
                client=source.client,
                bank_account=source.bank_account,
                template=source.template,
                supplier_snapshot=dict(source.supplier_snapshot or {}),
                client_snapshot=dict(source.client_snapshot or {}),
                bank_snapshot=dict(source.bank_snapshot or {}),
                tax_treatment=source.tax_treatment,
                supply_type=source.supply_type,
                invoice_discount_type=source.invoice_discount_type,
                invoice_discount_value=source.invoice_discount_value,
                other_charges=source.other_charges,
                other_charges_label=source.other_charges_label,
                apply_round_off=source.apply_round_off,
                consultancy_enabled=source.consultancy_enabled,
                consultancy_label=source.consultancy_label,
                consultancy_method=source.consultancy_method,
                standard_salary_total=source.standard_salary_total,
                consultancy_fee_value=source.consultancy_fee_value,
                consultancy_percentage=source.consultancy_percentage,
                consultancy_applicable_days=source.consultancy_applicable_days,
                consultancy_billing_period_days=source.consultancy_billing_period_days,
                consultancy_billing_period_label=source.consultancy_billing_period_label,
                consultancy_other_charges=source.consultancy_other_charges,
                consultancy_include_in_total=source.consultancy_include_in_total,
                declaration=source.declaration,
                notes=source.notes,
                terms_and_conditions=source.terms_and_conditions,
                status=InvoiceDocument.Status.DRAFT,
                is_locked=False,
                created_by=request.user,
            )
            item_dicts = []
            for it in source.items.all().order_by("sort_order", "id"):
                item_dicts.append(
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
                )
            helper = InvoiceDocumentDetailSerializer(context={"request": request})
            helper._apply_totals_and_items(clone, item_dicts)

        _log_billing_audit(
            request,
            "INVOICE_DUPLICATED",
            "InvoiceDocument",
            clone.id,
            {"source_id": str(source.id), "invoice_number": clone.invoice_number},
        )
        return Response(
            InvoiceDocumentDetailSerializer(clone, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"], url_path="record-payment")
    def record_payment(self, request, pk=None):
        invoice = self.get_object()
        if invoice.status == InvoiceDocument.Status.CANCELLED:
            return Response(
                {"detail": "Cannot record payment on a cancelled invoice."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = InvoicePaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        amount = to_decimal(serializer.validated_data["amount"])
        if amount <= ZERO:
            return Response(
                {"detail": "Payment amount must be greater than zero."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            payment = serializer.save(invoice=invoice, recorded_by=request.user)
            total_paid = invoice.payments.aggregate(
                t=Coalesce(Sum("amount"), Value(ZERO, output_field=DecimalField(max_digits=14, decimal_places=2)))
            )["t"]
            invoice.amount_paid = total_paid
            invoice.balance_due = max(invoice.grand_total - total_paid, ZERO)
            if total_paid >= invoice.grand_total and invoice.grand_total > ZERO:
                invoice.status = InvoiceDocument.Status.PAID
            elif total_paid > ZERO:
                invoice.status = InvoiceDocument.Status.PARTIALLY_PAID
            invoice.is_locked = True
            # Regenerate PDF so Paid/Balance summary stays current
            pdf_bytes = generate_invoice_pdf_bytes(invoice)
            safe_num = invoice.invoice_number.replace("/", "-").replace(" ", "_")
            invoice.pdf_file.save(f"Invoice_{safe_num}.pdf", ContentFile(pdf_bytes), save=False)
            invoice.save()

        _log_billing_audit(
            request,
            "INVOICE_PAYMENT_RECORDED",
            "InvoiceDocument",
            invoice.id,
            {"payment_id": str(payment.id), "amount": str(amount), "status": invoice.status},
        )
        return Response(InvoiceDocumentDetailSerializer(invoice, context={"request": request}).data)

    @action(detail=True, methods=["post"], url_path="mark-paid")
    def mark_paid(self, request, pk=None):
        invoice = self.get_object()
        if invoice.status == InvoiceDocument.Status.CANCELLED:
            return Response(
                {"detail": "Cannot mark a cancelled invoice as paid."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if invoice.status == InvoiceDocument.Status.PAID:
            return Response(InvoiceDocumentDetailSerializer(invoice, context={"request": request}).data)

        remaining = max(invoice.grand_total - invoice.amount_paid, ZERO)
        with transaction.atomic():
            if remaining > ZERO:
                InvoicePayment.objects.create(
                    invoice=invoice,
                    amount=remaining,
                    payment_date=request.data.get("payment_date") or timezone.localdate(),
                    payment_method=request.data.get("payment_method") or InvoicePayment.Method.BANK_TRANSFER,
                    reference_number=request.data.get("reference_number") or "",
                    notes=request.data.get("notes") or "Marked as fully paid.",
                    recorded_by=request.user,
                )
            invoice.amount_paid = invoice.grand_total
            invoice.balance_due = ZERO
            invoice.status = InvoiceDocument.Status.PAID
            invoice.is_locked = True
            if not invoice.generated_at:
                invoice.generated_at = timezone.now()
            pdf_bytes = generate_invoice_pdf_bytes(invoice)
            safe_num = invoice.invoice_number.replace("/", "-").replace(" ", "_")
            invoice.pdf_file.save(f"Invoice_{safe_num}.pdf", ContentFile(pdf_bytes), save=False)
            invoice.save()

        _log_billing_audit(
            request,
            "INVOICE_MARKED_PAID",
            "InvoiceDocument",
            invoice.id,
            {"invoice_number": invoice.invoice_number, "amount_settled": str(remaining)},
        )
        return Response(InvoiceDocumentDetailSerializer(invoice, context={"request": request}).data)

    @action(detail=True, methods=["post"], url_path="mark-sent")
    def mark_sent(self, request, pk=None):
        invoice = self.get_object()
        if invoice.status != InvoiceDocument.Status.GENERATED:
            return Response(
                {"detail": "Only generated invoices can be marked as sent."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        invoice.status = InvoiceDocument.Status.SENT
        invoice.save(update_fields=["status", "updated_at"])
        _log_billing_audit(request, "INVOICE_MARKED_SENT", "InvoiceDocument", invoice.id, {})
        return Response(InvoiceDocumentDetailSerializer(invoice, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        invoice = self.get_object()
        if invoice.status == InvoiceDocument.Status.CANCELLED:
            return Response(InvoiceDocumentDetailSerializer(invoice, context={"request": request}).data)
        reason = (request.data.get("reason") or "").strip()
        invoice.status = InvoiceDocument.Status.CANCELLED
        invoice.cancelled_at = timezone.now()
        invoice.cancellation_reason = reason
        invoice.is_locked = True
        invoice.save(update_fields=["status", "cancelled_at", "cancellation_reason", "is_locked", "updated_at"])
        _log_billing_audit(
            request,
            "INVOICE_CANCELLED",
            "InvoiceDocument",
            invoice.id,
            {"invoice_number": invoice.invoice_number, "reason": reason},
        )
        return Response(InvoiceDocumentDetailSerializer(invoice, context={"request": request}).data)
