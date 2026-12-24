"""
Enterprise-grade A4 PDF Invoice Generator using ReportLab.
Produces crisp, vector, selectable-text PDFs with multi-page repeating headers,
Unicode Indian Rupee symbol support, and immutable snapshot rendering.
"""

from __future__ import annotations

import io
import os
from decimal import Decimal
from xml.sax.saxutils import escape

from django.conf import settings
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    HRFlowable,
    Image,
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from apps.audit.signature_views import resolve_authorized_signature_file_path
from common.branding import get_official_logo_path, is_shikshaelite_brand
from .calculations import ZERO, format_indian_currency, to_decimal

# ---------------------------------------------------------------------------
# Brand Palette (Enterprise ERP Design Direction)
# ---------------------------------------------------------------------------
NAVY = colors.HexColor("#102A43")
SLATE = colors.HexColor("#334E68")
GOLD = colors.HexColor("#D6A84F")
LIGHT_BG = colors.HexColor("#F4F7FA")
GOLD_BG = colors.HexColor("#FCF9F0")
BORDER = colors.HexColor("#D9E2EC")
TEXT = colors.HexColor("#243B53")
MUTED = colors.HexColor("#627D98")
WHITE = colors.white

# ---------------------------------------------------------------------------
# Unicode Font Registration (supports ₹ U+20B9 on Windows & Linux)
# ---------------------------------------------------------------------------
_FONT_REGULAR = "Helvetica"
_FONT_BOLD = "Helvetica-Bold"
_FONT_ITALIC = "Helvetica-Oblique"
_CURRENCY_SYMBOL_SUPPORTED = False
_FONTS_INITIALIZED = False


def _init_fonts() -> None:
    global _FONT_REGULAR, _FONT_BOLD, _FONT_ITALIC, _CURRENCY_SYMBOL_SUPPORTED, _FONTS_INITIALIZED
    if _FONTS_INITIALIZED:
        return
    _FONTS_INITIALIZED = True

    candidates = [
        (
            "SEInvoiceSans",
            r"C:\Windows\Fonts\segoeui.ttf",
            r"C:\Windows\Fonts\segoeuib.ttf",
            r"C:\Windows\Fonts\segoeuii.ttf",
        ),
        (
            "SEInvoiceSans",
            r"C:\Windows\Fonts\arial.ttf",
            r"C:\Windows\Fonts\arialbd.ttf",
            r"C:\Windows\Fonts\ariali.ttf",
        ),
        (
            "SEInvoiceSans",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf",
        ),
        (
            "SEInvoiceSans",
            "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
            "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
            "/usr/share/fonts/truetype/noto/NotoSans-Italic.ttf",
        ),
    ]

    for family, reg_path, bold_path, italic_path in candidates:
        if os.path.exists(reg_path) and os.path.exists(bold_path):
            try:
                pdfmetrics.registerFont(TTFont(family, reg_path))
                pdfmetrics.registerFont(TTFont(f"{family}-Bold", bold_path))
                if os.path.exists(italic_path):
                    pdfmetrics.registerFont(TTFont(f"{family}-Italic", italic_path))
                    _FONT_ITALIC = f"{family}-Italic"
                else:
                    _FONT_ITALIC = family
                pdfmetrics.registerFontFamily(
                    family,
                    normal=family,
                    bold=f"{family}-Bold",
                    italic=_FONT_ITALIC,
                    boldItalic=f"{family}-Bold",
                )
                _FONT_REGULAR = family
                _FONT_BOLD = f"{family}-Bold"
                _CURRENCY_SYMBOL_SUPPORTED = True
                return
            except Exception:
                continue


def _currency_prefix(currency: str) -> str:
    cur = (currency or "INR").upper()
    if cur == "INR":
        return "₹ " if _CURRENCY_SYMBOL_SUPPORTED else "Rs. "
    return f"{cur} "


def _safe(text) -> str:
    if text is None:
        return ""
    return escape(str(text)).replace("\n", "<br/>")


def _fmt_date(d) -> str:
    if not d:
        return "—"
    if hasattr(d, "strftime"):
        return d.strftime("%d-%b-%Y")
    return str(d)


def _compose_address(data: dict, address_key: str = "address_line") -> list[str]:
    lines: list[str] = []
    addr = (data.get(address_key) or "").strip()
    if addr:
        for ln in addr.splitlines():
            if ln.strip():
                lines.append(ln.strip())

    loc_parts = []
    for key in ("city", "district"):
        v = (data.get(key) or "").strip()
        if v and v.lower() not in addr.lower():
            prefix = "Dist. " if key == "district" else ""
            loc_parts.append(f"{prefix}{v}")
    state = (data.get("state") or "").strip()
    pin = (data.get("pin_code") or "").strip()
    if state and state.lower() not in addr.lower():
        if pin and pin not in addr:
            loc_parts.append(f"{state} - {pin}")
        else:
            loc_parts.append(state)
    elif pin and pin not in addr:
        loc_parts.append(pin)

    if loc_parts:
        lines.append(", ".join(loc_parts))

    country = (data.get("country") or "").strip()
    if country and country.lower() != "india" and country.lower() not in addr.lower():
        lines.append(country)
    return lines


