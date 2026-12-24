from datetime import timedelta
import os

from django.core.files.base import ContentFile
from django.db import transaction
from django.db.models import Q
from django.http import FileResponse, HttpResponse
from django.utils import timezone
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.audit.models import AuditLog, AuthorizedSignature
from apps.billing.calculations import current_financial_year
from common.permissions import has_admin_permission

from .models import (
    Agreement,
    AgreementAuditLog,
    AgreementClause,
    AgreementClauseTemplate,
    AgreementParty,
    AgreementSequence,
    AgreementSignature,
    AgreementTemplate,
    AgreementVersion,
)
from .pdf_generator import generate_agreement_pdf_bytes
from .placeholders import (
    AVAILABLE_PLACEHOLDERS,
    build_placeholder_context,
    find_unresolved_in_agreement,
)
from .serializers import (
    AgreementAuditLogSerializer,
    AgreementClauseTemplateSerializer,
    AgreementDetailSerializer,
    AgreementListSerializer,
    AgreementSignatureSerializer,
    AgreementTemplateSerializer,
    AgreementVersionSerializer,
    validate_signature_image,
)

# Controlled lifecycle transitions
ALLOWED_STATUS_TRANSITIONS = {
    Agreement.Status.DRAFT: {Agreement.Status.GENERATED, Agreement.Status.CANCELLED, Agreement.Status.ARCHIVED},
    Agreement.Status.GENERATED: {
        Agreement.Status.SENT,
        Agreement.Status.AWAITING_SIGNATURE,
        Agreement.Status.CANCELLED,
        Agreement.Status.ARCHIVED,
    },
    Agreement.Status.SENT: {
        Agreement.Status.VIEWED,
        Agreement.Status.AWAITING_SIGNATURE,
        Agreement.Status.PARTIALLY_SIGNED,
        Agreement.Status.SIGNED,
        Agreement.Status.EXPIRED,
        Agreement.Status.CANCELLED,
        Agreement.Status.ARCHIVED,
    },
    Agreement.Status.VIEWED: {
        Agreement.Status.AWAITING_SIGNATURE,
        Agreement.Status.PARTIALLY_SIGNED,
        Agreement.Status.SIGNED,
        Agreement.Status.EXPIRED,
        Agreement.Status.CANCELLED,
        Agreement.Status.ARCHIVED,
    },
    Agreement.Status.AWAITING_SIGNATURE: {
        Agreement.Status.PARTIALLY_SIGNED,
        Agreement.Status.SIGNED,
        Agreement.Status.EXPIRED,
        Agreement.Status.CANCELLED,
        Agreement.Status.ARCHIVED,
    },
    Agreement.Status.PARTIALLY_SIGNED: {
        Agreement.Status.SIGNED,
        Agreement.Status.EXPIRED,
        Agreement.Status.CANCELLED,
    },
    Agreement.Status.SIGNED: {
        Agreement.Status.EXPIRED,
        Agreement.Status.TERMINATED,
        Agreement.Status.ARCHIVED,
    },
    Agreement.Status.EXPIRED: {Agreement.Status.ARCHIVED},
    Agreement.Status.TERMINATED: {Agreement.Status.ARCHIVED},
    Agreement.Status.CANCELLED: {Agreement.Status.ARCHIVED},
    Agreement.Status.ARCHIVED: set(),
}


def _client_ip(request) -> str | None:
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    if xff:
        return xff.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def _log_agreement_audit(request, agreement: Agreement, action_name: str, metadata: dict | None = None):
    user = request.user if request.user.is_authenticated else None
    ip = _client_ip(request)
    AgreementAuditLog.objects.create(
        agreement=agreement,
        actor=user,
        actor_email=getattr(user, "email", "") or "",
        action=action_name,
        metadata=metadata or {},
        ip_address=ip,
    )
    AuditLog.objects.create(
        actor=user,
        actor_email=getattr(user, "email", "") or "",
        action=f"AGREEMENT_{action_name}",
        target_type="Agreement",
        target_id=str(agreement.id),
        metadata={"agreement_number": agreement.agreement_number, **(metadata or {})},
        ip_address=ip,
    )


def _bump_version(current_ver: str) -> str:
    try:
        parts = (current_ver or "1.0").split(".")
        major = int(parts[0])
        minor = int(parts[1]) if len(parts) > 1 else 0
        return f"{major}.{minor + 1}"
    except Exception:
        return "2.0"


