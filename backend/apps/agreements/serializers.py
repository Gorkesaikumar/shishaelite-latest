from django.db import transaction
from rest_framework import serializers

from apps.billing.calculations import current_financial_year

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
from .sanitization import sanitize_clause_html

ALLOWED_IMAGE_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}
MAX_SIGNATURE_SIZE_BYTES = 2 * 1024 * 1024  # 2 MB


def validate_signature_image(file_obj):
    if not file_obj:
        return file_obj
    if file_obj.size > MAX_SIGNATURE_SIZE_BYTES:
        raise serializers.ValidationError("Image file must be 2 MB or smaller.")
    ext = file_obj.name.rsplit(".", 1)[-1].lower() if "." in file_obj.name else ""
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise serializers.ValidationError(
            f"Unsupported image format '.{ext}'. Allowed: PNG, JPG, JPEG, WEBP."
        )
    content_type = getattr(file_obj, "content_type", "") or ""
    if content_type and not content_type.startswith("image/"):
        raise serializers.ValidationError("Uploaded file must be a valid image.")
    return file_obj


class AgreementClauseTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = AgreementClauseTemplate
        fields = [
            "id",
            "title",
            "category",
            "default_clause_number",
            "content",
            "is_mandatory",
            "is_suggested",
            "is_active",
            "display_order",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_content(self, value):
        return sanitize_clause_html(value)


class AgreementTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = AgreementTemplate
        fields = [
            "id",
            "name",
            "code",
            "description",
            "agreement_type",
            "default_title",
            "default_prefix",
            "default_governing_state",
            "default_governing_country",
            "default_language",
            "default_intro_statement",
            "default_commercial_terms",
            "default_signature_config",
            "default_clauses",
            "is_default",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_default_clauses(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError("default_clauses must be a list of clause objects.")
        cleaned = []
        for idx, c in enumerate(value, start=1):
            if not isinstance(c, dict):
                continue
            cleaned.append(
                {
                    "clause_number": str(c.get("clause_number") or idx),
                    "title": str(c.get("title") or "").strip(),
                    "content": sanitize_clause_html(str(c.get("content") or "")),
                    "is_mandatory": bool(c.get("is_mandatory", False)),
                    "is_highlighted": bool(c.get("is_highlighted", False)),
                    "display_order": int(c.get("display_order") or idx),
                }
            )
        return cleaned

    def create(self, validated_data):
        if validated_data.get("is_default"):
            AgreementTemplate.objects.filter(is_default=True).update(is_default=False)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        if validated_data.get("is_default"):
            AgreementTemplate.objects.exclude(pk=instance.pk).filter(is_default=True).update(is_default=False)
        return super().update(instance, validated_data)


class AgreementPartySerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(required=False)

    class Meta:
        model = AgreementParty
        fields = [
            "id",
            "party_role",
            "display_name",
            "legal_name",
            "organization_type",
            "affiliation_number",
            "address",
            "city",
            "district",
            "state",
            "pin_code",
            "country",
            "gstin",
            "pan",
            "email",
            "phone",
            "website",
            "representative_name",
            "representative_designation",
        ]


class AgreementClauseSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(required=False)

    class Meta:
        model = AgreementClause
        fields = [
            "id",
            "clause_number",
            "title",
            "content",
            "is_mandatory",
            "is_highlighted",
            "display_order",
        ]

    def validate_content(self, value):
        return sanitize_clause_html(value)


class AgreementSignatureSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(required=False)
    has_signature_image = serializers.SerializerMethodField(read_only=True)
    has_seal_image = serializers.SerializerMethodField(read_only=True)
    signature_image_url = serializers.SerializerMethodField(read_only=True)
    seal_image_url = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = AgreementSignature
        fields = [
            "id",
            "party_role",
            "signatory_name",
            "designation",
            "signature_date",
            "has_signature_image",
            "has_seal_image",
            "signature_image_url",
            "seal_image_url",
            "is_signed",
            "signed_at",
        ]
        read_only_fields = ["id", "is_signed", "signed_at", "has_signature_image", "has_seal_image", "signature_image_url", "seal_image_url"]

    def get_has_signature_image(self, obj):
        return bool(obj.signature_image)

    def get_has_seal_image(self, obj):
        return bool(obj.seal_image)

    def get_signature_image_url(self, obj):
        if not obj.signature_image:
            return None
        return f"/api/v1/agreements/documents/{obj.agreement_id}/signature-asset/{obj.id}/signature/"

    def get_seal_image_url(self, obj):
        if not obj.seal_image:
            return None
        return f"/api/v1/agreements/documents/{obj.agreement_id}/signature-asset/{obj.id}/seal/"


class AgreementVersionSerializer(serializers.ModelSerializer):
    created_by_email = serializers.EmailField(source="created_by.email", read_only=True, default="")
    has_pdf = serializers.SerializerMethodField()

    class Meta:
        model = AgreementVersion
        fields = [
            "id",
            "version_number",
            "change_summary",
            "has_pdf",
            "created_by_email",
            "created_at",
        ]

    def get_has_pdf(self, obj):
        return bool(obj.pdf_file)


class AgreementAuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AgreementAuditLog
        fields = ["id", "actor_email", "action", "metadata", "ip_address", "created_at"]


class AgreementListSerializer(serializers.ModelSerializer):
    party_a_name = serializers.SerializerMethodField()
    party_b_name = serializers.SerializerMethodField()
    agreement_type_display = serializers.CharField(source="get_agreement_type_display", read_only=True)
    has_pdf = serializers.SerializerMethodField()

    class Meta:
        model = Agreement
        fields = [
            "id",
            "agreement_number",
            "title",
            "agreement_type",
            "agreement_type_display",
            "party_a_name",
            "party_b_name",
            "document_date",
            "effective_date",
            "expiry_date",
            "version_number",
            "status",
            "is_locked",
            "has_pdf",
            "updated_at",
            "created_at",
        ]

    def get_party_a_name(self, obj):
        p = obj.parties.filter(party_role="PARTY_A").first()
        if p:
            return p.display_name
        return (obj.party_a_snapshot or {}).get("display_name") or (obj.business_profile.brand_name if obj.business_profile else "")

    def get_party_b_name(self, obj):
        p = obj.parties.filter(party_role="PARTY_B").first()
        if p:
            return p.display_name
        return (obj.party_b_snapshot or {}).get("display_name") or (obj.client.organisation_name if obj.client else "")

    def get_has_pdf(self, obj):
        return bool(obj.pdf_file)


class AgreementDetailSerializer(serializers.ModelSerializer):
    parties = AgreementPartySerializer(many=True, required=False)
    clauses = AgreementClauseSerializer(many=True, required=False)
    signatures = AgreementSignatureSerializer(many=True, required=False)
    agreement_type_display = serializers.CharField(source="get_agreement_type_display", read_only=True)
    agreement_number = serializers.CharField(required=False, allow_blank=True, max_length=64)
    financial_year = serializers.CharField(required=False, allow_blank=True, max_length=12)
    prefix = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=30)
    has_pdf = serializers.SerializerMethodField(read_only=True)
    logo_url = serializers.SerializerMethodField(read_only=True)
    versions_count = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Agreement
        fields = [
            "id",
            "agreement_number",
            "prefix",
            "title",
            "agreement_type",
            "agreement_type_display",
            "document_date",
            "effective_date",
            "expiry_date",
            "duration_label",
            "reference_number",
            "version_number",
            "governing_state",
            "governing_country",
            "language",
            "financial_year",
            "intro_statement",
            "business_profile",
            "client",
            "bank_account",
            "template",
            "parent_agreement",
            "party_a_snapshot",
            "party_b_snapshot",
            "bank_snapshot",
            "commercial_terms",
            "signature_placement",
            "legal_disclaimer_acknowledged",
            "status",
            "is_locked",
            "has_pdf",
            "logo_url",
            "versions_count",
            "generated_at",
            "sent_at",
            "viewed_at",
            "signed_at",
            "cancelled_at",
            "cancellation_reason",
            "archived_at",
            "parties",
            "clauses",
            "signatures",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "status",
            "is_locked",
            "has_pdf",
            "logo_url",
            "versions_count",
            "generated_at",
            "sent_at",
            "viewed_at",
            "signed_at",
            "cancelled_at",
            "cancellation_reason",
            "archived_at",
            "created_at",
            "updated_at",
        ]

    def get_has_pdf(self, obj):
        return bool(obj.pdf_file)

    def get_logo_url(self, obj):
        if obj.business_profile and obj.business_profile.logo:
            request = self.context.get("request")
            url = obj.business_profile.logo.url
            return request.build_absolute_uri(url) if request else url
        return None

    def get_versions_count(self, obj):
        return obj.versions.count()

    def _next_agreement_number(self, prefix: str, fy: str) -> str:
        clean_prefix = (prefix or "SE/AGR").strip().strip("/").upper()[:30] or "SE/AGR"
        with transaction.atomic():
            seq, _ = AgreementSequence.objects.select_for_update().get_or_create(
                prefix=clean_prefix,
                financial_year=fy,
                defaults={"padding": 3, "next_number": 1},
            )
            num = seq.next_number
            candidate = seq.format_number(num)
            while Agreement.objects.filter(agreement_number=candidate).exists():
                num += 1
                candidate = seq.format_number(num)
            seq.next_number = num + 1
            seq.save(update_fields=["next_number", "updated_at"])
            return candidate

    def _sync_parties(self, agreement: Agreement, parties_data: list[dict] | None):
        if parties_data is not None:
            for pdata in parties_data:
                role = pdata.get("party_role")
                if role not in ("PARTY_A", "PARTY_B"):
                    continue
                AgreementParty.objects.update_or_create(
                    agreement=agreement,
                    party_role=role,
                    defaults={
                        "display_name": pdata.get("display_name", ""),
                        "legal_name": pdata.get("legal_name", ""),
                        "organization_type": pdata.get("organization_type", ""),
                        "affiliation_number": pdata.get("affiliation_number", ""),
                        "address": pdata.get("address", ""),
                        "city": pdata.get("city", ""),
                        "district": pdata.get("district", ""),
                        "state": pdata.get("state", ""),
                        "pin_code": pdata.get("pin_code", ""),
                        "country": pdata.get("country", "India"),
                        "gstin": pdata.get("gstin", ""),
                        "pan": pdata.get("pan", ""),
                        "email": pdata.get("email", ""),
                        "phone": pdata.get("phone", ""),
                        "website": pdata.get("website", ""),
                        "representative_name": pdata.get("representative_name", ""),
                        "representative_designation": pdata.get("representative_designation", ""),
                    },
                )
        # Update snapshots from parties + business profile logo
        pa = agreement.parties.filter(party_role="PARTY_A").first()
        pb = agreement.parties.filter(party_role="PARTY_B").first()
        if pa:
            snap_a = pa.to_snapshot()
            if agreement.business_profile and agreement.business_profile.logo:
                snap_a["logo_path"] = agreement.business_profile.logo.name
            if agreement.business_profile and agreement.business_profile.tagline:
                snap_a["tagline"] = agreement.business_profile.tagline
            agreement.party_a_snapshot = snap_a
        elif agreement.business_profile:
            agreement.party_a_snapshot = agreement.business_profile.to_snapshot()
        if pb:
            agreement.party_b_snapshot = pb.to_snapshot()
        elif agreement.client:
            agreement.party_b_snapshot = agreement.client.to_snapshot()
        if agreement.bank_account:
            agreement.bank_snapshot = agreement.bank_account.to_snapshot()
        agreement.save(update_fields=["party_a_snapshot", "party_b_snapshot", "bank_snapshot", "updated_at"])

    def _sync_clauses(self, agreement: Agreement, clauses_data: list[dict] | None):
        if clauses_data is None:
            return
        agreement.clauses.all().delete()
        objs = []
        for idx, c in enumerate(clauses_data, start=1):
            objs.append(
                AgreementClause(
                    agreement=agreement,
                    clause_number=str(c.get("clause_number") or idx),
                    title=str(c.get("title") or "").strip(),
                    content=sanitize_clause_html(c.get("content") or ""),
                    is_mandatory=bool(c.get("is_mandatory", False)),
                    is_highlighted=bool(c.get("is_highlighted", False)),
                    display_order=int(c.get("display_order") or idx),
                )
            )
        if objs:
            AgreementClause.objects.bulk_create(objs)

    def _sync_signatures(self, agreement: Agreement, signatures_data: list[dict] | None):
        if signatures_data is None:
            return
        for s in signatures_data:
            role = s.get("party_role")
            if role not in ("PARTY_A", "PARTY_B", "WITNESS_1", "WITNESS_2"):
                continue
            existing = AgreementSignature.objects.filter(agreement=agreement, party_role=role).first()
            if existing:
                if not existing.is_signed:
                    existing.signatory_name = s.get("signatory_name", existing.signatory_name)
                    existing.designation = s.get("designation", existing.designation)
                    existing.signature_date = s.get("signature_date", existing.signature_date)
                    existing.save(update_fields=["signatory_name", "designation", "signature_date"])
            else:
                AgreementSignature.objects.create(
                    agreement=agreement,
                    party_role=role,
                    signatory_name=s.get("signatory_name", ""),
                    designation=s.get("designation", ""),
                    signature_date=s.get("signature_date"),
                    is_signed=False,
                )

    @transaction.atomic
    def create(self, validated_data):
        parties_data = validated_data.pop("parties", None)
        clauses_data = validated_data.pop("clauses", None)
        signatures_data = validated_data.pop("signatures", None)
        prefix = validated_data.pop("prefix", "")

        doc_date = validated_data.get("document_date")
        fy = (validated_data.get("financial_year") or "").strip() or current_financial_year(doc_date)
        validated_data["financial_year"] = fy

        template = validated_data.get("template")
        eff_prefix = prefix or (template.default_prefix if template else "SE/AGR")
        agr_num = (validated_data.get("agreement_number") or "").strip()
        if not agr_num:
            agr_num = self._next_agreement_number(eff_prefix, fy)
        elif Agreement.objects.filter(agreement_number=agr_num).exists():
            raise serializers.ValidationError(
                {"agreement_number": f"Agreement number '{agr_num}' already exists."}
            )
        validated_data["agreement_number"] = agr_num

        request = self.context.get("request")
        if request and request.user.is_authenticated:
            validated_data["created_by"] = request.user

        # If created from template with no explicit clauses, copy template defaults
        if clauses_data is None and template and template.default_clauses:
            clauses_data = template.default_clauses

        agreement = Agreement.objects.create(**validated_data)
        self._sync_parties(agreement, parties_data)
        self._sync_clauses(agreement, clauses_data or [])
        self._sync_signatures(agreement, signatures_data)
        return agreement

    @transaction.atomic
    def update(self, instance, validated_data):
        if instance.is_locked or instance.status != Agreement.Status.DRAFT:
            raise serializers.ValidationError(
                "Generated or signed agreements cannot be modified directly. "
                "Create a new version or duplicate as a draft instead."
            )
        parties_data = validated_data.pop("parties", None)
        clauses_data = validated_data.pop("clauses", None)
        signatures_data = validated_data.pop("signatures", None)
        validated_data.pop("prefix", None)

        new_num = (validated_data.get("agreement_number") or "").strip()
        if new_num and new_num != instance.agreement_number:
            if Agreement.objects.filter(agreement_number=new_num).exclude(pk=instance.pk).exists():
                raise serializers.ValidationError(
                    {"agreement_number": f"Agreement number '{new_num}' already exists."}
                )

        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()

        self._sync_parties(instance, parties_data)
        self._sync_clauses(instance, clauses_data)
        self._sync_signatures(instance, signatures_data)
        return instance