def _resolve_logo_path(supplier_snapshot: dict, invoice) -> str | None:
    rel_path = supplier_snapshot.get("logo_path") or ""
    if not rel_path and getattr(invoice, "business_profile", None) and invoice.business_profile.logo:
        rel_path = invoice.business_profile.logo.name
    if rel_path:
        full_path = os.path.join(str(settings.MEDIA_ROOT), rel_path)
        if os.path.exists(full_path):
            return full_path
    if is_shikshaelite_brand(supplier_snapshot.get("brand_name")):
        return get_official_logo_path()
    return None


def _make_numbered_canvas(tagline: str, invoice_number: str):
    class InvoiceCanvas(canvas.Canvas):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, **kwargs)
            self._saved_page_states = []

        def showPage(self):
            self._saved_page_states.append(dict(self.__dict__))
            self._startPage()

        def save(self):
            total_pages = len(self._saved_page_states)
            for state in self._saved_page_states:
                self.__dict__.update(state)
                self._draw_chrome(total_pages)
                super().showPage()
            super().save()

        def _draw_chrome(self, total_pages: int):
            w, h = A4
            self.saveState()

            # Top Navy & Gold accent strip on every page
            self.setFillColor(NAVY)
            self.rect(0, h - 6 * mm, w, 6 * mm, stroke=0, fill=1)
            self.setFillColor(GOLD)
            self.rect(0, h - 7.1 * mm, w, 1.1 * mm, stroke=0, fill=1)

            # Bottom divider & running footer
            margin_x = 14 * mm
            self.setStrokeColor(GOLD)
            self.setLineWidth(0.75)
            self.line(margin_x, 12.5 * mm, w - margin_x, 12.5 * mm)

            self.setFont(_FONT_REGULAR, 7.2)
            self.setFillColor(MUTED)
            if tagline:
                self.drawCentredString(w / 2, 8.2 * mm, tagline.upper()[:110])

            page_label = f"Page {self._pageNumber} of {total_pages}"
            self.setFont(_FONT_REGULAR, 7)
            self.setFillColor(SLATE)
            self.drawRightString(w - margin_x, 4.4 * mm, page_label)
            self.drawString(margin_x, 4.4 * mm, f"Invoice Ref: {invoice_number}")

            self.restoreState()

    return InvoiceCanvas