def _build_version_snapshot(agreement: Agreement) -> dict:
    return {
        "agreement_number": agreement.agreement_number,
        "title": agreement.title,
        "agreement_type": agreement.agreement_type,
        "document_date": str(agreement.document_date) if agreement.document_date else None,
        "effective_date": str(agreement.effective_date) if agreement.effective_date else None,
        "expiry_date": str(agreement.expiry_date) if agreement.expiry_date else None,
        "duration_label": agreement.duration_label,
        "governing_state": agreement.governing_state,
        "governing_country": agreement.governing_country,
        "intro_statement": agreement.intro_statement,
        "commercial_terms": agreement.commercial_terms,
        "parties": [p.to_snapshot() for p in agreement.parties.all()],
        "clauses": [
            {
                "clause_number": c.clause_number,
                "title": c.title,
                "content": c.content,
                "is_mandatory": c.is_mandatory,
                "is_highlighted": c.is_highlighted,
                "display_order": c.display_order,
            }
            for c in agreement.clauses.all().order_by("display_order")
        ],
    }


class AgreementTemplateViewSet(viewsets.ModelViewSet):
    queryset = AgreementTemplate.objects.filter(is_active=True)
    serializer_class = AgreementTemplateSerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["name", "code", "description", "agreement_type"]
    ordering_fields = ["name", "agreement_type", "updated_at"]
    pagination_class = None

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [has_admin_permission("agreements.view")()]
        return [has_admin_permission("agreements.manage")()]

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save(update_fields=["is_active", "updated_at"])

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        tpl = self.get_object()
        new_code = f"{tpl.code}-copy-{int(timezone.now().timestamp())}"[:100]
        cloned = AgreementTemplate.objects.create(
            name=f"{tpl.name} (Copy)",
            code=new_code,
            description=tpl.description,
            agreement_type=tpl.agreement_type,
            default_title=tpl.default_title,
            default_prefix=tpl.default_prefix,
            default_governing_state=tpl.default_governing_state,
            default_governing_country=tpl.default_governing_country,
            default_language=tpl.default_language,
            default_intro_statement=tpl.default_intro_statement,
            default_commercial_terms=tpl.default_commercial_terms,
            default_signature_config=tpl.default_signature_config,
            default_clauses=tpl.default_clauses,
            is_default=False,
            is_active=True,
            created_by=request.user,
        )
        return Response(self.get_serializer(cloned).data, status=status.HTTP_201_CREATED)


class AgreementClauseTemplateViewSet(viewsets.ModelViewSet):
    queryset = AgreementClauseTemplate.objects.filter(is_active=True)
    serializer_class = AgreementClauseTemplateSerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["title", "category", "content"]
    ordering_fields = ["display_order", "title", "category"]
    pagination_class = None

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [has_admin_permission("agreements.view")()]
        return [has_admin_permission("agreements.manage")()]

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save(update_fields=["is_active", "updated_at"])


