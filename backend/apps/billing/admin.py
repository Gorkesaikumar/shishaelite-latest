from django.contrib import admin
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


class InvoiceLineItemInline(admin.TabularInline):
    model = InvoiceLineItem
    extra = 0


class InvoicePaymentInline(admin.TabularInline):
    model = InvoicePayment
    extra = 0


@admin.register(BusinessProfile)
class BusinessProfileAdmin(admin.ModelAdmin):
    list_display = ("brand_name", "legal_name", "state", "is_default", "updated_at")
    search_fields = ("brand_name", "legal_name", "gstin")


@admin.register(InvoiceClient)
class InvoiceClientAdmin(admin.ModelAdmin):
    list_display = ("organisation_name", "contact_person", "state", "affiliation_number")
    search_fields = ("organisation_name", "contact_person", "gstin")


@admin.register(BankAccount)
class BankAccountAdmin(admin.ModelAdmin):
    list_display = ("bank_name", "account_holder_name", "ifsc_code", "is_default")


@admin.register(InvoiceSequence)
class InvoiceSequenceAdmin(admin.ModelAdmin):
    list_display = ("prefix", "financial_year", "next_number", "padding")


@admin.register(InvoiceTemplate)
class InvoiceTemplateAdmin(admin.ModelAdmin):
    list_display = ("name", "invoice_type", "tax_treatment", "is_default")


@admin.register(InvoiceDocument)
class InvoiceDocumentAdmin(admin.ModelAdmin):
    list_display = ("invoice_number", "invoice_date", "status", "grand_total", "balance_due", "is_locked")
    list_filter = ("status", "tax_treatment", "financial_year")
    search_fields = ("invoice_number", "reference_number")
    inlines = [InvoiceLineItemInline, InvoicePaymentInline]