def generate_invoice_pdf_bytes(invoice, *, allow_active_signature_fallback: bool = False) -> bytes:
    """
    Generate a crisp A4 portrait PDF for an InvoiceDocument and return raw bytes.
    Reads from immutable snapshots on `invoice`.
    """
    _init_fonts()

    supplier = invoice.supplier_snapshot or {}
    if not supplier and invoice.business_profile:
        supplier = invoice.business_profile.to_snapshot()

    client = invoice.client_snapshot or {}
    if not client and invoice.client:
        client = invoice.client.to_snapshot()

    bank = invoice.bank_snapshot or {}
    if not bank and invoice.bank_account:
        bank = invoice.bank_account.to_snapshot()

    cur_prefix = _currency_prefix(invoice.currency)
    items = list(invoice.items.all().order_by("sort_order", "id"))
    tagline = (supplier.get("tagline") or "").strip()

    buf = io.BytesIO()
    page_w, _ = A4
    margin_x = 14 * mm
    usable_w = page_w - 2 * margin_x

    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=margin_x,
        rightMargin=margin_x,
        topMargin=14 * mm,
        bottomMargin=17 * mm,
        title=f"Invoice {invoice.invoice_number}",
        author=supplier.get("brand_name") or "Invoice Generator",
        subject=f"Invoice for {client.get('organisation_name') or 'Client'}",
    )

    # Typography Styles
    s_brand = ParagraphStyle("Brand", fontName=_FONT_BOLD, fontSize=16.5, leading=20, textColor=NAVY)
    s_legal = ParagraphStyle("Legal", fontName=_FONT_REGULAR, fontSize=8.5, leading=11.5, textColor=MUTED)
    s_doc_title = ParagraphStyle(
        "DocTitle", fontName=_FONT_BOLD, fontSize=22, leading=24, textColor=NAVY, alignment=TA_RIGHT
    )
    s_doc_type = ParagraphStyle(
        "DocType", fontName=_FONT_BOLD, fontSize=7.5, leading=10, textColor=GOLD, alignment=TA_RIGHT
    )
    s_meta_lbl = ParagraphStyle("MetaLbl", fontName=_FONT_BOLD, fontSize=7.8, leading=10.5, textColor=MUTED, alignment=TA_RIGHT)
    s_meta_val = ParagraphStyle("MetaVal", fontName=_FONT_BOLD, fontSize=8.2, leading=10.5, textColor=NAVY, alignment=TA_RIGHT)
    s_sec_hdr = ParagraphStyle("SecHdr", fontName=_FONT_BOLD, fontSize=7.2, leading=9.5, textColor=SLATE, spaceAfter=2)
    s_party_name = ParagraphStyle("PartyName", fontName=_FONT_BOLD, fontSize=10.5, leading=13.5, textColor=NAVY)
    s_party_body = ParagraphStyle("PartyBody", fontName=_FONT_REGULAR, fontSize=8.2, leading=11.5, textColor=TEXT)
    s_th = ParagraphStyle("TH", fontName=_FONT_BOLD, fontSize=7.5, leading=9.5, textColor=WHITE)
    s_th_r = ParagraphStyle("THR", fontName=_FONT_BOLD, fontSize=7.5, leading=9.5, textColor=WHITE, alignment=TA_RIGHT)
    s_th_c = ParagraphStyle("THC", fontName=_FONT_BOLD, fontSize=7.5, leading=9.5, textColor=WHITE, alignment=TA_CENTER)
    s_td = ParagraphStyle("TD", fontName=_FONT_REGULAR, fontSize=8.1, leading=11.2, textColor=TEXT)
    s_td_c = ParagraphStyle("TDC", fontName=_FONT_REGULAR, fontSize=8.1, leading=11.2, textColor=TEXT, alignment=TA_CENTER)
    s_td_r = ParagraphStyle("TDR", fontName=_FONT_REGULAR, fontSize=8.1, leading=11.2, textColor=TEXT, alignment=TA_RIGHT)
    s_td_b_r = ParagraphStyle("TDBR", fontName=_FONT_BOLD, fontSize=8.2, leading=11.2, textColor=NAVY, alignment=TA_RIGHT)
    s_sum_lbl = ParagraphStyle("SumLbl", fontName=_FONT_REGULAR, fontSize=8.2, leading=11, textColor=TEXT)
    s_sum_val = ParagraphStyle("SumVal", fontName=_FONT_BOLD, fontSize=8.3, leading=11, textColor=NAVY, alignment=TA_RIGHT)
    s_total_lbl = ParagraphStyle("TotLbl", fontName=_FONT_BOLD, fontSize=9.6, leading=12.5, textColor=WHITE)
    s_total_val = ParagraphStyle("TotVal", fontName=_FONT_BOLD, fontSize=10.2, leading=12.5, textColor=GOLD, alignment=TA_RIGHT)
    s_words = ParagraphStyle("Words", fontName=_FONT_REGULAR, fontSize=8.1, leading=11, textColor=TEXT)
    s_small_bold = ParagraphStyle("SmB", fontName=_FONT_BOLD, fontSize=8, leading=11, textColor=NAVY)
    s_small = ParagraphStyle("Sm", fontName=_FONT_REGULAR, fontSize=7.8, leading=10.8, textColor=MUTED)
    s_consult_title = ParagraphStyle(
        "ConsultT", fontName=_FONT_BOLD, fontSize=8.5, leading=11.5, textColor=NAVY, alignment=TA_CENTER
    )

    story: list = []

    # -----------------------------------------------------------------------
    # 1. HEADER: Left (Logo + Brand) | Right (INVOICE + Metadata)
    # -----------------------------------------------------------------------
    logo_path = _resolve_logo_path(supplier, invoice)
    left_inner_rows = []
    logo_rendered = False
    if logo_path:
        try:
            img = Image(logo_path)
            max_h = 22 * mm
            max_w = 72 * mm
            scale = min(max_w / float(img.imageWidth), max_h / float(img.imageHeight), 1.0)
            img.drawWidth = float(img.imageWidth) * scale
            img.drawHeight = float(img.imageHeight) * scale
            img.hAlign = "LEFT"
            left_inner_rows.append([img])
            logo_rendered = True
        except Exception:
            pass

    brand_name = supplier.get("brand_name") or "Business Name"
    legal_name = supplier.get("legal_name") or ""
    if not logo_rendered:
        left_inner_rows.append([Paragraph(_safe(brand_name), s_brand)])
    if legal_name and legal_name.lower() != brand_name.lower():
        left_inner_rows.append([Paragraph(f"Legal Name: {_safe(legal_name)}", s_legal)])
    if supplier.get("gstin"):
        left_inner_rows.append([Paragraph(f"GSTIN: {_safe(supplier['gstin'])}", s_legal)])

    left_tbl = Table(left_inner_rows, colWidths=[usable_w * 0.50])
    left_tbl.setStyle(
        TableStyle(
            [
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 1),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )

    invoice_type_label = dict(invoice.InvoiceType.choices).get(invoice.invoice_type, "INVOICE").upper()
    meta_rows = [
        [Paragraph(invoice_type_label, s_doc_type), ""],
        [Paragraph("INVOICE", s_doc_title), ""],
        [Paragraph("Invoice No:", s_meta_lbl), Paragraph(_safe(invoice.invoice_number), s_meta_val)],
        [Paragraph("Invoice Date:", s_meta_lbl), Paragraph(_fmt_date(invoice.invoice_date), s_meta_val)],
    ]
    if invoice.due_date:
        meta_rows.append([Paragraph("Due Date:", s_meta_lbl), Paragraph(_fmt_date(invoice.due_date), s_meta_val)])
    if invoice.place_of_supply:
        pos = invoice.place_of_supply
        if invoice.place_of_supply_state_code and f"({invoice.place_of_supply_state_code})" not in pos:
            pos = f"{pos} ({invoice.place_of_supply_state_code})"
        meta_rows.append([Paragraph("Place of Supply:", s_meta_lbl), Paragraph(_safe(pos), s_meta_val)])
    if invoice.reference_number:
        meta_rows.append([Paragraph("Reference:", s_meta_lbl), Paragraph(_safe(invoice.reference_number), s_meta_val)])
    if invoice.reverse_charge:
        meta_rows.append([Paragraph("Reverse Charge:", s_meta_lbl), Paragraph("Yes", s_meta_val)])

    right_w = usable_w * 0.48
    meta_tbl = Table(meta_rows, colWidths=[right_w * 0.45, right_w * 0.55])
    meta_tbl.setStyle(
        TableStyle(
            [
                ("SPAN", (0, 0), (1, 0)),
                ("SPAN", (0, 1), (1, 1)),
                ("LEFTPADDING", (0, 0), (-1, -1), 2),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, 1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, 1), 2),
                ("TOPPADDING", (0, 2), (-1, -1), 1.4),
                ("BOTTOMPADDING", (0, 2), (-1, -1), 1.4),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )

    header_tbl = Table([[left_tbl, meta_tbl]], colWidths=[usable_w * 0.52, usable_w * 0.48])
    header_tbl.setStyle(
        TableStyle(
            [
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(header_tbl)
    story.append(Spacer(1, 3.5 * mm))
    story.append(HRFlowable(width="100%", thickness=1.0, color=NAVY, spaceAfter=4 * mm))

    # -----------------------------------------------------------------------
    # 2. SUPPLIER (ISSUED BY) & BILLED TO (CLIENT)
    # -----------------------------------------------------------------------
    sup_lines = [Paragraph("ISSUED BY (SUPPLIER)", s_sec_hdr), Paragraph(_safe(brand_name), s_party_name)]
    if legal_name:
        sup_lines.append(Paragraph(f"<b>Legal Name:</b> {_safe(legal_name)}", s_party_body))
    for ln in _compose_address(supplier, "address_line"):
        sup_lines.append(Paragraph(_safe(ln), s_party_body))
    sup_ids = []
    if supplier.get("gstin"):
        sup_ids.append(f"<b>GSTIN:</b> {_safe(supplier['gstin'])}")
    if supplier.get("pan"):
        sup_ids.append(f"<b>PAN:</b> {_safe(supplier['pan'])}")
    if sup_ids:
        sup_lines.append(Paragraph(" | ".join(sup_ids), s_party_body))
    sup_contacts = []
    if supplier.get("email"):
        sup_contacts.append(_safe(supplier["email"]))
    if supplier.get("phone"):
        sup_contacts.append(_safe(supplier["phone"]))
    if sup_contacts:
        sup_lines.append(Paragraph(" &bull; ".join(sup_contacts), s_party_body))
    if supplier.get("website"):
        sup_lines.append(Paragraph(_safe(supplier["website"]), s_party_body))

    cli_name = client.get("organisation_name") or "Client Organisation"
    cli_lines = [Paragraph("BILLED TO (CLIENT)", s_sec_hdr), Paragraph(_safe(cli_name), s_party_name)]
    if client.get("legal_name") and client["legal_name"].lower() != cli_name.lower():
        cli_lines.append(Paragraph(f"<b>Legal Name:</b> {_safe(client['legal_name'])}", s_party_body))
    if client.get("affiliation_number"):
        cli_lines.append(Paragraph(f"<b>Affiliation No.:</b> {_safe(client['affiliation_number'])}", s_party_body))
    if client.get("organization_type"):
        cli_lines.append(Paragraph(_safe(client["organization_type"]), s_party_body))
    for ln in _compose_address(client, "billing_address"):
        cli_lines.append(Paragraph(_safe(ln), s_party_body))
    if client.get("gstin"):
        cli_lines.append(Paragraph(f"<b>GSTIN:</b> {_safe(client['gstin'])}", s_party_body))
    if client.get("contact_person"):
        cli_lines.append(Paragraph(f"<b>Represented by:</b> {_safe(client['contact_person'])}", s_party_body))
    cli_contacts = []
    if client.get("email"):
        cli_contacts.append(_safe(client["email"]))
    if client.get("phone"):
        cli_contacts.append(_safe(client["phone"]))
    if cli_contacts:
        cli_lines.append(Paragraph(" &bull; ".join(cli_contacts), s_party_body))

    gap_w = 5 * mm
    card_w = (usable_w - gap_w) / 2
    parties_tbl = Table(
        [[sup_lines, "", cli_lines]],
        colWidths=[card_w, gap_w, card_w],
    )
    parties_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, 0), LIGHT_BG),
                ("BACKGROUND", (2, 0), (2, 0), LIGHT_BG),
                ("LINEABOVE", (0, 0), (0, 0), 2.2, NAVY),
                ("LINEABOVE", (2, 0), (2, 0), 2.2, GOLD),
                ("BOX", (0, 0), (0, 0), 0.5, BORDER),
                ("BOX", (2, 0), (2, 0), 0.5, BORDER),
                ("LEFTPADDING", (0, 0), (0, 0), 9),
                ("RIGHTPADDING", (0, 0), (0, 0), 9),
                ("LEFTPADDING", (2, 0), (2, 0), 9),
                ("RIGHTPADDING", (2, 0), (2, 0), 9),
                ("TOPPADDING", (0, 0), (0, 0), 7),
                ("BOTTOMPADDING", (0, 0), (0, 0), 7),
                ("TOPPADDING", (2, 0), (2, 0), 7),
                ("BOTTOMPADDING", (2, 0), (2, 0), 7),
                ("LEFTPADDING", (1, 0), (1, 0), 0),
                ("RIGHTPADDING", (1, 0), (1, 0), 0),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(parties_tbl)
    story.append(Spacer(1, 5.5 * mm))

    # -----------------------------------------------------------------------
    # 3. LINE ITEMS TABLE (repeating header across pages)
    # -----------------------------------------------------------------------
    show_tax_col = invoice.tax_treatment in ("EXCLUSIVE", "INCLUSIVE") and any(
        to_decimal(it.tax_rate) > ZERO for it in items
    )

    if show_tax_col:
        col_widths = [9 * mm, usable_w - 86 * mm, 17 * mm, 12 * mm, 21 * mm, 11 * mm, 16 * mm]
        # Re-normalize nicely so Amount has generous room
        col_widths = [8 * mm, usable_w - 90 * mm, 16 * mm, 10 * mm, 20 * mm, 14 * mm, 22 * mm]
        head_row = [
            Paragraph("#", s_th_c),
            Paragraph("DESCRIPTION OF SERVICE", s_th),
            Paragraph("SAC/HSN", s_th_c),
            Paragraph("QTY", s_th_c),
            Paragraph("UNIT PRICE", s_th_r),
            Paragraph("TAX", s_th_c),
            Paragraph(f"AMOUNT ({cur_prefix.strip()})", s_th_r),
        ]
    else:
        col_widths = [9 * mm, usable_w - 75 * mm, 18 * mm, 11 * mm, 19 * mm, 18 * mm]
        col_widths = [8 * mm, usable_w - 80 * mm, 18 * mm, 11 * mm, 21 * mm, 22 * mm]
        head_row = [
            Paragraph("#", s_th_c),
            Paragraph("DESCRIPTION OF SERVICE", s_th),
            Paragraph("SAC/HSN", s_th_c),
            Paragraph("QTY", s_th_c),
            Paragraph("UNIT PRICE", s_th_r),
            Paragraph(f"AMOUNT ({cur_prefix.strip()})", s_th_r),
        ]

    table_data = [head_row]
    for idx, item in enumerate(items, start=1):
        desc_parts = []
        if item.service_category:
            desc_parts.append(f"<b>{_safe(item.service_category)}</b>")
        if item.description and item.description.strip() != (item.service_category or "").strip():
            desc_parts.append(_safe(item.description.strip()))

        meta_line_1 = []
        if item.candidate_name:
            meta_line_1.append(f"Candidate: <b>{_safe(item.candidate_name)}</b>")
        if item.experience:
            meta_line_1.append(f"Exp: {_safe(item.experience)}")
        if meta_line_1:
            desc_parts.append(" | ".join(meta_line_1))

        meta_line_2 = []
        if item.position:
            meta_line_2.append(f"Position: {_safe(item.position)}")
        if item.date_of_joining:
            meta_line_2.append(f"DOJ: {item.date_of_joining.strftime('%d/%m/%Y')}")
        if meta_line_2:
            desc_parts.append(" | ".join(meta_line_2))

        if item.standard_salary is not None and to_decimal(item.standard_salary) > ZERO:
            desc_parts.append(
                f"<font color='#627D98'>Standard Salary: {cur_prefix}{format_indian_currency(item.standard_salary)}</font>"
            )

        if to_decimal(item.discount_amount) > ZERO:
            desc_parts.append(
                f"<font color='#627D98'>Discount: -{cur_prefix}{format_indian_currency(item.discount_amount)}</font>"
            )

        qty_str = f"{to_decimal(item.quantity):.2f}".rstrip("0").rstrip(".")
        row = [
            Paragraph(str(idx), s_td_c),
            Paragraph("<br/>".join(desc_parts) or "—", s_td),
            Paragraph(_safe(item.sac_hsn_code or "—"), s_td_c),
            Paragraph(qty_str, s_td_c),
            Paragraph(format_indian_currency(item.unit_price), s_td_r),
        ]
        if show_tax_col:
            tax_pct = f"{to_decimal(item.tax_rate):.2f}".rstrip("0").rstrip(".")
            row.append(Paragraph(f"{tax_pct}%", s_td_c))
            row.append(Paragraph(format_indian_currency(item.total_amount), s_td_b_r))
        else:
            row.append(Paragraph(format_indian_currency(item.base_value), s_td_b_r))
        table_data.append(row)

    if not items:
        empty_row = [Paragraph("—", s_td_c), Paragraph("No service items added.", s_td)] + [
            Paragraph("", s_td_c)
        ] * (len(head_row) - 2)
        table_data.append(empty_row)

    items_tbl = Table(table_data, colWidths=col_widths, repeatRows=1)
    tbl_style = [
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("TEXTCOLOR", (0, 0), (-1, 0), WHITE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, 0), 6.5),
        ("BOTTOMPADDING", (0, 0), (-1, 0), 6.5),
        ("TOPPADDING", (0, 1), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 1), (-1, -1), 6),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("LINEBELOW", (0, 0), (-1, 0), 1.5, GOLD),
        ("LINEBELOW", (0, 1), (-1, -1), 0.45, BORDER),
        ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
    ]
    for r in range(2, len(table_data), 2):
        tbl_style.append(("BACKGROUND", (0, r), (-1, r), colors.HexColor("#FAFBFD")))
    items_tbl.setStyle(TableStyle(tbl_style))
    story.append(items_tbl)
    story.append(Spacer(1, 5 * mm))

    # -----------------------------------------------------------------------
    # 4. CONSULTANCY CHARGES BOX (Left) & FINANCIAL SUMMARY (Right)
    # -----------------------------------------------------------------------
    left_summary_content: list = []
    if invoice.consultancy_enabled:
        consult_label = (invoice.consultancy_label or "CONSULTANCY CHARGES / RECRUITMENT CHARGES").upper()
        c_rows = [[Paragraph(_safe(consult_label), s_consult_title), ""]]
        if to_decimal(invoice.standard_salary_total) > ZERO:
            c_rows.append(
                [
                    Paragraph("Standard Salary Total:", s_small),
                    Paragraph(f"{cur_prefix}{format_indian_currency(invoice.standard_salary_total)}", s_small_bold),
                ]
            )
        method_label = dict(invoice.ConsultancyMethod.choices).get(invoice.consultancy_method, "Fixed")
        c_rows.append([Paragraph("Calculation Method:", s_small), Paragraph(_safe(method_label), s_small_bold)])
        if invoice.consultancy_billing_period_label:
            c_rows.append(
                [Paragraph("Billing Period:", s_small), Paragraph(_safe(invoice.consultancy_billing_period_label), s_small_bold)]
            )
        elif invoice.consultancy_applicable_days:
            c_rows.append(
                [
                    Paragraph("Applicable Days:", s_small),
                    Paragraph(
                        f"{invoice.consultancy_applicable_days} of {invoice.consultancy_billing_period_days} Days",
                        s_small_bold,
                    ),
                ]
            )
        c_rows.append(
            [
                Paragraph("Consultancy Fee Value:", s_small),
                Paragraph(f"{cur_prefix}{format_indian_currency(invoice.consultancy_calculated_fee)}", s_small_bold),
            ]
        )
        note_txt = (
            "Included in line items total below."
            if not invoice.consultancy_include_in_total
            else "Added separately to invoice total."
        )
        c_rows.append([Paragraph(f"<i>{note_txt}</i>", s_small), ""])

        c_w = usable_w * 0.48
        c_tbl = Table(c_rows, colWidths=[c_w * 0.56, c_w * 0.44])
        c_tbl.setStyle(
            TableStyle(
                [
                    ("SPAN", (0, 0), (1, 0)),
                    ("SPAN", (0, -1), (1, -1)),
                    ("BACKGROUND", (0, 0), (-1, -1), GOLD_BG),
                    ("BOX", (0, 0), (-1, -1), 0.75, GOLD),
                    ("LINEBELOW", (0, 0), (-1, 0), 0.6, GOLD),
                    ("ALIGN", (1, 1), (1, -2), "RIGHT"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ]
            )
        )
        left_summary_content.append(c_tbl)
    elif invoice.notes:
        n_tbl = Table(
            [[Paragraph("NOTES", s_sec_hdr)], [Paragraph(_safe(invoice.notes), s_party_body)]],
            colWidths=[usable_w * 0.48],
        )
        n_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), LIGHT_BG),
                    ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        left_summary_content.append(n_tbl)
    else:
        left_summary_content.append(Spacer(1, 1))

    # Financial Summary Table (Right)
    sum_rows = [
        [Paragraph("Subtotal:", s_sum_lbl), Paragraph(f"{cur_prefix}{format_indian_currency(invoice.subtotal)}", s_sum_val)]
    ]
    if to_decimal(invoice.total_discount) > ZERO:
        sum_rows.append(
            [
                Paragraph("Discount:", s_sum_lbl),
                Paragraph(f"-{cur_prefix}{format_indian_currency(invoice.total_discount)}", s_sum_val),
            ]
        )
    if invoice.tax_treatment in ("EXCLUSIVE", "INCLUSIVE"):
        sum_rows.append(
            [
                Paragraph("Taxable Value:", s_sum_lbl),
                Paragraph(f"{cur_prefix}{format_indian_currency(invoice.taxable_value)}", s_sum_val),
            ]
        )
        if invoice.supply_type == "INTER_STATE":
            sum_rows.append(
                [Paragraph("IGST:", s_sum_lbl), Paragraph(f"{cur_prefix}{format_indian_currency(invoice.igst_amount)}", s_sum_val)]
            )
        else:
            sum_rows.append(
                [Paragraph("CGST:", s_sum_lbl), Paragraph(f"{cur_prefix}{format_indian_currency(invoice.cgst_amount)}", s_sum_val)]
            )
            sum_rows.append(
                [Paragraph("SGST:", s_sum_lbl), Paragraph(f"{cur_prefix}{format_indian_currency(invoice.sgst_amount)}", s_sum_val)]
            )
    else:
        tax_label = "GST / Taxes (Exempt):" if invoice.tax_treatment == "EXEMPT" else "GST / Taxes (Zero Rated):"
        sum_rows.append([Paragraph(tax_label, s_sum_lbl), Paragraph(f"{cur_prefix}0.00", s_sum_val)])

    if to_decimal(invoice.other_charges) > ZERO:
        sum_rows.append(
            [
                Paragraph(_safe(invoice.other_charges_label or "Other Charges") + ":", s_sum_lbl),
                Paragraph(f"{cur_prefix}{format_indian_currency(invoice.other_charges)}", s_sum_val),
            ]
        )
    if to_decimal(invoice.round_off) != ZERO:
        ro = to_decimal(invoice.round_off)
        sign = "+" if ro > ZERO else ""
        sum_rows.append([Paragraph("Round Off:", s_sum_lbl), Paragraph(f"{sign}{cur_prefix}{format_indian_currency(ro)}", s_sum_val)])

    total_row_idx = len(sum_rows)
    sum_rows.append(
        [
            Paragraph("TOTAL PAYABLE", s_total_lbl),
            Paragraph(f"{cur_prefix}{format_indian_currency(invoice.grand_total)}", s_total_val),
        ]
    )

    if to_decimal(invoice.amount_paid) > ZERO:
        sum_rows.append(
            [
                Paragraph("Amount Paid:", s_sum_lbl),
                Paragraph(f"{cur_prefix}{format_indian_currency(invoice.amount_paid)}", s_sum_val),
            ]
        )
        sum_rows.append(
            [
                Paragraph("<b>Balance Due:</b>", s_sum_lbl),
                Paragraph(f"{cur_prefix}{format_indian_currency(invoice.balance_due)}", s_sum_val),
            ]
        )

    sr_w = usable_w * 0.48
    sum_tbl = Table(sum_rows, colWidths=[sr_w * 0.56, sr_w * 0.44])
    sum_style = [
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LINEBELOW", (0, 0), (-1, total_row_idx - 1), 0.4, BORDER),
        ("BACKGROUND", (0, total_row_idx), (-1, total_row_idx), NAVY),
        ("TOPPADDING", (0, total_row_idx), (-1, total_row_idx), 6.5),
        ("BOTTOMPADDING", (0, total_row_idx), (-1, total_row_idx), 6.5),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]
    sum_tbl.setStyle(TableStyle(sum_style))

    mid_gap = usable_w - (usable_w * 0.48) * 2
    mid_tbl = Table([[left_summary_content, "", sum_tbl]], colWidths=[usable_w * 0.48, mid_gap, usable_w * 0.48])
    mid_tbl.setStyle(
        TableStyle(
            [
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(KeepTogether([mid_tbl]))
    story.append(Spacer(1, 5 * mm))

    # -----------------------------------------------------------------------
    # 5. AMOUNT IN WORDS BAR
    # -----------------------------------------------------------------------
    words_tbl = Table(
        [
            [
                Paragraph(
                    f"<b><font color='#102A43'>Amount in Words:</font></b>  {_safe(invoice.amount_in_words or 'Rupees Zero Only.')}",
                    s_words,
                )
            ]
        ],
        colWidths=[usable_w],
    )
    words_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), LIGHT_BG),
                ("LINEBEFORE", (0, 0), (0, -1), 3, NAVY),
                ("BOX", (0, 0), (-1, -1), 0.4, BORDER),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, -1), 5.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5.5),
            ]
        )
    )
    story.append(words_tbl)
    story.append(Spacer(1, 5 * mm))

    # -----------------------------------------------------------------------
    # 6. BANK DETAILS (Left) & AUTHORIZED SIGNATORY (Right)
    # -----------------------------------------------------------------------
    bottom_blocks: list = []
    if bank and (bank.get("account_number") or bank.get("bank_name")):
        b_rows = [[Paragraph("BANK ACCOUNT DETAILS", s_sec_hdr), ""]]
        if bank.get("account_holder_name"):
            b_rows.append([Paragraph("Account Name:", s_small), Paragraph(_safe(bank["account_holder_name"]), s_small_bold)])
        if bank.get("account_number"):
            b_rows.append([Paragraph("Account No.:", s_small), Paragraph(_safe(bank["account_number"]), s_small_bold)])
        if bank.get("ifsc_code"):
            b_rows.append([Paragraph("IFSC Code:", s_small), Paragraph(_safe(bank["ifsc_code"]), s_small_bold)])
        if bank.get("bank_name"):
            bank_txt = bank["bank_name"]
            if bank.get("branch"):
                bank_txt = f"{bank_txt}, {bank['branch']}"
            b_rows.append([Paragraph("Bank / Branch:", s_small), Paragraph(_safe(bank_txt), s_small_bold)])
        if bank.get("account_type"):
            b_rows.append([Paragraph("Account Type:", s_small), Paragraph(_safe(bank["account_type"].title()), s_small)])
        if bank.get("upi_id"):
            b_rows.append([Paragraph("UPI ID:", s_small), Paragraph(_safe(bank["upi_id"]), s_small_bold)])
        if bank.get("payment_instructions"):
            b_rows.append([Paragraph(_safe(bank["payment_instructions"]), s_small), ""])

        bw = usable_w * 0.56
        bank_tbl = Table(b_rows, colWidths=[bw * 0.34, bw * 0.66])
        b_style = [
            ("SPAN", (0, 0), (1, 0)),
            ("BACKGROUND", (0, 0), (-1, -1), LIGHT_BG),
            ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
            ("LINEABOVE", (0, 0), (-1, 0), 1.5, SLATE),
            ("LEFTPADDING", (0, 0), (-1, -1), 8),
            ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ("TOPPADDING", (0, 0), (-1, -1), 2.8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2.8),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ]
        if bank.get("payment_instructions"):
            b_style.append(("SPAN", (0, -1), (1, -1)))
        bank_tbl.setStyle(TableStyle(b_style))
    else:
        bank_tbl = Spacer(1, 1)

    sig_name = supplier.get("signatory_name") or supplier.get("legal_name") or ""
    sig_desig = supplier.get("signatory_designation") or "Authorized Signatory"
    auth_sig_path = resolve_authorized_signature_file_path(
        supplier,
        is_locked=bool(getattr(invoice, "is_locked", False)),
        allow_active_fallback=allow_active_signature_fallback,
    )
    sig_visual = Spacer(1, 13 * mm)
    if auth_sig_path:
        try:
            sig_img = Image(auth_sig_path, mask="auto")
            max_sig_w = 48 * mm
            max_sig_h = 15 * mm
            iw = float(sig_img.imageWidth or 1)
            ih = float(sig_img.imageHeight or 1)
            scale = min(max_sig_w / iw, max_sig_h / ih, 1.0)
            sig_img.drawWidth = iw * scale
            sig_img.drawHeight = ih * scale
            sig_img.hAlign = "CENTER"
            sig_visual = sig_img
        except Exception:
            sig_visual = Spacer(1, 13 * mm)

    sig_rows = [
        [Paragraph(f"For <b>{_safe(brand_name)}</b>", ParagraphStyle("SigFor", fontName=_FONT_REGULAR, fontSize=8.2, textColor=NAVY, alignment=TA_CENTER))],
        [sig_visual],
        [HRFlowable(width="75%", thickness=0.6, color=SLATE, hAlign="CENTER")],
        [Paragraph(_safe(sig_name) if sig_name else " ", ParagraphStyle("SigName", fontName=_FONT_BOLD, fontSize=8.2, textColor=NAVY, alignment=TA_CENTER))],
        [Paragraph(_safe(sig_desig), ParagraphStyle("SigDesig", fontName=_FONT_REGULAR, fontSize=7.4, textColor=MUTED, alignment=TA_CENTER))],
    ]
    sig_tbl = Table(sig_rows, colWidths=[usable_w * 0.39])
    sig_tbl.setStyle(
        TableStyle(
            [
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("TOPPADDING", (0, 0), (-1, -1), 1.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
            ]
        )
    )

    sig_gap = usable_w - usable_w * 0.56 - usable_w * 0.39
    foot_grid = Table([[bank_tbl, "", sig_tbl]], colWidths=[usable_w * 0.56, sig_gap, usable_w * 0.39])
    foot_grid.setStyle(
        TableStyle(
            [
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                ("VALIGN", (0, 0), (-1, -1), "BOTTOM"),
            ]
        )
    )
    bottom_blocks.append(foot_grid)

    # Declaration & Terms
    if invoice.declaration or invoice.terms_and_conditions:
        bottom_blocks.append(Spacer(1, 5 * mm))
    if invoice.declaration:
        bottom_blocks.append(Paragraph("DECLARATION", s_sec_hdr))
        bottom_blocks.append(Paragraph(_safe(invoice.declaration), s_small))
    if invoice.terms_and_conditions:
        bottom_blocks.append(Spacer(1, 2.5 * mm))
        bottom_blocks.append(Paragraph("TERMS &amp; CONDITIONS", s_sec_hdr))
        bottom_blocks.append(Paragraph(_safe(invoice.terms_and_conditions), s_small))

    story.append(KeepTogether(bottom_blocks))

    doc.build(story, canvasmaker=_make_numbered_canvas(tagline, invoice.invoice_number))
    return buf.getvalue()
