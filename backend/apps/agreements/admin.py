from django.contrib import admin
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


class AgreementPartyInline(admin.TabularInline):
    model = AgreementParty
    extra = 0


class AgreementClauseInline(admin.StackedInline):
    model = AgreementClause
    extra = 0


class AgreementSignatureInline(admin.TabularInline):
    model = AgreementSignature
    extra = 0


@admin.register(AgreementSequence)
class AgreementSequenceAdmin(admin.ModelAdmin):
    list_display = ("prefix", "financial_year", "next_number", "padding")


@admin.register(AgreementTemplate)
class AgreementTemplateAdmin(admin.ModelAdmin):
    list_display = ("name", "agreement_type", "default_prefix", "is_default", "is_active")
    list_filter = ("agreement_type", "is_default", "is_active")
    search_fields = ("name", "code")


@admin.register(AgreementClauseTemplate)
class AgreementClauseTemplateAdmin(admin.ModelAdmin):
    list_display = ("title", "category", "is_mandatory", "is_suggested", "display_order")
    list_filter = ("category", "is_mandatory", "is_suggested")


@admin.register(Agreement)
class AgreementAdmin(admin.ModelAdmin):
    list_display = ("agreement_number", "title", "agreement_type", "status", "version_number", "effective_date", "expiry_date")
    list_filter = ("status", "agreement_type", "financial_year")
    search_fields = ("agreement_number", "title", "reference_number")
    inlines = [AgreementPartyInline, AgreementClauseInline, AgreementSignatureInline]


@admin.register(AgreementVersion)
class AgreementVersionAdmin(admin.ModelAdmin):
    list_display = ("agreement", "version_number", "created_by", "created_at")


@admin.register(AgreementAuditLog)
class AgreementAuditLogAdmin(admin.ModelAdmin):
    list_display = ("agreement", "action", "actor_email", "created_at")
    list_filter = ("action",)