class AgreementViewSet(viewsets.ModelViewSet):
    queryset = (
        Agreement.objects.select_related("business_profile", "client", "bank_account", "template", "created_by")
        .prefetch_related("parties", "clauses", "signatures")
        .all()
    )
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ["document_date", "effective_date", "expiry_date", "updated_at", "created_at", "agreement_number", "status", "title"]
    ordering = ["-updated_at", "-created_at"]

    def get_permissions(self):
        if self.action in (
            "list",
            "retrieve",
            "stats",
            "download_pdf",
            "preview_pdf",
            "next_number",
            "placeholders",
            "validate_placeholders",
            "versions",
            "audit_logs",
            "signature_asset",
            "download_version_pdf",
        ):
            return [has_admin_permission("agreements.view")()]
        return [has_admin_permission("agreements.manage")()]

    def get_serializer_class(self):
        if self.action == "list":
            return AgreementListSerializer
        return AgreementDetailSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params

        search = (params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(agreement_number__icontains=search)
                | Q(title__icontains=search)
                | Q(reference_number__icontains=search)
                | Q(parties__display_name__icontains=search)
                | Q(client__organisation_name__icontains=search)
                | Q(party_b_snapshot__display_name__icontains=search)
            ).distinct()

        status_filter = (params.get("status") or "").strip().upper()
        if status_filter and status_filter != "ALL":
            qs = qs.filter(status=status_filter)

        type_filter = (params.get("agreement_type") or "").strip().upper()
        if type_filter and type_filter != "ALL":
            qs = qs.filter(agreement_type=type_filter)

        date_from = params.get("date_from")
        if date_from:
            qs = qs.filter(effective_date__gte=date_from)

        date_to = params.get("date_to")
        if date_to:
            qs = qs.filter(effective_date__lte=date_to)

        expiring_only = params.get("expiring")
        if expiring_only == "true":
            today = timezone.localdate()
            qs = qs.filter(
                expiry_date__gte=today,
                expiry_date__lte=today + timedelta(days=30),
            ).exclude(status__in=[Agreement.Status.CANCELLED, Agreement.Status.ARCHIVED, Agreement.Status.TERMINATED])

        return qs

    def perform_create(self, serializer):
        agreement = serializer.save()
        _log_agreement_audit(self.request, agreement, "CREATED", {"title": agreement.title, "status": agreement.status})

    def perform_update(self, serializer):
        agreement = serializer.save()
        _log_agreement_audit(self.request, agreement, "UPDATED", {"version": agreement.version_number})

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.is_locked or instance.status != Agreement.Status.DRAFT:
            return Response(
                {"detail": "Only draft agreements can be deleted. Archive or cancel issued agreements instead."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=["get"])
    def stats(self, request):
        base = Agreement.objects.all()
        today = timezone.localdate()
        expiring_count = (
            base.filter(expiry_date__gte=today, expiry_date__lte=today + timedelta(days=30))
            .exclude(status__in=[Agreement.Status.CANCELLED, Agreement.Status.ARCHIVED, Agreement.Status.TERMINATED])
            .count()
        )
        return Response(
            {
                "total": base.count(),
                "draft": base.filter(status=Agreement.Status.DRAFT).count(),
                "generated": base.filter(status=Agreement.Status.GENERATED).count(),
                "sent": base.filter(status__in=[Agreement.Status.SENT, Agreement.Status.VIEWED, Agreement.Status.AWAITING_SIGNATURE]).count(),
                "signed": base.filter(status=Agreement.Status.SIGNED).count(),
                "expiring": expiring_count,
            }
        )

    @action(detail=False, methods=["get"])
    def placeholders(self, request):
        return Response({"placeholders": AVAILABLE_PLACEHOLDERS})

    @action(detail=False, methods=["get"], url_path="next-number")
    def next_number(self, request):
        prefix = (request.query_params.get("prefix") or "SE/AGR").strip().strip("/").upper()[:30] or "SE/AGR"
        fy = (request.query_params.get("financial_year") or current_financial_year()).strip()
        seq = AgreementSequence.objects.filter(prefix=prefix, financial_year=fy).first()
        num = seq.next_number if seq else 1
        padding = seq.padding if seq else 3
        candidate = f"{prefix}/{fy}/{str(num).zfill(padding)}"
        while Agreement.objects.filter(agreement_number=candidate).exists():
            num += 1
            candidate = f"{prefix}/{fy}/{str(num).zfill(padding)}"
        return Response({"next_number": candidate, "prefix": prefix, "financial_year": fy})

    @action(detail=True, methods=["get"], url_path="validate-placeholders")
    def validate_placeholders(self, request, pk=None):
        agreement = self.get_object()
        missing = find_unresolved_in_agreement(agreement)
        return Response(
            {
                "is_valid": len(missing) == 0,
                "unresolved": missing,
                "context": build_placeholder_context(agreement),
            }
        )

    @action(detail=True, methods=["get"], url_path="preview-pdf")
    def preview_pdf(self, request, pk=None):
        agreement = self.get_object()
        # Allow active official signature fallback for unsigned legacy agreements in preview
        allow_fallback = agreement.status != Agreement.Status.SIGNED
        pdf_bytes = generate_agreement_pdf_bytes(
            agreement, allow_active_signature_fallback=allow_fallback
        )
        resp = HttpResponse(pdf_bytes, content_type="application/pdf")
        safe_name = agreement.agreement_number.replace("/", "_")
        resp["Content-Disposition"] = f'inline; filename="{safe_name}_preview.pdf"'
        return resp

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def generate(self, request, pk=None):
        agreement = self.get_object()
        if agreement.status in (Agreement.Status.SIGNED, Agreement.Status.CANCELLED, Agreement.Status.ARCHIVED):
            return Response(
                {"detail": f"Cannot regenerate an agreement with status {agreement.status}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        missing = find_unresolved_in_agreement(agreement)
        if missing:
            return Response(
                {
                    "detail": "Resolve all missing placeholder variables before generating the final agreement.",
                    "unresolved": missing,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Freeze active official signature reference into party_a_snapshot at issuance
        # (unless a per-document Party A signature image has been explicitly uploaded)
        party_a_sig = agreement.signatures.filter(party_role="PARTY_A").first()
        has_custom_party_a_sig = bool(party_a_sig and party_a_sig.signature_image)
        if not has_custom_party_a_sig and "authorized_signature_id" not in (agreement.party_a_snapshot or {}):
            active_sig = AuthorizedSignature.get_active()
            agreement.party_a_snapshot = {
                **(agreement.party_a_snapshot or {}),
                "authorized_signature_id": str(active_sig.id) if active_sig else None,
            }

        pdf_bytes = generate_agreement_pdf_bytes(agreement)
        safe_name = agreement.agreement_number.replace("/", "_")
        filename = f"{safe_name}_v{agreement.version_number}.pdf"

        if agreement.pdf_file:
            agreement.pdf_file.delete(save=False)
        agreement.pdf_file.save(filename, ContentFile(pdf_bytes), save=False)
        agreement.status = Agreement.Status.GENERATED
        agreement.is_locked = True
        agreement.generated_at = timezone.now()
        agreement.save()

        ver = AgreementVersion.objects.create(
            agreement=agreement,
            version_number=agreement.version_number,
            snapshot_data=_build_version_snapshot(agreement),
            change_summary=request.data.get("change_summary") or "Final agreement PDF generated.",
            created_by=request.user,
        )
        ver.pdf_file.save(filename, ContentFile(pdf_bytes), save=True)

        _log_agreement_audit(request, agreement, "GENERATED", {"version": agreement.version_number, "filename": filename})
        return Response(AgreementDetailSerializer(agreement, context={"request": request}).data)

    @action(detail=True, methods=["get"], url_path="download-pdf")
    def download_pdf(self, request, pk=None):
        agreement = self.get_object()
        safe_name = agreement.agreement_number.replace("/", "_")
        filename = f"{safe_name}_v{agreement.version_number}.pdf"

        snap = agreement.party_a_snapshot or {}
        has_frozen_signature_state = "authorized_signature_id" in snap
        is_signed_locked = agreement.status == Agreement.Status.SIGNED

        # Serve persisted PDF verbatim when the agreement is SIGNED or was generated with
        # a frozen signature snapshot (guarantees historical immutability on signature replace).
        if (has_frozen_signature_state or is_signed_locked) and agreement.pdf_file and os.path.exists(agreement.pdf_file.path):
            resp = FileResponse(open(agreement.pdf_file.path, "rb"), content_type="application/pdf")
            resp["Content-Disposition"] = f'attachment; filename="{filename}"'
            return resp

        # For drafts or legacy pre-feature unsigned agreements whose cached PDF predates
        # official logo/signature embedding, render fresh so Download PDF matches Live Preview
        # without overwriting the historical stored file on disk.
        allow_fallback = agreement.status != Agreement.Status.SIGNED
        pdf_bytes = generate_agreement_pdf_bytes(
            agreement, allow_active_signature_fallback=allow_fallback
        )
        resp = HttpResponse(pdf_bytes, content_type="application/pdf")
        resp["Content-Disposition"] = f'attachment; filename="{filename}"'
        return resp

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def duplicate(self, request, pk=None):
        src = self.get_object()
        is_amendment = bool(request.data.get("as_amendment", False))
        fy = current_financial_year()
        prefix = src.template.default_prefix if src.template else "SE/AGR"
        serializer = AgreementDetailSerializer(context={"request": request})
        new_number = serializer._next_agreement_number(prefix, fy)
        new_version = _bump_version(src.version_number) if is_amendment else "1.0"

        clone = Agreement.objects.create(
            agreement_number=new_number,
            title=src.title if is_amendment else f"{src.title}",
            agreement_type=src.agreement_type,
            document_date=timezone.localdate(),
            effective_date=timezone.localdate(),
            expiry_date=src.expiry_date,
            duration_label=src.duration_label,
            reference_number=src.agreement_number if is_amendment else "",
            version_number=new_version,
            governing_state=src.governing_state,
            governing_country=src.governing_country,
            language=src.language,
            financial_year=fy,
            intro_statement=src.intro_statement,
            business_profile=src.business_profile,
            client=src.client,
            bank_account=src.bank_account,
            template=src.template,
            parent_agreement=src if is_amendment else None,
            party_a_snapshot=src.party_a_snapshot,
            party_b_snapshot=src.party_b_snapshot,
            bank_snapshot=src.bank_snapshot,
            commercial_terms=src.commercial_terms,
            signature_placement=src.signature_placement,
            status=Agreement.Status.DRAFT,
            is_locked=False,
            created_by=request.user,
        )
        for p in src.parties.all():
            AgreementParty.objects.create(
                agreement=clone,
                party_role=p.party_role,
                display_name=p.display_name,
                legal_name=p.legal_name,
                organization_type=p.organization_type,
                affiliation_number=p.affiliation_number,
                address=p.address,
                city=p.city,
                district=p.district,
                state=p.state,
                pin_code=p.pin_code,
                country=p.country,
                gstin=p.gstin,
                pan=p.pan,
                email=p.email,
                phone=p.phone,
                website=p.website,
                representative_name=p.representative_name,
                representative_designation=p.representative_designation,
            )
        for c in src.clauses.all():
            AgreementClause.objects.create(
                agreement=clone,
                clause_number=c.clause_number,
                title=c.title,
                content=c.content,
                is_mandatory=c.is_mandatory,
                is_highlighted=c.is_highlighted,
                display_order=c.display_order,
            )
        for s in src.signatures.all():
            AgreementSignature.objects.create(
                agreement=clone,
                party_role=s.party_role,
                signatory_name=s.signatory_name,
                designation=s.designation,
                is_signed=False,
            )
        _log_agreement_audit(
            request,
            clone,
            "AMENDMENT_CREATED" if is_amendment else "DUPLICATED",
            {"source_agreement": src.agreement_number, "version": new_version},
        )
        return Response(
            AgreementDetailSerializer(clone, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"], url_path="update-status")
    def update_status(self, request, pk=None):
        agreement = self.get_object()
        new_status = (request.data.get("status") or "").strip().upper()
        if new_status not in dict(Agreement.Status.choices):
            return Response({"detail": f"Invalid status '{new_status}'."}, status=status.HTTP_400_BAD_REQUEST)

        allowed = ALLOWED_STATUS_TRANSITIONS.get(agreement.status, set())
        if new_status not in allowed:
            return Response(
                {"detail": f"Cannot transition from {agreement.status} to {new_status}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.now()
        old_status = agreement.status
        agreement.status = new_status
        if new_status == Agreement.Status.SENT and not agreement.sent_at:
            agreement.sent_at = now
        elif new_status == Agreement.Status.VIEWED and not agreement.viewed_at:
            agreement.viewed_at = now
        elif new_status == Agreement.Status.SIGNED:
            agreement.signed_at = now
            agreement.is_locked = True
        elif new_status == Agreement.Status.CANCELLED:
            agreement.cancelled_at = now
            agreement.cancellation_reason = (request.data.get("reason") or "").strip()
            agreement.is_locked = True
        elif new_status == Agreement.Status.ARCHIVED:
            agreement.archived_at = now
            agreement.is_locked = True

        agreement.save()
        _log_agreement_audit(
            request,
            agreement,
            f"STATUS_{new_status}",
            {"from": old_status, "to": new_status, "reason": request.data.get("reason", "")},
        )
        return Response(AgreementDetailSerializer(agreement, context={"request": request}).data)

    @action(
        detail=True,
        methods=["post"],
        url_path="upload-signature",
        parser_classes=[MultiPartParser, FormParser],
    )
    def upload_signature(self, request, pk=None):
        """
        Upload signature or seal image to private storage.
        IMPORTANT: Does NOT automatically mark the agreement or signature block as signed!
        """
        agreement = self.get_object()
        if agreement.status == Agreement.Status.SIGNED:
            return Response(
                {"detail": "Signed agreements are locked and cannot accept new signature uploads."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        party_role = (request.data.get("party_role") or "").strip().upper()
        if party_role not in ("PARTY_A", "PARTY_B", "WITNESS_1", "WITNESS_2"):
            return Response({"detail": "Invalid party_role."}, status=status.HTTP_400_BAD_REQUEST)

        sig_file = request.FILES.get("signature_image")
        seal_file = request.FILES.get("seal_image")
        if not sig_file and not seal_file:
            return Response({"detail": "Provide signature_image or seal_image file."}, status=status.HTTP_400_BAD_REQUEST)

        if sig_file:
            validate_signature_image(sig_file)
        if seal_file:
            validate_signature_image(seal_file)

        sig, _ = AgreementSignature.objects.get_or_create(agreement=agreement, party_role=party_role)
        if sig.is_signed:
            return Response({"detail": "This signature block has already been signed."}, status=status.HTTP_400_BAD_REQUEST)

        if sig_file:
            if sig.signature_image:
                sig.signature_image.delete(save=False)
            sig.signature_image = sig_file
        if seal_file:
            if sig.seal_image:
                sig.seal_image.delete(save=False)
            sig.seal_image = seal_file
        sig.save()

        _log_agreement_audit(
            request,
            agreement,
            "SIGNATURE_IMAGE_UPLOADED",
            {"party_role": party_role, "signature": bool(sig_file), "seal": bool(seal_file)},
        )
        return Response(AgreementSignatureSerializer(sig).data)

    @action(detail=True, methods=["post"], url_path="record-signature")
    def record_signature(self, request, pk=None):
        """Explicit auditable execution action for a party signature block."""
        agreement = self.get_object()
        party_role = (request.data.get("party_role") or "").strip().upper()
        if party_role not in ("PARTY_A", "PARTY_B"):
            return Response({"detail": "party_role must be PARTY_A or PARTY_B."}, status=status.HTTP_400_BAD_REQUEST)

        sig, _ = AgreementSignature.objects.get_or_create(agreement=agreement, party_role=party_role)
        if request.data.get("signatory_name"):
            sig.signatory_name = request.data["signatory_name"]
        if request.data.get("designation"):
            sig.designation = request.data["designation"]
        sig.signature_date = timezone.localdate()
        sig.is_signed = True
        sig.signed_at = timezone.now()
        sig.signed_by = request.user
        sig.signed_ip = _client_ip(request)
        sig.save()

        both_signed = (
            agreement.signatures.filter(party_role__in=("PARTY_A", "PARTY_B"), is_signed=True).count() == 2
        )
        if both_signed:
            agreement.status = Agreement.Status.SIGNED
            agreement.signed_at = timezone.now()
            agreement.is_locked = True
        elif agreement.status in (Agreement.Status.SENT, Agreement.Status.VIEWED, Agreement.Status.AWAITING_SIGNATURE, Agreement.Status.GENERATED):
            agreement.status = Agreement.Status.PARTIALLY_SIGNED
        agreement.save()

        _log_agreement_audit(
            request,
            agreement,
            "SIGNATURE_RECORDED",
            {"party_role": party_role, "signatory": sig.signatory_name, "agreement_status": agreement.status},
        )
        return Response(AgreementDetailSerializer(agreement, context={"request": request}).data)

    @action(detail=True, methods=["get"], url_path=r"signature-asset/(?P<sig_id>[^/.]+)/(?P<asset_type>signature|seal)")
    def signature_asset(self, request, pk=None, sig_id=None, asset_type=None):
        """Serve private signature or seal image ONLY to authorized admins."""
        agreement = self.get_object()
        sig = agreement.signatures.filter(pk=sig_id).first()
        if not sig:
            return Response({"detail": "Signature block not found."}, status=status.HTTP_404_NOT_FOUND)
        field = sig.signature_image if asset_type == "signature" else sig.seal_image
        if not field or not os.path.exists(field.path):
            return Response({"detail": "Asset not found."}, status=status.HTTP_404_NOT_FOUND)
        return FileResponse(open(field.path, "rb"))

    @action(detail=True, methods=["get"])
    def versions(self, request, pk=None):
        agreement = self.get_object()
        qs = agreement.versions.all().order_by("-created_at")
        return Response(AgreementVersionSerializer(qs, many=True).data)

    @action(detail=True, methods=["get"], url_path=r"versions/(?P<version_id>[^/.]+)/download")
    def download_version_pdf(self, request, pk=None, version_id=None):
        agreement = self.get_object()
        ver = agreement.versions.filter(pk=version_id).first()
        if not ver or not ver.pdf_file or not os.path.exists(ver.pdf_file.path):
            return Response({"detail": "Version PDF not found."}, status=status.HTTP_404_NOT_FOUND)
        safe_name = agreement.agreement_number.replace("/", "_")
        resp = FileResponse(open(ver.pdf_file.path, "rb"), content_type="application/pdf")
        resp["Content-Disposition"] = f'attachment; filename="{safe_name}_v{ver.version_number}.pdf"'
        return resp

    @action(detail=True, methods=["get"], url_path="audit-logs")
    def audit_logs(self, request, pk=None):
        agreement = self.get_object()
        qs = agreement.audit_logs.all().order_by("-created_at")
        return Response(AgreementAuditLogSerializer(qs, many=True).data)
